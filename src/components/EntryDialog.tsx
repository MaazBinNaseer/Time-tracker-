"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { Check, History, Play, Square, X } from "lucide-react";
import { dayKey, formatHM, parseHours } from "@/lib/time";
import { openTasks } from "@/lib/tasks";
import { toPlain } from "@/lib/richtext";
import { entryTypeId, workTypesOf, type TimeEntry, type WorkType } from "@/lib/types";
import { ActivityEditor } from "./ActivityEditor";
import { RichText } from "./RichText";
import { ProjectPicker } from "./ProjectPicker";
import { useStore } from "./StoreProvider";

/**
 * One form for every way a session is created or changed:
 *  - "start": pressing play. Leave End empty to start a live timer, or fill it to log time you forgot.
 *  - "stop":  pressing stop. End is set to now so you can correct it before saving.
 *  - "edit":  clicking an existing session.
 *  - "add":   "Add time" for a past session.
 */
export type DialogRequest =
  | { mode: "start"; preset?: { projectId?: string | null; description?: string; typeId?: string; taskId?: string } }
  | { mode: "stop"; entry: TimeEntry }
  | { mode: "edit"; entry: TimeEntry }
  | { mode: "add"; preset?: { start: Date; end: Date } };

const Ctx = createContext<(r: DialogRequest) => void>(() => {});
export const useEntryDialog = () => useContext(Ctx);

export function EntryDialogProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState<{ req: DialogRequest; id: number } | null>(null);
  // Stable for the whole app, so components that use it don't re-render needlessly.
  const show = useCallback((req: DialogRequest) => setOpen({ req, id: Date.now() }), []);
  return (
    <Ctx.Provider value={show}>
      {children}
      {/* The key is fixed when the form opens, so each opening starts fresh but typing (which
          re-renders the app, e.g. editing the project code) never resets the form or its focus. */}
      {open && <EntryDialog key={open.id} req={open.req} onClose={() => setOpen(null)} />}
    </Ctx.Provider>
  );
}

// ---- small time helpers for the form (all local time) ----
const pad = (n: number) => String(n).padStart(2, "0");
const toDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const combine = (date: string, time: string) => (date && time ? new Date(`${date}T${time}`) : null);

const minutesToHours = (m: number) => (m / 60).toFixed(2).replace(/\.?0+$/, "");

function EntryDialog({ req, onClose }: { req: DialogRequest; onClose: () => void }) {
  const { data, projectById, updateProject, startTimer, addEntry, updateEntry, deleteEntries, taskById, addTask, updateTask } = useStore();
  const types = workTypesOf(data);
  const now = new Date();
  const entry = "entry" in req ? req.entry : undefined;
  const preset = req.mode === "start" ? req.preset : undefined;
  const slot = req.mode === "add" ? req.preset : undefined; // dragged out on the calendar

  // Starting right after stopping: begin exactly where the last session ended, so switching tasks
  // doesn't leave a 1-minute hole (times are kept to the minute, so 8:52:40 -> 8:52, then 8:53).
  const justEnded = req.mode === "start" ? recentEnd(data.entries, now) : null;
  const initialStart = entry ? new Date(entry.start) : slot ? slot.start : req.mode === "add" ? new Date(now.getTime() - 3_600_000) : justEnded ?? now;
  const initialEnd = slot ? slot.end : req.mode === "stop" || req.mode === "add" ? now : entry?.end ? new Date(entry.end) : null;
  const initialProject = entry?.projectId ?? preset?.projectId ?? null;

  const [projectId, setProjectId] = useState<string | null>(initialProject);
  const [taskId, setTaskId] = useState<string | undefined>(entry?.taskId ?? preset?.taskId);
  // Asked when a session on a task ends: is the task finished, or still ongoing?
  const [finished, setFinished] = useState(false);
  const [activity, setActivity] = useState(
    entry?.description ?? preset?.description ?? (preset?.taskId ? withTaskHeader("", undefined, taskById(preset.taskId)?.title) : ""),
  );
  // Keeps the task's name as a bold first line of the Activity, swapping it when the task changes.
  const swapHeader = (fromId: string | undefined, toId: string | undefined) =>
    setActivity((a) => withTaskHeader(a, taskById(fromId)?.title, taskById(toId)?.title));
  const [typeId, setTypeId] = useState<string>(entry ? entryTypeId(entry) : preset?.typeId ?? types[0]?.id ?? entryTypeId({}));
  const billableFor = (t: WorkType | undefined, pid: string | null) =>
    t?.billable === "yes" ? true : t?.billable === "no" ? false : projectById(pid)?.billable ?? false;
  const [billable, setBillable] = useState<boolean>(
    entry?.billable ?? billableFor(types.find((t) => t.id === typeId), initialProject),
  );
  const [date, setDate] = useState(toDate(initialStart));
  const [start, setStart] = useState(toTime(initialStart));
  const [end, setEnd] = useState(initialEnd ? toTime(initialEnd) : "");
  const [hours, setHours] = useState(
    initialEnd ? minutesToHours(Math.round((initialEnd.getTime() - initialStart.getTime()) / 60000)) : "",
  );

  const project = projectById(projectId);
  const startD = combine(date, start);

  /** End as a full date: if the end clock time is earlier than the start, it is the next day. */
  const endFor = (endTime: string) => {
    const e = combine(date, endTime);
    if (!e || !startD) return null;
    if (e <= startD) e.setDate(e.getDate() + 1);
    return e;
  };
  const endD = end ? endFor(end) : null;
  const minutes = startD && endD ? Math.round((endD.getTime() - startD.getTime()) / 60000) : null;

  // Keep End and Hours in sync: change one and the other follows.
  const onEnd = (v: string) => {
    setEnd(v);
    const e = v ? endFor(v) : null;
    setHours(e && startD ? minutesToHours(Math.round((e.getTime() - startD.getTime()) / 60000)) : "");
  };
  const onHours = (v: string) => {
    setHours(v);
    const m = parseHours(v);
    if (m !== null && m > 0 && startD) setEnd(toTime(new Date(startD.getTime() + m * 60000)));
    if (!v.trim()) setEnd("");
  };
  const onStart = (v: string) => {
    setStart(v);
    // Keep the end time fixed and recompute how long that was.
    const s = combine(date, v);
    if (s && end) {
      const e = combine(date, end)!;
      if (e <= s) e.setDate(e.getDate() + 1);
      setHours(minutesToHours(Math.round((e.getTime() - s.getTime()) / 60000)));
    }
  };
  const onProject = (id: string | null) => {
    setProjectId(id);
    if (taskId && taskId !== NEW_TASK && taskById(taskId)?.projectId !== id) {
      swapHeader(taskId, undefined);
      setTaskId(undefined); // tasks belong to a project
    }
    if (!entry) setBillable(billableFor(types.find((t) => t.id === typeId), id));
  };
  const onProjectFromTask = (id: string | null) => {
    setProjectId(id);
    if (!entry) setBillable(billableFor(types.find((t) => t.id === typeId), id));
  };
  // Picking a type is a deliberate choice, so it sets Billable even when editing.
  const onType = (t: WorkType) => {
    setTypeId(t.id);
    setBillable(billableFor(t, projectId));
  };
  const currentType = types.find((t) => t.id === typeId);
  // NEW_TASK = "make a new task from this activity" (created when the box is saved).
  const newTask = taskId === NEW_TASK;
  const task = newTask ? undefined : taskById(taskId);
  const taskChoices = openTasks(data.tasks ?? [], projectId ?? undefined, taskId);

  // What pressing the main button will do.
  const live = !end && (req.mode === "start" || (req.mode === "edit" && entry?.end === null));
  let error: string | null = null;
  if (!startD) error = "Pick a date and start time.";
  else if (live && startD > now) error = "A running timer can't start in the future.";
  else if (!live && !endD) error = "Add an end time or the number of hours.";
  else if (!live && minutes !== null && minutes <= 0) error = "End must be after start.";
  else if (hours && parseHours(hours) === null) error = "Hours should look like 4, 4.5 or 4:30.";
  else if (minutes !== null && minutes > 24 * 60) error = "A single session can't be longer than 24 hours.";

  const title = { start: "Start tracking", stop: "Stop timer", edit: "Edit session", add: "Add time" }[req.mode];
  const action =
    req.mode === "start" ? (live ? "Start timer" : "Save entry") : req.mode === "stop" ? "Stop & save" : "Save";

  // "Is the task finished?" only makes sense when a session on an unfinished task ends.
  // Notes from the other sessions on this task, one group per day, so you can see what you did before.
  const history: [string, TimeEntry[]][] = [];
  if (task) {
    const others = data.entries
      .filter((e) => e.taskId === task.id && e.id !== entry?.id)
      .sort((a, b) => a.start.localeCompare(b.start));
    for (const e of others) {
      const d = dayKey(new Date(e.start));
      const last = history[history.length - 1];
      if (last && last[0] === d) last[1].push(e);
      else history.push([d, [e]]);
    }
  }

  const askDone = (newTask || (!!task && !task.doneDay)) && !live;
  const taskTitle = newTask ? toPlain(activity).split("\n").map((l) => l.trim()).find(Boolean)?.slice(0, 120) : task?.title;

  const save = () => {
    if (error || !startD) return;
    let linked = task?.id;
    if (newTask) linked = addTask({ title: taskTitle || "Untitled task", projectId, createdDay: dayKey(startD) }).id;
    const fields = { projectId, typeId, description: activity.trim(), billable, taskId: linked };
    if (req.mode === "start" && live) startTimer({ ...fields, start: startD.toISOString() });
    else if (req.mode === "start" || req.mode === "add") addEntry({ ...fields, start: startD.toISOString(), end: endD!.toISOString() });
    else updateEntry(entry!.id, { ...fields, start: startD.toISOString(), end: live ? null : endD!.toISOString() });
    if (askDone && finished && endD && linked) updateTask(linked, { doneDay: dayKey(endD) });
    onClose();
  };

  const elapsedLive = live && startD && startD <= now ? now.getTime() - startD.getTime() : 0;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/40 p-4" onMouseDown={onClose}>
      <form
        className="card w-full max-w-lg p-5 shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" className="btn-ghost p-1.5" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_150px]">
            <Field label="Project">
              <div className="rounded-xl border border-border">
                <ProjectPicker value={projectId} onChange={onProject} wide />
              </div>
            </Field>
            <Field label="Project code">
              <input
                className="input w-full uppercase placeholder:normal-case"
                placeholder={project ? "e.g. ACM-01" : "Pick a project"}
                disabled={!project}
                value={project?.code ?? ""}
                onChange={(e) => project && updateProject(project.id, { code: e.target.value.toUpperCase() || undefined })}
              />
            </Field>
          </div>

          <Field label="Task (optional)">
              <select
                className="input w-full"
                value={taskId ?? ""}
                onChange={(e) => {
                  if (e.target.value === NEW_TASK) {
                    swapHeader(taskId, undefined);
                    return setTaskId(NEW_TASK);
                  }
                  const t = taskById(e.target.value || undefined);
                  swapHeader(taskId, t?.id);
                  setTaskId(t?.id);
                  if (t && t.projectId !== projectId) onProjectFromTask(t.projectId);
                }}
              >
                <option value="">No task</option>
                <option value={NEW_TASK}>+ New task from this activity</option>
                {taskChoices.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                    {projectId === null && t.projectId ? ` · ${projectById(t.projectId)?.name ?? ""}` : ""}
                    {t.doneDay ? " (done)" : ""}
                  </option>
                ))}
              </select>
            </Field>

          {history.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted"><History size={13} /> History · {task!.title}</div>
              <div className="max-h-48 space-y-3 overflow-y-auto rounded-xl border border-border bg-surface-2/50 px-3.5 py-3 text-sm">
                {history.map(([d, items]) => (
                  <div key={d}>
                    <div className="mb-1 text-xs font-semibold text-text">{usDate(d)}</div>
                    {items.map((e) =>
                      e.description.trim() ? <RichText key={e.id} text={e.description.trim()} className="text-muted" /> : null,
                    )}
                    {items.every((e) => !e.description.trim()) && <div className="text-xs text-muted">No notes</div>}
                  </div>
                ))}
              </div>
            </div>
          )}

          <Field label={history.length > 0 && date ? `Activity · ${usDate(date)}` : "Activity"}>
            <ActivityEditor value={activity} onChange={setActivity} autoFocus />
          </Field>

          <Field label="Type of work">
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Type of work">
              {types.map((t) => {
                const on = t.id === typeId;
                return (
                  <button
                    type="button"
                    key={t.id}
                    role="radio"
                    aria-checked={on}
                    title={t.hint}
                    onClick={() => onType(t)}
                    className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition ${
                      on ? "border-transparent bg-text text-surface" : "border-border text-text hover:bg-surface-2"
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ background: t.color }} />
                    {t.name}
                  </button>
                );
              })}
              {!currentType && (
                <span className="rounded-full border border-dashed border-border px-3 py-1 text-sm text-muted">Removed type</span>
              )}
            </div>
            {currentType?.hint && <p className="mt-1.5 font-normal">{currentType.hint}</p>}
          </Field>

          <Field label="Billable">
            <div className="flex w-max rounded-xl border border-border p-1">
              {[true, false].map((v) => (
                <button
                  type="button"
                  key={String(v)}
                  onClick={() => setBillable(v)}
                  className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${
                    billable === v ? (v ? "bg-emerald-600 text-white" : "bg-surface-2 text-text") : "text-muted hover:text-text"
                  }`}
                >
                  {v ? "Yes" : "No"}
                </button>
              ))}
            </div>
          </Field>

          <div className="rounded-xl bg-surface-2/70 p-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date">
                <input type="date" className="input w-full" value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label="Start time">
                <input type="time" className="input w-full" value={start} onChange={(e) => onStart(e.target.value)} />
              </Field>
              <Field label="End time">
                <input type="time" className="input w-full" value={end} onChange={(e) => onEnd(e.target.value)} />
              </Field>
              <Field label="Hours">
                <input className="input tabular w-full" inputMode="decimal" placeholder={live ? "running" : "e.g. 4 or 4:30"} value={hours} onChange={(e) => onHours(e.target.value)} />
              </Field>
            </div>
            <p className="mt-2 text-xs text-muted">
              {live
                ? `Leave End time and Hours empty to keep the timer running${elapsedLive ? ` (${formatHM(elapsedLive)} so far)` : ""}. Fill either one to save a finished session instead.`
                : minutes !== null && minutes > 0
                  ? `${formatHM(minutes * 60000)}${endD && startD && endD.getDate() !== startD.getDate() ? " (ends the next day)" : ""}. Change End time or Hours and the other updates itself.`
                  : "Change End time or Hours and the other updates itself."}
            </p>
          </div>
        </div>

        {askDone && (
          <div className="mt-4 rounded-xl border border-dashed border-border p-3">
            <div className="mb-2 text-xs font-medium text-muted">Is &ldquo;{taskTitle || "this task"}&rdquo; finished?</div>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Is the task finished?">
              <button type="button" role="radio" aria-checked={!finished} onClick={() => setFinished(false)}
                className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${!finished ? "border-accent bg-accent-soft text-accent" : "border-border text-muted hover:text-text"}`}>
                Still ongoing
              </button>
              <button type="button" role="radio" aria-checked={finished} onClick={() => setFinished(true)}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition ${finished ? "border-transparent bg-emerald-600 text-white" : "border-border text-muted hover:text-text"}`}>
                <Check size={15} /> Done
              </button>
            </div>
          </div>
        )}

        {error && <p className="mt-3 text-sm text-danger">{error}</p>}

        <div className="mt-5 flex items-center gap-2">
          {(req.mode === "edit" || req.mode === "stop") && (
            <button
              type="button"
              className="btn-ghost text-danger"
              onClick={() => {
                if (confirm(req.mode === "stop" ? "Discard this timer without saving it?" : "Delete this session?")) {
                  deleteEntries([entry!.id]);
                  onClose();
                }
              }}
            >
              {req.mode === "stop" ? "Discard" : "Delete"}
            </button>
          )}
          <div className="flex-1" />
          <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button type="submit" className={req.mode === "stop" ? "btn bg-rose-500 text-white hover:bg-rose-600" : "btn-primary"} disabled={!!error}>
            {req.mode === "start" && live && <Play size={14} fill="currentColor" />}
            {req.mode === "stop" && <Square size={12} fill="currentColor" />}
            {action}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="text-xs font-medium text-muted">
      <div className="mb-1">{label}</div>
      {children}
    </div>
  );
}

const NEW_TASK = "__new__";

/** "2026-12-14" -> "12/14/26" */
const usDate = (key: string) => {
  const [y, m, d] = key.split("-");
  return `${m}/${d}/${y.slice(2)}`;
};

/** Puts "**Task name**" on the first line of the activity (replacing the old task's line, if any). */
export function withTaskHeader(activity: string, oldTitle: string | undefined, newTitle: string | undefined): string {
  let rest = activity;
  const first = activity.split("\n")[0].trim();
  if (oldTitle && first === `**${oldTitle}**`) rest = activity.split("\n").slice(1).join("\n");
  else if (newTitle && first === `**${newTitle}**`) return activity; // already there
  return newTitle ? `**${newTitle}**\n${rest}` : rest;
}

/** End of the latest finished session if it ended in the last 10 minutes (same day), else null. */
export function recentEnd(entries: TimeEntry[], now: Date, withinMs = 10 * 60_000): Date | null {
  let best: Date | null = null;
  for (const e of entries) {
    if (!e.end) continue;
    const end = new Date(e.end);
    if (end > now || now.getTime() - end.getTime() > withinMs || end.toDateString() !== now.toDateString()) continue;
    if (!best || end > best) best = end;
  }
  return best;
}
