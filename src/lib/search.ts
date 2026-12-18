import { toPlain } from "./richtext.ts";
import { dayKey, entryDuration } from "./time.ts";
import { entryTypeId, workTypesOf, type AppData, type Task, type TimeEntry } from "./types.ts";

/**
 * Search everything you've logged: activity notes, task names, project names and codes, and types
 * of work. Every word you type has to appear somewhere in a session (in any order, any case), so
 * "theta 18" finds sessions that mention both.
 */
export interface SearchOptions {
  /** Only sessions on or after this day, "YYYY-MM-DD". */
  from?: string;
  /** Only sessions on or before this day. */
  to?: string;
  /** Only this project (null = "No project"); undefined = all projects. */
  projectId?: string | null;
}

export interface SessionHit {
  entry: TimeEntry;
  day: string;
  ms: number;
  /** The notes as plain text, for showing with the matches highlighted. */
  text: string;
}

export interface SearchResult {
  words: string[];
  tasks: Task[];
  sessions: SessionHit[];
  totalMs: number;
}

/** "Theta  18 " -> ["theta", "18"] */
export const searchWords = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean);

export function search(data: AppData, query: string, opts: SearchOptions = {}, now = new Date()): SearchResult {
  const words = searchWords(query);
  const empty = { words, tasks: [], sessions: [], totalMs: 0 };
  if (!words.length) return empty;

  const projects = new Map(data.projects.map((p) => [p.id, p]));
  const tasks = new Map((data.tasks ?? []).map((t) => [t.id, t]));
  const types = new Map(workTypesOf(data).map((t) => [t.id, t]));
  const has = (hay: string) => words.every((w) => hay.includes(w));

  const sessions: SessionHit[] = [];
  for (const e of data.entries) {
    const day = dayKey(new Date(e.start));
    if (opts.from && day < opts.from) continue;
    if (opts.to && day > opts.to) continue;
    if (opts.projectId !== undefined && e.projectId !== opts.projectId) continue;
    const text = toPlain(e.description);
    const p = e.projectId ? projects.get(e.projectId) : undefined;
    const hay = [text, e.taskId ? tasks.get(e.taskId)?.title : "", p?.name ?? "No project", p?.code ?? "", types.get(entryTypeId(e))?.name ?? ""]
      .join("\n")
      .toLowerCase();
    if (has(hay)) sessions.push({ entry: e, day, ms: entryDuration(e, now), text });
  }
  sessions.sort((a, b) => b.entry.start.localeCompare(a.entry.start));

  const taskHits = (data.tasks ?? [])
    .filter((t) => opts.projectId === undefined || t.projectId === opts.projectId)
    .filter((t) => has(`${t.title}\n${t.projectId ? projects.get(t.projectId)?.name ?? "" : ""}`.toLowerCase()))
    .sort((a, b) => Number(!!a.doneDay) - Number(!!b.doneDay) || (b.doneDay ?? b.createdDay).localeCompare(a.doneDay ?? a.createdDay));

  return { words, tasks: taskHits, sessions, totalMs: sessions.reduce((s, h) => s + h.ms, 0) };
}

/** Splits text into plain and matching pieces, so the matches can be highlighted. */
export function highlight(text: string, words: string[]): { text: string; hit: boolean }[] {
  if (!words.length || !text) return [{ text, hit: false }];
  const esc = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).sort((a, b) => b.length - a.length);
  const re = new RegExp(`(${esc.join("|")})`, "gi");
  return text
    .split(re)
    .filter((s) => s !== "")
    .map((s) => ({ text: s, hit: words.includes(s.toLowerCase()) }));
}
