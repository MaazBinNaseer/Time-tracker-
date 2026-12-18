import { dayKey, toSegments } from "./time.ts";
import type { Task, TimeEntry } from "./types.ts";

/**
 * The Tasks page shows one day at a time with three columns. Nothing about the columns is
 * stored; each day is worked out from the task's dates and the sessions logged on it:
 *
 *  - Done:    the task was marked done on this day.
 *  - Ongoing: not done yet, and time was logged on it this day (or its timer is running now),
 *             or it was put under Ongoing by hand on this day.
 *  - To Do:   not done yet and no time this day. Tasks carry over: a task created on Monday and
 *             never finished is in To Do on Tuesday, Wednesday... until it's done. If time was
 *             logged on it on an earlier day, it's marked "ongoing since" that day.
 */
export interface BoardItem {
  task: Task;
  /** Time logged on this task on the shown day. */
  dayMs: number;
  /** Time logged on this task on every day. */
  totalMs: number;
  /** Its timer is running right now. */
  running: boolean;
  /** First day any time was logged on it, if before the shown day ("Ongoing since ..."). */
  since?: string;
  /** Day work on it began: first day with time logged or put under Ongoing, else the day it was added. */
  startDay: string;
}

export interface Board {
  todo: BoardItem[];
  ongoing: BoardItem[];
  done: BoardItem[];
}

export function boardFor(day: string, tasks: Task[], entries: TimeEntry[], now: Date): Board {
  const perDay = new Map<string, Map<string, number>>(); // taskId -> day -> ms
  const running = new Set<string>();
  for (const seg of toSegments(entries.filter((e) => e.taskId), now)) {
    const id = seg.entry.taskId!;
    let days = perDay.get(id);
    if (!days) perDay.set(id, (days = new Map()));
    days.set(seg.day, (days.get(seg.day) ?? 0) + seg.ms);
    if (seg.entry.end === null) running.add(id);
  }
  const today = dayKey(now);
  const board: Board = { todo: [], ongoing: [], done: [] };
  for (const task of tasks) {
    const days = perDay.get(task.id) ?? new Map<string, number>();
    const dayMs = days.get(day) ?? 0;
    const totalMs = [...days.values()].reduce((s, ms) => s + ms, 0);
    const isRunning = running.has(task.id) && day === today;
    const first = [...days.keys(), ...(task.ongoingDay ? [task.ongoingDay] : [])].sort()[0];
    const item: BoardItem = { task, dayMs, totalMs, running: isRunning, since: first && first < day ? first : undefined, startDay: first && first < task.createdDay ? first : first ?? task.createdDay };
    if (task.doneDay === day) board.done.push(item);
    else if (task.createdDay > day || (task.doneDay && task.doneDay < day)) continue; // not on this day's page
    else if (dayMs > 0 || isRunning || task.ongoingDay === day) board.ongoing.push(item);
    else board.todo.push(item);
  }
  // Running first, then most time today; To Do keeps the order tasks were added in.
  board.ongoing.sort((a, b) => Number(b.running) - Number(a.running) || b.dayMs - a.dayMs);
  board.done.sort((a, b) => b.dayMs - a.dayMs);
  return board;
}

/**
 * Time spent on a task, written in work days: every `hoursPerDay` hours (8 by default) counts as
 * one day. 13h -> "1 day 5h (13h)", 5h -> "5h", 0 -> undefined (no time logged).
 */
export function workTime(ms: number, hoursPerDay = 8): string | undefined {
  const mins = Math.round(ms / 60_000);
  if (mins <= 0) return undefined;
  const hm = (m: number) => {
    const h = Math.floor(m / 60), r = m % 60;
    return h && r ? `${h}h ${r}m` : h ? `${h}h` : `${r}m`;
  };
  const perDay = Math.round(hoursPerDay * 60);
  const days = Math.floor(mins / perDay);
  if (!days) return hm(mins);
  const rest = mins - days * perDay;
  return `${days} ${days === 1 ? "day" : "days"}${rest ? ` ${hm(rest)}` : ""} (${hm(mins)})`;
}

/** Tasks you could log time on: not done yet (plus `keep`, the one already chosen). */
export function openTasks(tasks: Task[], projectId: string | null | undefined, keep?: string): Task[] {
  return tasks.filter((t) => t.id === keep || (!t.doneDay && (projectId === undefined || t.projectId === projectId)));
}

/** "A", "A and B", "A, B and C" */
const listOf = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/**
 * One sentence about a project's day on the Timesheet, built from its tasks (no AI):
 * "Finished A and B; still on C." Tasks marked done on that day count as finished.
 * With no tasks it returns `fallback` (the notes).
 */
/**
 * The Timesheet row's summary, split by status: tasks finished on `day` and tasks still going.
 * Keeps the order given (the row passes them oldest first). Titles lose a trailing "." or ",".
 */
export function taskGroups(tasks: Pick<Task, "title" | "doneDay">[], day: string): { done: string[]; open: string[] } {
  const clean = (t: string) => t.trim().replace(/[.;,]+$/, "");
  return {
    done: tasks.filter((t) => t.doneDay === day).map((t) => clean(t.title)),
    open: tasks.filter((t) => t.doneDay !== day).map((t) => clean(t.title)),
  };
}

export function daySummary(tasks: Pick<Task, "title" | "doneDay">[], day: string, fallback: string): string {
  if (!tasks.length) return fallback;
  const clean = (t: string) => t.trim().replace(/[.;,]+$/, "");
  const done = tasks.filter((t) => t.doneDay === day).map((t) => clean(t.title));
  const open = tasks.filter((t) => t.doneDay !== day).map((t) => clean(t.title));
  if (done.length && open.length) return `Finished ${listOf(done)}; still on ${listOf(open)}.`;
  if (done.length) return `Finished ${listOf(done)}.`;
  return `Worked on ${listOf(open)}.`;
}
