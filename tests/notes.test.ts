import { test } from "node:test";
import assert from "node:assert/strict";
import { visibleNotes } from "../src/lib/notes.ts";
import { parseLine, toPlain } from "../src/lib/richtext.ts";
import { mergeData } from "../src/lib/merge.ts";
import type { AppData, Note } from "../src/lib/types.ts";

const note = (id: string, at: string, extra: Partial<Note> = {}): Note => ({ id, kind: "meeting", title: id, at, body: "", createdAt: at, ...extra });
const now = new Date(2026, 11, 18, 12); // Thu Dec 18 2026

test("notes: pinned first, then newest first", () => {
  const list = [note("old", new Date(2026, 11, 1).toISOString()), note("new", new Date(2026, 11, 17).toISOString()), note("pin", new Date(2026, 10, 1).toISOString(), { pinned: true })];
  assert.deepEqual(visibleNotes(list, {}, now).map((n) => n.id), ["pin", "new", "old"]);
});

test("notes: range, project and search filters", () => {
  const list = [
    note("monday", new Date(2026, 11, 15, 9).toISOString(), { projectId: "p1", body: "- Penetrating slot" }),
    note("lastweek", new Date(2026, 11, 10).toISOString(), { people: ["Sarah"] }),
    note("nov", new Date(2026, 10, 20).toISOString(), { pinned: true }),
  ];
  assert.deepEqual(visibleNotes(list, { range: "week" }, now).map((n) => n.id), ["monday"]);
  assert.deepEqual(visibleNotes(list, { range: "month" }, now).map((n) => n.id), ["monday", "lastweek"]);
  assert.deepEqual(visibleNotes(list, { range: "pinned" }, now).map((n) => n.id), ["nov"]);
  assert.deepEqual(visibleNotes(list, { projectId: "p1" }, now).map((n) => n.id), ["monday"]);
  assert.deepEqual(visibleNotes(list, { projectId: null }, now).map((n) => n.id), ["nov", "lastweek"]);
  assert.deepEqual(visibleNotes(list, { query: "sarah" }, now).map((n) => n.id), ["lastweek"]);
  assert.deepEqual(visibleNotes(list, { query: "slot penetrating" }, now).map((n) => n.id), ["monday"]);
});

test("note text: headings, quotes and dividers", () => {
  assert.deepEqual(parseLine("# Discussed"), { kind: "heading", text: "Discussed" });
  assert.deepEqual(parseLine("> said so"), { kind: "quote", text: "said so" });
  assert.deepEqual(parseLine("---"), { kind: "divider" });
  assert.deepEqual(parseLine("- item"), { kind: "bullet", text: "item" });
  assert.equal(toPlain("# A\n> b\n---\n[x] c"), "A\nb\n—\n☑ c");
});

test("notes merge like tasks between two windows", () => {
  const base: AppData = { version: 1, projects: [], entries: [], updatedAt: "" };
  const a = { ...base, notes: [note("x", "2026-12-01T00:00:00Z", { updatedAt: "2026-12-02" })] };
  const b = { ...base, notes: [note("x", "2026-12-01T00:00:00Z", { title: "newer", updatedAt: "2026-12-03" }), note("y", "2026-12-01T00:00:00Z")] };
  const m = mergeData(a, b);
  assert.deepEqual(m.notes!.map((n) => n.title).sort(), ["newer", "y"]);
});
