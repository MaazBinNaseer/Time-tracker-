"use client";

import { dayKind } from "@/lib/workdays";
import { toSummary } from "@/lib/richtext";
import { useMemo, useState } from "react";
import { Check, ChevronDown, Clock3, ListChecks, Pencil, Play, Plus, Sparkle, Trash2 } from "lucide-react";
import { taskGroups } from "@/lib/tasks";
import { useEntryDialog } from "@/components/EntryDialog";
import { BillableBadge, CodeBadge } from "@/components/ProjectPicker";
import { useNow, useStore } from "@/components/StoreProvider";
import { dayKey, formatClock, formatDayLabel, formatHM, formatTime, parseDayKey, rollupByDay, startOfWeek, type ProjectDay } from "@/lib/time";
import { TypeTag } from "@/components/TypeTag";
import { RichText } from "@/components/RichText";
import { entryTypeId, NO_PROJECT_COLOR, workTypesOf, type TimeEntry } from "@/lib/types";

const PAGE = 14;

export default function TimerPage() {
  const { data } = useStore();
  const now = useNow();
  const openDialog = useEntryDialog();
  const [shownDays, setShownDays] = useState(PAGE);

  const days = useMemo(() => rollupByDay(data.entries, now), [data.entries, now]);
  const todayMs = days.find((d) => d.day === dayKey(now))?.ms ?? 0;
  const weekStart = dayKey(startOfWeek(now));
  const weekMs = days.filter((d) => d.day >= weekStart).reduce((s, d) => s + d.ms, 0);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Timesheet</h1>
          <p className="mt-1 text-sm text-muted">Each project shows once per day. Click a row to see the whole entry.</p>
        </div>
        <div className="flex items-center gap-3">
          <Stat label="Today" value={formatHM(todayMs)} />
          <Stat label="This week" value={formatHM(weekMs)} />
          <button className="btn-primary" onClick={() => openDialog({ mode: "add" })}><Plus size={16} /> Add time</button>
        </div>
      </div>

      {days.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-5">
          {days.slice(0, shownDays).map((d) => (
            <section key={d.day} className="card overflow-hidden">
              <header className="flex items-center justify-between border-b border-border bg-surface-2/60 px-4 py-2.5 text-sm">
                <span className="flex items-center gap-2 font-semibold">
                  {formatDayLabel(d.day, now)}
                  <DayOffTag day={d.day} />
                </span>
                <span className="text-muted">
                  Total <span className="tabular ml-1 font-semibold text-text">{formatHM(d.ms)}</span>
                </span>
              </header>
              <ul className="divide-y divide-border">
                {d.projects.map((p) => (
                  <ProjectDayRow key={String(p.projectId)} row={p} onEdit={(entry) => openDialog({ mode: "edit", entry })} />
                ))}
              </ul>
            </section>
          ))}
          {days.length > shownDays && (
            <button className="btn-outline mx-auto flex" onClick={() => setShownDays((n) => n + PAGE)}>Show older days</button>
          )}
        </div>
      )}

    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface px-3 py-1.5 text-right">
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className="tabular text-sm font-semibold">{value}</div>
    </div>
  );
}

function ProjectDayRow({ row, onEdit }: { row: ProjectDay; onEdit: (e: TimeEntry) => void }) {
  const { data, projectById, deleteEntries, taskById } = useStore();
  const types = workTypesOf(data);
  const typeOf = (e: TimeEntry) => types.find((t) => t.id === entryTypeId(e));
  const rowTypes = [...new Set(row.sessions.map((s) => entryTypeId(s.entry)))];
  const openDialog = useEntryDialog();
  const [open, setOpen] = useState(false);
  const project = projectById(row.projectId);
  const color = project?.color ?? NO_PROJECT_COLOR;
  const n = row.sessions.length;
  // Tasks in the order you worked on them (oldest session first).
  const oldestFirst = [...row.sessions].sort((a, b) => (a.entry.start < b.entry.start ? -1 : 1));
  const rowTasks = [...new Set(oldestFirst.map((s) => s.entry.taskId).filter(Boolean))].map((id) => taskById(id)).filter((t) => !!t);
  // The day's summary: a "Done" line and a "Still on" line from the tasks, or the notes when there are none.
  const groups = taskGroups(rowTasks, row.sessions[0]?.day ?? "");
  const summary = rowTasks.length ? "" : row.descriptions.map(toSummary).join(" · ");

  return (
    <li>
      <div className="group flex items-center gap-3 px-4 py-3">
        <button onClick={() => setOpen((o) => !o)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-expanded={open}>
          <span className="min-h-9 w-1 shrink-0 self-stretch rounded-full" style={{ background: color }} />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2 overflow-hidden">
              <span className="max-w-[50%] shrink-0 truncate font-medium" style={{ color: project ? color : undefined }}>
                {project?.name ?? "No project"}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <CodeBadge code={project?.code} />
                {rowTypes.map((id) => <span key={id} className="hidden sm:inline-flex"><TypeTag type={types.find((t) => t.id === id)} /></span>)}
                {row.billableMs > 0 && <BillableBadge partial={row.billableMs < row.ms} />}
              </span>
              {row.running && <span className="shrink-0 rounded-full bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-500">Running</span>}
              {/* One task: its tag (with ✓). Several: one summary chip; click the row to see each session's task. */}
              {rowTasks.length === 1 && <TaskTag task={rowTasks[0]} day={row.sessions[0]?.day} />}
              {rowTasks.length > 1 && (() => {
                const done = rowTasks.filter((t) => t.doneDay).length;
                return (
                  <span className="hidden shrink-0 items-center gap-1 rounded-md border border-accent/30 px-1.5 py-0.5 text-[11px] font-medium text-accent sm:inline-flex"
                    title={rowTasks.map((t) => `${t.doneDay ? "✓" : "•"} ${t.title}`).join("\n")}>
                    <ListChecks size={12} className="shrink-0" />
                    {rowTasks.length} tasks{done ? ` · ${done} done` : ""}
                  </span>
                );
              })()}
            </div>
            {rowTasks.length > 0 ? (
              <div className="mt-1 space-y-1 text-[15px] font-semibold leading-snug text-text dark:text-white" style={{ fontFamily: SUMMARY_FONT }}>
                {groups.done.length > 0 && <StatusLine label={`Done ${groups.done.length}`} tone="done" items={groups.done} />}
                {groups.open.length > 0 && <StatusLine label="Still on" tone="open" items={groups.open} />}
              </div>
            ) : summary ? (
              <div className="mt-0.5 flex items-start gap-1.5 text-text dark:text-white" style={{ fontFamily: SUMMARY_FONT }}>
                <Sparkle size={13} className="mt-[3px] shrink-0 text-accent" aria-hidden />
                <span className="break-words text-[15px] font-semibold leading-snug">{summary}</span>
              </div>
            ) : (
              <div className="truncate text-sm text-muted">No description</div>
            )}
          </div>
          <span className="hidden items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium text-muted sm:flex">
            {n} {n === 1 ? "session" : "sessions"}
            <ChevronDown size={14} className={`transition ${open ? "rotate-180" : ""}`} />
          </span>
          <span className="tabular w-20 text-right font-semibold">{formatClock(row.ms)}</span>
        </button>
        <button
          className="btn-ghost p-2 opacity-60 group-hover:opacity-100"
          title="Continue this project"
          onClick={() => openDialog({ mode: "start", preset: { projectId: row.projectId, description: row.sessions[0]?.entry.description ?? "", typeId: row.sessions[0]?.entry.typeId } })}
        >
          <Play size={16} />
        </button>
      </div>
      {open && (
        // Opened row: every session with its whole activity text (lists, bold, checkboxes), not a one-line summary.
        <div className="relative border-t border-border bg-surface-2/50 py-3 pl-8 pr-4 sm:pl-10">
          <span className="absolute bottom-0 left-4 top-0 w-1 opacity-30" style={{ background: color }} />
          {row.sessions.map((s, i) => (
            <div key={s.entry.id + s.day} className={i > 0 ? "mt-3 border-t border-dashed border-border pt-3" : ""}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                <span className="flex items-center gap-1.5">
                  <Clock3 size={14} />
                  <span className="tabular font-semibold text-text">
                    {formatTime(s.start)} – {s.entry.end === null ? "now" : formatTime(s.end)}
                  </span>
                </span>
                {taskById(s.entry.taskId) && (
                  <span className="flex items-center gap-1 text-accent"><ListChecks size={14} />{taskById(s.entry.taskId)!.title}</span>
                )}
                <TypeTag type={typeOf(s.entry)} />
                <span>{s.entry.billable ? "Billable" : "Not billable"}</span>
                <span className="tabular">{formatHM(s.ms)}</span>
              </div>
              <div className="mt-2 break-words text-[15px] leading-relaxed">
                {s.entry.description.trim() ? <RichText text={s.entry.description.trim()} /> : <span className="text-muted">No description</span>}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="btn-outline px-3 py-1.5 text-accent" onClick={() => onEdit(s.entry)}>
                  <Pencil size={14} /> Edit
                </button>
                {s.entry.end !== null && (
                  <button className="btn-outline px-3 py-1.5 hover:text-danger" onClick={() => confirm("Delete this session?") && deleteEntries([s.entry.id])}>
                    <Trash2 size={14} /> Delete
                  </button>
                )}
              </div>
            </div>
          ))}
          <button
            className="btn-outline mt-3 px-3 py-1.5"
            onClick={() => openDialog({ mode: "start", preset: { projectId: row.projectId, description: row.sessions[0]?.entry.description ?? "", typeId: row.sessions[0]?.entry.typeId } })}
          >
            <Play size={14} /> Continue this project
          </button>
        </div>
      )}
    </li>
  );
}

/** The task a row's time was for. The ✓ marks it done (on that day); a done task shows it in green. */
function TaskTag({ task, day }: { task: import("@/lib/types").Task; day?: string }) {
  const { updateTask } = useStore();
  const done = !!task.doneDay;
  return (
    <span className={`hidden min-w-0 max-w-[220px] items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium sm:inline-flex ${done ? "border-emerald-500/30 text-emerald-600 dark:text-emerald-400" : "border-accent/30 text-accent"}`}>
      <ListChecks size={12} className="shrink-0" />
      <span className="truncate">{task.title}</span>
      {done ? (
        <Check size={12} className="shrink-0" aria-label="Done" />
      ) : (
        <span
          role="button"
          tabIndex={0}
          title="Mark this task done"
          aria-label={`Mark ${task.title} done`}
          className="ml-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-current opacity-70 hover:bg-emerald-600 hover:text-white hover:opacity-100"
          onClick={(e) => {
            e.stopPropagation();
            updateTask(task.id, { doneDay: day });
          }}
        >
          <Check size={10} />
        </span>
      )}
    </span>
  );
}

function EmptyState() {
  return (
    <div className="card grid place-items-center px-6 py-16 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-accent-soft text-accent">
        <Clock3 size={26} />
      </div>
      <h2 className="mt-4 text-lg font-semibold">No time tracked yet</h2>
      <p className="mt-1 max-w-sm text-sm text-muted">
        Type what you are working on in the bar above, pick a project, and press the play button. Your sessions will appear here, grouped per project per day.
      </p>
    </div>
  );
}

/** "Holiday: Thanksgiving Day" or "Day off" when time was logged on a non-work day. */
function DayOffTag({ day }: { day: string }) {
  const { data } = useStore();
  const off = dayKind(parseDayKey(day), data.settings);
  if (off.kind === "work") return null;
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${off.kind === "holiday" ? "bg-accent-soft text-accent" : "bg-surface-2 text-muted"}`}>
      {off.kind === "holiday" ? `Holiday: ${off.name}` : "Day off"}
    </span>
  );
}

/** IBM Plex Sans Condensed SemiBold, loaded in app/layout.tsx. */
/** One line of the day summary: a small colored label, then the task names separated by dots. */
function StatusLine({ label, tone, items }: { label: string; tone: "done" | "open"; items: string[] }) {
  const pill = tone === "done" ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/15 text-amber-600 dark:text-amber-400";
  return (
    <div className="break-words">
      <span className={`mr-2 inline-block rounded px-1.5 py-px align-[1px] font-sans text-[10.5px] font-bold uppercase tracking-wide ${pill}`}>{label}</span>
      {items.map((t, i) => <span key={i}>{i > 0 && <span className="mx-1.5 text-muted">·</span>}{t}</span>)}
    </div>
  );
}

const SUMMARY_FONT = 'var(--font-summary), ui-sans-serif, system-ui, sans-serif';
