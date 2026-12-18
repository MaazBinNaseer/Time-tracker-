// ".ts" so the tests can run this file with plain Node.
import type { Note } from "./types.ts";
import { toPlain } from "./richtext.ts";

export type NoteRange = "all" | "week" | "month" | "pinned";

/** Start of this week (Monday) and of this month, at midnight. */
function rangeStart(range: NoteRange, now: Date): Date | null {
  if (range === "week") {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  }
  if (range === "month") return new Date(now.getFullYear(), now.getMonth(), 1);
  return null;
}

/**
 * The notes to show on the Discussion page: filtered by range, project and search words, then
 * pinned notes first and the rest newest first.
 */
export function visibleNotes(
  notes: Note[],
  { range = "all", projectId, query = "" }: { range?: NoteRange; projectId?: string | null; query?: string },
  now = new Date(),
): Note[] {
  const from = rangeStart(range, now);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return notes
    .filter((n) => (range === "pinned" ? n.pinned : true))
    .filter((n) => !from || new Date(n.at) >= from)
    .filter((n) => projectId === undefined || (n.projectId ?? null) === projectId)
    .filter((n) => {
      if (!words.length) return true;
      const hay = [n.title, toPlain(n.body), ...(n.people ?? []), ...(n.props ?? []).map((p) => `${p.name} ${p.value}`)].join(" ").toLowerCase();
      return words.every((w) => hay.includes(w));
    })
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

/** "Edited just now", "Edited 12 min ago", "Edited 3 h ago", "Edited Dec 12". */
export function editedLabel(updatedAt: string | undefined, now = new Date()): string {
  if (!updatedAt) return "";
  const mins = Math.round((now.getTime() - new Date(updatedAt).getTime()) / 60000);
  if (mins < 1) return "Edited just now";
  if (mins < 60) return `Edited ${mins} min ago`;
  if (mins < 24 * 60) return `Edited ${Math.round(mins / 60)} h ago`;
  return `Edited ${new Date(updatedAt).toLocaleDateString([], { month: "short", day: "numeric" })}`;
}

/** Value for <input type="datetime-local"> in local time, and back. */
export const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const fromLocalInput = (v: string) => new Date(v).toISOString();
