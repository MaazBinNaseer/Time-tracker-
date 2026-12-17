import { test } from "node:test";
import assert from "node:assert/strict";
import { boardFor, daysToFinish } from "../src/lib/tasks.ts";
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

test("days to finish counts both the first and last day", () => {
  const tasks = [task("a", "2026-12-10", "2026-12-16"), task("b", "2026-12-16", "2026-12-16")];
  const now = new Date(at(16, 18));
  const b = boardFor("2026-12-16", tasks, [session("a", 14, 9, 12)], now);
  const a = b.done.find((i) => i.task.id === "a")!;
  assert.equal(a.startDay, "2026-12-14"); // first day time was logged, not the day it was added
  assert.equal(daysToFinish(a), 3);
  assert.equal(daysToFinish(b.done.find((i) => i.task.id === "b")!), 1);
});
