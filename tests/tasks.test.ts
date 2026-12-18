import { test } from "node:test";
import assert from "node:assert/strict";
import { boardFor, daySummary, taskGroups, workTime } from "../src/lib/tasks.ts";
import type { Task, TimeEntry } from "../src/lib/types.ts";

const at = (day: number, h: number) => new Date(2026, 11, day, h).toISOString(); // December 2026, local time
const task = (id: string, createdDay: string, doneDay?: string): Task => ({ id, title: id, projectId: null, createdDay, doneDay });
const session = (taskId: string, day: number, from: number, to: number | null): TimeEntry => ({
  id: `${taskId}-${day}-${from}`, projectId: null, description: "", taskId, start: at(day, from), end: to === null ? null : at(day, to),
});
const ids = (items: { task: Task }[]) => items.map((i) => i.task.id);

test("a task carries over in To Do until it is done", () => {
  const tasks = [task("a", "2026-12-14")];
  assert.deepEqual(ids(boardFor("2026-12-13", tasks, [], new Date(at(16, 9))).todo), []); // before it existed
  assert.deepEqual(ids(boardFor("2026-12-14", tasks, [], new Date(at(16, 9))).todo), ["a"]);
  assert.deepEqual(ids(boardFor("2026-12-16", tasks, [], new Date(at(16, 9))).todo), ["a"]);
});

test("time on a day makes it Ongoing that day, and 'ongoing since' after", () => {
  const tasks = [task("a", "2026-12-14")];
  const entries = [session("a", 14, 9, 12)];
  const now = new Date(at(16, 9));
  const mon = boardFor("2026-12-14", tasks, entries, now);
  assert.deepEqual(ids(mon.ongoing), ["a"]);
  assert.equal(mon.ongoing[0].dayMs, 3 * 3_600_000);
  const wed = boardFor("2026-12-16", tasks, entries, now);
  assert.deepEqual(ids(wed.todo), ["a"]);
  assert.equal(wed.todo[0].since, "2026-12-14");
  assert.equal(wed.todo[0].totalMs, 3 * 3_600_000);
});

test("a running timer counts as Ongoing today", () => {
  const b = boardFor("2026-12-16", [task("a", "2026-12-16")], [session("a", 16, 9, null)], new Date(at(16, 10)));
  assert.deepEqual(ids(b.ongoing), ["a"]);
  assert.equal(b.ongoing[0].running, true);
});

test("done shows on its day only and stops carrying over", () => {
  const tasks = [task("a", "2026-12-14", "2026-12-15")];
  const now = new Date(at(16, 9));
  assert.deepEqual(ids(boardFor("2026-12-14", tasks, [], now).todo), ["a"]); // history: still to do on Monday
  assert.deepEqual(ids(boardFor("2026-12-15", tasks, [], now).done), ["a"]);
  const wed = boardFor("2026-12-16", tasks, [], now);
  assert.deepEqual([...ids(wed.todo), ...ids(wed.ongoing), ...ids(wed.done)], []);
});

test("a task added straight to Ongoing stays there that day, then carries over", () => {
  const tasks = [{ ...task("a", "2026-12-15"), ongoingDay: "2026-12-15" }];
  const now = new Date(at(16, 9));
  assert.deepEqual(ids(boardFor("2026-12-15", tasks, [], now).ongoing), ["a"]);
  const wed = boardFor("2026-12-16", tasks, [], now);
  assert.deepEqual(ids(wed.todo), ["a"]);
  assert.equal(wed.todo[0].since, "2026-12-15");
});

test("time on a task is shown in work days of 8 hours", () => {
  const h = 3_600_000;
  assert.equal(workTime(0), undefined);
  assert.equal(workTime(5 * h), "5h");
  assert.equal(workTime(8 * h), "1 day (8h)");
  assert.equal(workTime(13 * h), "1 day 5h (13h)");
  assert.equal(workTime(27.5 * h), "3 days 3h 30m (27h 30m)");
  assert.equal(workTime(12 * h, 6), "2 days (12h)"); // follows Settings' hours per day
});

test("the Timesheet day summary lists finished and open tasks", () => {
  const d = "2026-12-17";
  assert.equal(daySummary([], d, "notes"), "notes");
  assert.equal(daySummary([{ title: "A", doneDay: d }], d, ""), "Finished A.");
  assert.equal(daySummary([{ title: "A" }, { title: "B." }], d, ""), "Worked on A and B.");
  assert.equal(
    daySummary([{ title: "A", doneDay: d }, { title: "B", doneDay: d }, { title: "C", doneDay: d }, { title: "D" }], d, ""),
    "Finished A, B and C; still on D.",
  );
  assert.equal(daySummary([{ title: "A", doneDay: "2026-12-18" }], d, ""), "Worked on A."); // done on a later day
});

test("the Timesheet row splits tasks into Done and Still on, in the order given", () => {
  const d = "2026-12-17";
  assert.deepEqual(taskGroups([{ title: "A.", doneDay: d }, { title: "B" }, { title: "C", doneDay: d }], d), { done: ["A", "C"], open: ["B"] });
});
