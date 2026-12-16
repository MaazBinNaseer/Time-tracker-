"use client";

import { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Pencil, Play, Plus, Square, Trash2, Undo2 } from "lucide-react";
import { useEntryDialog } from "@/components/EntryDialog";
import { ProjectPicker } from "@/components/ProjectPicker";
import { useNow, useStore } from "@/components/StoreProvider";
import { boardFor, type BoardItem } from "@/lib/tasks";
import { addDays, dayKey, formatClock, formatHM, parseDayKey } from "@/lib/time";
import { NO_PROJECT_COLOR } from "@/lib/types";

/**
 * Tasks: one page per day with To Do, Ongoing and Done. Unfinished tasks carry over to the next
 * day by themselves; starting a task opens the same box as the Timesheet, and the time you log
 * moves the task along (see lib/tasks.ts).
 */
export default function TasksPage() {
  const { data, addTask } = useStore();
  const now = useNow();
  const today = dayKey(now);
  const [day, setDay] = useState(today);
  const [adding, setAdding] = useState(false);

  const board = useMemo(() => boardFor(day, data.tasks ?? [], data.entries, now), [day, data.tasks, data.entries, now]);
  const date = parseDayKey(day);
  const label = date.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric", year: date.getFullYear() === now.getFullYear() ? undefined : "numeric" });
  const step = (n: number) => setDay(dayKey(addDays(date, n)));

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <button className="btn-ghost p-1.5" onClick={() => step(-1)} aria-label="Previous day"><ChevronLeft size={20} /></button>
        <h1 className="min-w-[150px] text-center text-2xl font-semibold tracking-tight">{day === today ? `Today, ${label.replace(/^\w+, /, "")}` : label}</h1>
        <button className="btn-ghost p-1.5" onClick={() => step(1)} aria-label="Next day"><ChevronRight size={20} /></button>
        {day !== today && <button className="btn-ghost px-2 py-1 text-sm text-accent" onClick={() => setDay(today)}>Today</button>}
        <span className="flex-1" />
        <button className="btn-ghost text-accent" onClick={() => setAdding(true)}><Plus size={16} /> Add task</button>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <Column title="To Do" count={board.todo.length} tone="muted">
          {adding && <NewTask day={day} onDone={() => setAdding(false)} onAdd={addTask} />}
          {board.todo.map((it) => <Card key={it.task.id} item={it} kind="todo" day={day} />)}
          {!adding && (
            <button className="px-1 text-left text-sm text-muted hover:text-text" onClick={() => setAdding(true)}>+ Add</button>
          )}
        </Column>
        <Column title="Ongoing" count={board.ongoing.length} tone="accent">
          {board.ongoing.map((it) => <Card key={it.task.id} item={it} kind="ongoing" day={day} />)}
        </Column>
        <Column title="Done" count={board.done.length} tone="done">
          {board.done.map((it) => <Card key={it.task.id} item={it} kind="done" day={day} />)}
        </Column>
      </div>
    </div>
  );
}

function Column({ title, count, tone, children }: { title: string; count: number; tone: "muted" | "accent" | "done"; children: React.ReactNode }) {
  const line = tone === "accent" ? "border-accent text-accent" : tone === "done" ? "border-emerald-500 text-emerald-600 dark:text-emerald-400" : "border-border text-muted";
  return (
    <section className="min-w-0">
      <h2 className={`mb-3 flex items-center gap-2 border-b-2 pb-2 text-xs font-semibold uppercase tracking-wider ${line}`}>
        {title} <span className="font-medium text-muted">{count}</span>
      </h2>
      <div className="flex flex-col gap-2.5">{children}</div>
    </section>
  );
}

function Card({ item, kind, day }: { item: BoardItem; kind: "todo" | "ongoing" | "done"; day: string }) {
  const { projectById, running, updateTask, deleteTask } = useStore();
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
    <div className={`card group flex items-center gap-3 px-3.5 py-3 ${item.running ? "!border-rose-500" : ""}`}>
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
      <div className="min-w-0 flex-1">
        <div className={`truncate font-medium ${kind === "done" ? "text-muted line-through" : ""}`} title={task.title}>{task.title}</div>
        <div className="truncate text-xs text-muted">
          {project?.name ?? "No project"}
        </div>
        {kind === "todo" && item.since && (
          <span className="mt-1 inline-block rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">Ongoing since {short(item.since)}</span>
        )}
      </div>
      <span className="hidden gap-0.5 group-hover:flex max-md:flex">
        <button className="btn-ghost p-1" title="Rename" onClick={rename}><Pencil size={13} /></button>
        <button className="btn-ghost p-1 hover:text-danger" title="Delete" onClick={remove}><Trash2 size={13} /></button>
      </span>
      {kind === "ongoing" && item.running && (
        <>
          <span className="tabular text-sm font-semibold text-rose-500">{formatClock(running ? now.getTime() - new Date(running.start).getTime() : item.dayMs)}</span>
          <RoundButton label="Stop" onClick={stop} className="border-rose-500 bg-rose-500 text-white"><Square size={11} fill="currentColor" /></RoundButton>
        </>
      )}
      {kind === "ongoing" && !item.running && (
        <>
          <span className="tabular text-sm text-muted">{formatHM(item.dayMs)}</span>
          <RoundButton label="Mark done" onClick={() => updateTask(task.id, { doneDay: day })} className="text-emerald-600 dark:text-emerald-400"><Check size={14} /></RoundButton>
          <RoundButton label="Start" onClick={start}><Play size={12} fill="currentColor" className="ml-0.5" /></RoundButton>
        </>
      )}
      {kind === "todo" && <RoundButton label="Start" onClick={start}><Play size={12} fill="currentColor" className="ml-0.5" /></RoundButton>}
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

function NewTask({ day, onAdd, onDone }: { day: string; onAdd: (t: { title: string; projectId: string | null; createdDay: string }) => void; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState<string | null>(null);
  const save = () => {
    if (title.trim()) onAdd({ title: title.trim(), projectId, createdDay: day });
    setTitle("");
  };
  return (
    <div className="card p-2.5">
      <input
        autoFocus
        className="input w-full"
        placeholder="What needs doing?"
        aria-label="New task"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          if (e.key === "Escape") onDone();
        }}
      />
      <div className="mt-2 flex items-center gap-2">
        <div className="min-w-0 flex-1 rounded-xl border border-border"><ProjectPicker value={projectId} onChange={setProjectId} wide /></div>
        <button className="btn-primary py-1.5" onClick={save} disabled={!title.trim()}>Add</button>
        <button className="btn-ghost py-1.5" onClick={onDone}>Close</button>
      </div>
      <p className="mt-1.5 text-xs text-muted">Enter adds it and keeps this box open for the next one.</p>
    </div>
  );
}

const short = (key: string) => parseDayKey(key).toLocaleDateString([], { month: "short", day: "numeric" });
