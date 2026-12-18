"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ListChecks, Search, X } from "lucide-react";
import { highlight, search, type SearchOptions } from "@/lib/search";
import { addDays, dayKey, formatHM, parseDayKey } from "@/lib/time";
import { NO_PROJECT_COLOR, type Task } from "@/lib/types";
import { useEntryDialog } from "./EntryDialog";
import { useNow, useStore } from "./StoreProvider";

/** Anything can open the search window with this (the sidebar button, the phone's search icon). */
export const openSearch = () => window.dispatchEvent(new Event("tempo:search"));
/** Tells the Tasks page which day to show after a task is picked in search. */
export const TASKS_DAY_EVENT = "tempo:tasks-day";

type Range = "any" | "month" | "3m" | "pick";
const RANGES: { key: Range; label: string }[] = [
  { key: "any", label: "Any time" },
  { key: "month", label: "This month" },
  { key: "3m", label: "Last 3 months" },
  { key: "pick", label: "Pick dates" },
];
const PAGE = 30;

/**
 * The search window: Ctrl+K (⌘K on a Mac) or the Search button. Finds sessions and tasks by
 * anything you wrote; click a session to open its edit box, or a task to see it on the Tasks page.
 */
export function SearchPalette() {
  const { data, projectById, taskById } = useStore();
  const openDialog = useEntryDialog();
  const router = useRouter();
  const now = useNow();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [range, setRange] = useState<Range>("any");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [project, setProject] = useState<string>("all"); // "all" | "none" | project id
  const [shown, setShown] = useState(PAGE);
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const show = () => setOpen(true);
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("tempo:search", show);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("tempo:search", show);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  useEffect(() => {
    if (open) setTimeout(() => input.current?.select(), 0);
  }, [open]);

  const today = dayKey(now);
  const opts: SearchOptions = useMemo(() => {
    const o: SearchOptions = {};
    if (range === "month") o.from = today.slice(0, 8) + "01";
    if (range === "3m") o.from = dayKey(addDays(parseDayKey(today), -91));
    if (range === "pick") {
      if (from) o.from = from;
      if (to) o.to = to;
    }
    if (project !== "all") o.projectId = project === "none" ? null : project;
    return o;
  }, [range, from, to, project, today]);
  const result = useMemo(() => (open ? search(data, query, opts, now) : null), [open, data, query, opts, now]);

  useEffect(() => {
    setSel(0);
    setShown(PAGE);
  }, [query, opts]);

  if (!open) return null;

  const tasks = result?.tasks.slice(0, 5) ?? [];
  const sessions = result?.sessions.slice(0, shown) ?? [];
  const words = result?.words ?? [];
  const items = [...tasks.map((t) => ({ kind: "task" as const, t })), ...sessions.map((s) => ({ kind: "session" as const, s }))];

  const close = () => setOpen(false);
  const pickTask = (t: Task) => {
    const day = t.doneDay ?? today;
    close();
    router.push(`/tasks?day=${day}`);
    window.dispatchEvent(new CustomEvent(TASKS_DAY_EVENT, { detail: day }));
  };
  const choose = (i: number) => {
    const it = items[i];
    if (!it) return;
    if (it.kind === "task") pickTask(it.t);
    else {
      close();
      openDialog({ mode: "edit", entry: it.s.entry });
    }
  };
  const move = (d: number) => {
    const next = Math.max(0, Math.min(items.length - 1, sel + d));
    setSel(next);
    list.current?.querySelector(`[data-i="${next}"]`)?.scrollIntoView({ block: "nearest" });
  };

  const Mark = ({ text }: { text: string }) => (
    <>
      {highlight(text, words).map((p, i) =>
        p.hit ? <mark key={i} className="rounded-sm bg-amber-300 px-0.5 text-black">{p.text}</mark> : <span key={i}>{p.text}</span>,
      )}
    </>
  );
  const dateLabel = (key: string) =>
    parseDayKey(key).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric", year: key.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric" });

  return (
    <div className="fixed inset-0 z-50 bg-black/40 p-3 pt-[8vh] md:p-6 md:pt-[10vh]" onMouseDown={close}>
      <div
        className="card mx-auto flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden p-0 shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") close();
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            move(e.key === "ArrowDown" ? 1 : -1);
          }
          // Enter on a button presses that button; anywhere else it opens the highlighted result.
          if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) choose(sel);
        }}
        role="dialog"
        aria-label="Search"
      >
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <Search size={18} className="shrink-0 text-accent" />
          <input
            ref={input}
            className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted"
            placeholder="Search your notes, tasks and projects…"
            aria-label="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button className="btn-ghost p-1" onClick={close} aria-label="Close search"><X size={18} /></button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-b border-border px-4 py-2.5">
          {RANGES.map((r) => (
            <button key={r.key} onClick={() => {
              setRange(r.key);
              input.current?.focus();
            }}
              className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${range === r.key ? "border-transparent bg-accent text-white" : "border-border text-muted hover:text-text"}`}>
              {r.label}
            </button>
          ))}
          <select className="input ml-1 w-auto py-1 text-xs" value={project} onChange={(e) => setProject(e.target.value)} aria-label="Project">
            <option value="all">All projects</option>
            {data.projects.filter((p) => !p.archived).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            <option value="none">No project</option>
          </select>
          {range === "pick" && (
            <span className="flex basis-full items-center gap-1.5 pt-1.5 text-xs text-muted">
              From <input type="date" className="input w-auto py-1 text-xs" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
              to <input type="date" className="input w-auto py-1 text-xs" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
            </span>
          )}
        </div>

        <div ref={list} className="min-h-0 flex-1 overflow-y-auto">
          {!words.length ? (
            <p className="px-4 py-8 text-center text-sm text-muted">Type a word or two, like a well name, a client or a task. Every word has to match.</p>
          ) : !items.length ? (
            <p className="px-4 py-8 text-center text-sm text-muted">Nothing found{range !== "any" || project !== "all" ? " with these filters. Try Any time / All projects." : "."}</p>
          ) : (
            <>
              <div className="flex items-center justify-between px-4 pt-3 text-xs text-muted">
                <span>
                  <b className="text-text">{result!.sessions.length} {result!.sessions.length === 1 ? "session" : "sessions"}</b> ·{" "}
                  <b className="text-text">{formatHM(result!.totalMs)}</b>
                  {result!.tasks.length > 0 && ` · ${result!.tasks.length} ${result!.tasks.length === 1 ? "task" : "tasks"}`}
                </span>
              </div>
              {tasks.length > 0 && <Group>Tasks</Group>}
              {tasks.map((t, i) => (
                <button key={t.id} data-i={i} onMouseEnter={() => setSel(i)} onClick={() => choose(i)}
                  className={`flex w-full items-center gap-2.5 border-t border-border px-4 py-2.5 text-left text-sm ${sel === i ? "bg-surface-2" : ""}`}>
                  <ListChecks size={15} className="shrink-0 text-accent" />
                  <span className="min-w-0 flex-1 break-words"><Mark text={t.title} /> <span className="text-xs text-muted">· {projectById(t.projectId)?.name ?? "No project"}</span></span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${t.doneDay ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-amber-500/15 text-amber-700 dark:text-amber-400"}`}>
                    {t.doneDay ? `Done ${dateLabel(t.doneDay)}` : "Open"}
                  </span>
                </button>
              ))}
              {sessions.length > 0 && <Group>Sessions · newest first</Group>}
              {sessions.map((h, j) => {
                const i = tasks.length + j;
                const p = projectById(h.entry.projectId);
                const task = taskById(h.entry.taskId);
                return (
                  <button key={h.entry.id} data-i={i} onMouseEnter={() => setSel(i)} onClick={() => choose(i)}
                    className={`flex w-full gap-3 border-t border-border px-4 py-2.5 text-left ${sel === i ? "bg-surface-2" : ""}`}>
                    <span className="w-1 shrink-0 self-stretch rounded-full" style={{ background: p?.color ?? NO_PROJECT_COLOR }} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                        <span>{dateLabel(h.day)}</span>·
                        <span className="font-semibold" style={{ color: p?.color }}><Mark text={p?.name ?? "No project"} /></span>
                        {task && <span className="max-w-[240px] truncate rounded-md border border-accent/30 px-1.5 text-accent"><Mark text={task.title} /></span>}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block whitespace-pre-line break-words text-sm">
                        {h.text ? <Mark text={h.text} /> : <span className="text-muted">No notes</span>}
                      </span>
                    </span>
                    <span className="tabular shrink-0 text-sm font-semibold">{formatHM(h.ms)}</span>
                  </button>
                );
              })}
              {result!.sessions.length > shown && (
                <button className="w-full border-t border-border px-4 py-2.5 text-sm text-accent hover:bg-surface-2" onClick={() => setShown((n) => n + PAGE)}>
                  Show {Math.min(PAGE, result!.sessions.length - shown)} more
                </button>
              )}
            </>
          )}
        </div>

        <div className="hidden gap-4 border-t border-border px-4 py-2 text-[11px] text-muted md:flex">
          <span>↑ ↓ to move</span><span>Enter to open</span><span>Esc to close</span><span className="ml-auto">Ctrl + K opens search anywhere</span>
        </div>
      </div>
    </div>
  );
}

const Group = ({ children }: { children: React.ReactNode }) => (
  <div className="px-4 pb-1.5 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{children}</div>
);
