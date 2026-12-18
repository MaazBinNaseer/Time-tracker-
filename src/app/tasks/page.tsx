"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Pencil, Play, Plus, Square, Trash2, Undo2 } from "lucide-react";
import { useEntryDialog } from "@/components/EntryDialog";
import { TASKS_DAY_EVENT } from "@/components/SearchPalette";
import { ProjectPicker } from "@/components/ProjectPicker";
import { useNow, useStore } from "@/components/StoreProvider";
import { boardFor, workTime, type BoardItem } from "@/lib/tasks";
import { DEFAULT_HOURS_PER_DAY } from "@/lib/workdays";
import { addDays, dayKey, formatClock, formatHM, parseDayKey, parseHours } from "@/lib/time";
import { NO_PROJECT_COLOR, workTypesOf, type Task } from "@/lib/types";

/**
 * Tasks: one page per day with To Do, Ongoing and Done. Unfinished tasks carry over to the next
 * day by themselves; starting a task opens the same box as the Timesheet, and the time you log
 * moves the task along (see lib/tasks.ts).
 */
export default function TasksPage() {
  const { data, addTask, updateTask } = useStore();
  const now = useNow();
  const today = dayKey(now);
  const [day, setDay] = useState(today);
  // Search can send you here for a given day (?day=YYYY-MM-DD, or an event if this page is already open).
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("day");
    if (fromUrl && /^\d{4}-\d{2}-\d{2}$/.test(fromUrl)) setDay(fromUrl);
    const onDay = (e: Event) => setDay((e as CustomEvent<string>).detail);
    window.addEventListener(TASKS_DAY_EVENT, onDay);
    return () => window.removeEventListener(TASKS_DAY_EVENT, onDay);
  }, []);
  const [adding, setAdding] = useState<Col | null>(null);

  const board = useMemo(() => boardFor(day, data.tasks ?? [], data.entries, now), [day, data.tasks, data.entries, now]);
  const date = parseDayKey(day);
  const label = date.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric", year: date.getFullYear() === now.getFullYear() ? undefined : "numeric" });
  const step = (n: number) => setDay(dayKey(addDays(date, n)));
  const [notice, setNotice] = useState("");

  // Dragging a card to another column. Ongoing/Done are saved as "on this day" marks; a task with
  // time logged on this day is Ongoing because of that time, so it can't be dragged back to To Do.
  const move = (id: string, to: Col) => {
    const item = [...board.todo, ...board.ongoing, ...board.done].find((it) => it.task.id === id);
    if (!item) return;
    const { task } = item;
    const undone = task.doneDay === day ? { doneDay: undefined } : {};
    if (to === "done") updateTask(id, { doneDay: day });
    else if (to === "ongoing") updateTask(id, { ...undone, ongoingDay: day });
    else {
      updateTask(id, { ...undone, ...(task.ongoingDay === day && { ongoingDay: undefined }) });
      if (item.dayMs > 0 || item.running) {
        setNotice(`"${task.title}" has time logged on this day, so it stays in Ongoing. Delete or move that time on the Timesheet to make it a To Do again.`);
        setTimeout(() => setNotice(""), 6000);
      }
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <button className="btn-ghost p-1.5" onClick={() => step(-1)} aria-label="Previous day"><ChevronLeft size={20} /></button>
        <h1 className="min-w-[150px] text-center text-2xl font-semibold tracking-tight">{day === today ? `Today, ${label.replace(/^\w+, /, "")}` : label}</h1>
        <button className="btn-ghost p-1.5" onClick={() => step(1)} aria-label="Next day"><ChevronRight size={20} /></button>
        {day !== today && <button className="btn-ghost px-2 py-1 text-sm text-accent" onClick={() => setDay(today)}>Today</button>}
        <span className="flex-1" />
        <button className="btn-ghost text-accent" onClick={() => setAdding("todo")}><Plus size={16} /> Add task</button>
      </div>

      {notice && (
        <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-700 dark:text-amber-300" role="status">{notice}</div>
      )}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {COLS.map(({ key, title, tone }) => (
          <Column key={key} title={title} count={board[key].length} tone={tone} onDrop={(id) => move(id, key)}>
            {adding === key && <NewTask day={day} initial={key} onDone={() => setAdding(null)} onAdd={addTask} />}
            {board[key].map((it) => <Card key={it.task.id} item={it} kind={key} day={day} />)}
            {adding !== key && (
              <button className="px-1 text-left text-sm text-muted hover:text-text" onClick={() => setAdding(key)}>+ Add</button>
            )}
          </Column>
        ))}
      </div>
    </div>
  );
}

type Col = "todo" | "ongoing" | "done";
const DRAG_TYPE = "application/x-tempo-task";
const COLS: { key: Col; title: string; tone: "muted" | "accent" | "done" }[] = [
  { key: "todo", title: "To Do", tone: "muted" },
  { key: "ongoing", title: "Ongoing", tone: "accent" },
  { key: "done", title: "Done", tone: "done" },
];

function Column({ title, count, tone, onDrop, children }: { title: string; count: number; tone: "muted" | "accent" | "done"; onDrop: (taskId: string) => void; children: React.ReactNode }) {
  const [over, setOver] = useState(0); // counter, because dragenter/leave also fire for the cards inside
  const line = tone === "accent" ? "border-amber-500 text-amber-600 dark:text-amber-400" : tone === "done" ? "border-emerald-500 text-emerald-600 dark:text-emerald-400" : "border-border text-muted";
  return (
    <section
      className={`min-w-0 rounded-2xl transition ${over ? "bg-accent-soft/40 outline-2 outline-offset-4 outline-dashed outline-accent/50" : ""}`}
      onDragEnter={(e) => e.dataTransfer.types.includes(DRAG_TYPE) && setOver((n) => n + 1)}
      onDragLeave={(e) => e.dataTransfer.types.includes(DRAG_TYPE) && setOver((n) => Math.max(0, n - 1))}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
      }}
      onDrop={(e) => {
        const id = e.dataTransfer.getData(DRAG_TYPE);
        setOver(0);
        if (id) {
          e.preventDefault();
          onDrop(id);
        }
      }}
    >
      <h2 className={`mb-3 flex items-center gap-2 border-b-2 pb-2 text-xs font-semibold uppercase tracking-wider ${line}`}>
        {title} <span className="font-medium text-muted">{count}</span>
      </h2>
      <div className="flex min-h-24 flex-col gap-2.5">{children}</div>
    </section>
  );
}

function Card({ item, kind, day }: { item: BoardItem; kind: "todo" | "ongoing" | "done"; day: string }) {
  const { data, projectById, running, updateTask, deleteTask } = useStore();
  const hoursPerDay = data.settings?.hoursPerDay ?? DEFAULT_HOURS_PER_DAY;
  const openDialog = useEntryDialog();
  const now = useNow();
  const { task } = item;
  const project = projectById(task.projectId);
  const color = project?.color ?? NO_PROJECT_COLOR;

  // Same box as the Timesheet, with the project and task filled in.
  const start = () => openDialog({ mode: "start", preset: { projectId: task.projectId, taskId: task.id } });
  const stop = () => running && openDialog({ mode: "stop", entry: running });
  const rename = () => {
    const title = prompt("Rename task", task.title)?.trim();
    if (title) updateTask(task.id, { title });
  };
  const remove = () => confirm(`Delete "${task.title}"? The time you logged on it is kept.`) && deleteTask(task.id);

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(DRAG_TYPE, task.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      className={`card group flex cursor-grab items-center gap-3 px-3.5 py-3 active:cursor-grabbing ${item.running ? "!border-rose-500" : ""}`}
    >
      <span className="mt-2 h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
      <div className="min-w-0 flex-1">
        <div className="whitespace-pre-wrap break-words font-medium leading-snug">{task.title}</div>
        <div className="mt-0.5 flex min-h-6 items-center gap-1 text-xs text-muted">
          <span className="break-words">{project?.name ?? "No project"}</span>
          <span className="invisible flex gap-0.5 group-hover:visible max-md:visible">
            <button className="btn-ghost p-1" title="Rename" onClick={rename}><Pencil size={12} /></button>
            <button className="btn-ghost p-1 hover:text-danger" title="Delete" onClick={remove}><Trash2 size={12} /></button>
          </span>
        </div>
        {kind === "done" && (
          <span className="mt-1 inline-block rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
            title={`All the time logged on this task; ${hoursPerDay}h counts as one work day (Settings → Work week)`}>
            {(() => {
              const t = workTime(item.totalMs, hoursPerDay);
              return t ? `Took ${t}` : "No time logged";
            })()}
          </span>
        )}
        {kind === "todo" && item.since && (
          <span className="mt-1 inline-block rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">Ongoing since {short(item.since)}</span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
      {kind === "ongoing" && item.running && (
        <>
          <span className="tabular text-sm font-semibold text-rose-500">{formatClock(running ? now.getTime() - new Date(running.start).getTime() : item.dayMs)}</span>
          <RoundButton label="Stop" onClick={stop} className="border-rose-500 bg-rose-500 text-white"><Square size={11} fill="currentColor" /></RoundButton>
        </>
      )}
      {kind === "ongoing" && !item.running && (
        <>
          {item.dayMs > 0 && <span className="tabular text-sm text-muted">{formatHM(item.dayMs)}</span>}
          <RoundButton label="Mark done" onClick={() => updateTask(task.id, { doneDay: day })} className="text-emerald-600 dark:text-emerald-400"><Check size={14} /></RoundButton>
          <RoundButton label="Start" onClick={start}><Play size={12} fill="currentColor" className="ml-0.5" /></RoundButton>
        </>
      )}
      {kind === "todo" && (
        <>
          <RoundButton label="Mark done" onClick={() => updateTask(task.id, { doneDay: day })} className="text-emerald-600 dark:text-emerald-400"><Check size={14} /></RoundButton>
          <RoundButton label="Start" onClick={start}><Play size={12} fill="currentColor" className="ml-0.5" /></RoundButton>
        </>
      )}
      {kind === "done" && (
        <>
          {item.dayMs > 0 && <span className="tabular text-sm text-muted">{formatHM(item.dayMs)}</span>}
          <RoundButton label="Not done yet" onClick={() => updateTask(task.id, { doneDay: undefined })} className="group/undo border-emerald-500/40 text-emerald-600 dark:text-emerald-400">
            <Check size={14} className="group-hover/undo:hidden" />
            <Undo2 size={13} className="hidden group-hover/undo:block" />
          </RoundButton>
        </>
      )}
      </div>
    </div>
  );
}

function RoundButton({ label, onClick, className = "", children }: { label: string; onClick: () => void; className?: string; children: React.ReactNode }) {
  return (
    <button title={label} aria-label={label} onClick={onClick}
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border text-muted transition hover:bg-surface-2 hover:text-text ${className}`}>
      {children}
    </button>
  );
}

function NewTask({ day, initial, onAdd, onDone }: {
  day: string;
  initial: Col;
  onAdd: (t: { title: string; projectId: string | null; createdDay: string; doneDay?: string; ongoingDay?: string }) => Task;
  onDone: () => void;
}) {
  const { data, projectById, addEntry } = useStore();
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState<string | null>(null);
  const [column, setColumn] = useState<Col>(initial);
  // Optional hours for a task added straight to Ongoing or Done: saved as a real Timesheet session.
  const [hours, setHours] = useState("");
  const minutes = column === "todo" ? null : parseHours(hours);
  const badHours = column !== "todo" && hours.trim() !== "" && (minutes === null || minutes > 24 * 60);
  const save = () => {
    if (!title.trim() || badHours) return;
    const task = onAdd({
      title: title.trim(),
      projectId,
      createdDay: day,
      ...(column === "done" && { doneDay: day }),
      ...(column === "ongoing" && { ongoingDay: day }),
    });
    if (minutes) {
      const type = workTypesOf(data)[0];
      const billable = type?.billable === "yes" ? true : type?.billable === "no" ? false : projectById(projectId)?.billable ?? false;
      addEntry({ projectId, taskId: task.id, typeId: type?.id, description: task.title, billable, ...sessionTimes(day, minutes) });
    }
    setTitle("");
    setHours("");
  };
  // Click anywhere outside the box to close it; anything typed is added first, so nothing is lost.
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef({ save, onDone, title });
  latest.current = { save, onDone, title };
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) {
        if (latest.current.title.trim()) latest.current.save();
        latest.current.onDone();
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  return (
    <div ref={box} className="card p-2.5">
      <textarea
        autoFocus
        rows={2}
        className="input w-full resize-y"
        placeholder="What needs doing?"
        aria-label="New task"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            save();
          }
          if (e.key === "Escape") onDone();
        }}
      />
      <div className="mt-2 grid grid-cols-3 gap-1 rounded-xl border border-border p-1" role="radiogroup" aria-label="Add to">
        {COLS.map((c) => (
          <button key={c.key} type="button" role="radio" aria-checked={column === c.key} onClick={() => setColumn(c.key)}
            className={`rounded-lg px-2 py-1 text-xs font-medium transition ${column === c.key
              ? c.key === "done" ? "bg-emerald-600 text-white" : c.key === "ongoing" ? "bg-amber-500 text-white" : "bg-surface-2 text-text"
              : "text-muted hover:text-text"}`}>
            {c.title}
          </button>
        ))}
      </div>
      {column !== "todo" && (
        <label className="mt-2 block text-xs text-muted">
          <span className="mb-1 block font-medium">Hours worked (optional)</span>
          <span className="flex items-center gap-2">
            <input
              className={`input w-28 py-1.5 ${badHours ? "!border-danger" : ""}`}
              placeholder="e.g. 2 or 1:30"
              aria-label="Hours worked"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && save()}
            />
            <span className="min-w-0 flex-1">{badHours ? "Use 2, 1.5 or 1:30." : "Adds this time to the Timesheet."}</span>
          </span>
        </label>
      )}
      <div className="mt-2 flex items-center gap-2">
        <div className="min-w-0 flex-1 rounded-xl border border-border"><ProjectPicker value={projectId} onChange={setProjectId} wide /></div>
        <button className="btn-primary py-1.5" onClick={save} disabled={!title.trim() || badHours}>Add</button>
        <button className="btn-ghost py-1.5" onClick={onDone}>Close</button>
      </div>
      <p className="mt-1.5 text-xs text-muted">Enter adds it and keeps the box open for the next one. Click outside or press Esc to close.</p>
    </div>
  );
}

/** Where a session of `minutes` goes: today it ends now; on another day it starts at 9:00. */
function sessionTimes(day: string, minutes: number) {
  const now = new Date();
  const dayStart = parseDayKey(day);
  let start = day === dayKey(now) ? new Date(now.getTime() - minutes * 60_000) : new Date(dayStart.getTime() + 9 * 3_600_000);
  const latest = new Date(dayStart.getTime() + 24 * 3_600_000 - minutes * 60_000);
  if (start > latest) start = latest; // keep it on the chosen day
  if (start < dayStart) start = dayStart;
  return { start: start.toISOString(), end: new Date(start.getTime() + minutes * 60_000).toISOString() };
}

const short = (key: string) => parseDayKey(key).toLocaleDateString([], { month: "short", day: "numeric" });
