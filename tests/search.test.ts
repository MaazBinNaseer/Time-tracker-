import { test } from "node:test";
import assert from "node:assert/strict";
import { highlight, search } from "../src/lib/search.ts";
import type { AppData, TimeEntry } from "../src/lib/types.ts";

const at = (m: number, d: number, h: number) => new Date(2026, m - 1, d, h).toISOString();
const e = (id: string, description: string, m: number, d: number, extra: Partial<TimeEntry> = {}): TimeEntry => ({
  id, projectId: "law", description, start: at(m, d, 9), end: at(m, d, 11), ...extra,
});
const data: AppData = {
  version: 1,
  projects: [
    { id: "law", name: "Lawrenceburg", color: "#36f", code: "19022", createdAt: at(1, 1, 0) },
    { id: "trn", name: "Training", color: "#3c6", createdAt: at(1, 1, 0) },
  ],
  tasks: [{ id: "t1", title: "18 inch well - 25% Theta value", projectId: "law", createdDay: "2026-12-14" }],
  entries: [
    e("a", "Finished the 25% **Theta** value", 12, 17),
    e("b", "Set up theta sensitivity runs", 10, 22),
    e("c", "Read about anisotropy and Theta angles", 10, 5, { projectId: "trn" }),
    e("d", "Model setup", 12, 16, { taskId: "t1" }),
    e("x", "Inbox", 12, 17),
  ],
};
const ids = (r: ReturnType<typeof search>) => r.sessions.map((s) => s.entry.id);

test("finds notes in any case, newest first, with total hours", () => {
  const r = search(data, "THETA");
  assert.deepEqual(ids(r), ["a", "d", "b", "c"]); // d matches through its task's name
  assert.equal(r.totalMs, 4 * 2 * 3_600_000);
  assert.equal(r.sessions[0].text, "Finished the 25% Theta value"); // bold marks removed
  assert.deepEqual(r.tasks.map((t) => t.id), ["t1"]);
});

test("every word must match, and project names and codes count", () => {
  assert.deepEqual(ids(search(data, "theta training")), ["c"]);
  assert.deepEqual(ids(search(data, "19022 inbox")), ["x"]);
  assert.deepEqual(ids(search(data, "   ")), []);
});

test("filters by dates and project", () => {
  assert.deepEqual(ids(search(data, "theta", { from: "2026-10-01", to: "2026-10-31" })), ["b", "c"]);
  assert.deepEqual(ids(search(data, "theta", { projectId: "trn" })), ["c"]);
});

test("highlight splits out the matches", () => {
  assert.deepEqual(highlight("Theta and theta", ["theta"]), [
    { text: "Theta", hit: true }, { text: " and ", hit: false }, { text: "theta", hit: true },
  ]);
});
