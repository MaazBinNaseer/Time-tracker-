import { addDays, dayKey, startOfDay } from "./time";
import type { AppData, Note, Project, Task, TimeEntry } from "./types";

/** Two weeks of believable sample data, so the dashboard has something to show. */
export function demoData(): AppData {
  const projects: Project[] = [
    { id: "p-web", name: "Website redesign", client: "Acme", code: "ACM-WEB", billable: true, color: "#2a78d6", createdAt: new Date().toISOString() },
    { id: "p-app", name: "Mobile app", client: "Acme", code: "ACM-APP", billable: true, color: "#eb6834", createdAt: new Date().toISOString() },
    { id: "p-learn", name: "Learning", code: "LRN", color: "#1baf7a", createdAt: new Date().toISOString() },
    { id: "p-admin", name: "Admin & email", code: "ADM", color: "#eda100", createdAt: new Date().toISOString() },
  ];
  const plan: [string, string, number, number, string][] = [
    // projectId, description, start hour, length in minutes, type of work
    ["p-admin", "Inbox", 9, 30, "type-admin"],
    ["p-web", "Homepage layout", 9.5, 110, "type-office"],
    ["p-app", "Site visit", 11.5, 70, "type-field"],
    ["p-web", "Review with client", 14, 45, "type-meeting"],
    ["p-learn", "Next.js course", 15, 50, "type-training"],
    ["p-web", "Fix navbar bugs", 16, 75, "type-office"],
  ];
  const entries: TimeEntry[] = [];
  const today = startOfDay(new Date());
  for (let d = 13; d >= 1; d--) {
    const day = addDays(today, -d);
    if (day.getDay() === 0) continue; // Sundays off
    plan.forEach(([projectId, description, hour, mins, typeId], i) => {
      if ((d + i) % 4 === 0) return; // vary the days a bit
      const start = new Date(day.getTime() + hour * 3_600_000 + ((d * 7) % 20) * 60_000);
      const end = new Date(start.getTime() + (mins + ((d * 13 + i * 7) % 30) - 15) * 60_000);
      entries.push({ id: `demo-${d}-${i}`, projectId, typeId, description, billable: projectId === "p-web" || projectId === "p-app", start: start.toISOString(), end: end.toISOString() });
    });
  }
  // A few tasks for the Tasks page, linked to the sessions above.
  const first = dayKey(addDays(today, -13));
  const tasks: Task[] = [
    { id: "t-home", title: "Homepage layout", projectId: "p-web", createdDay: first },
    { id: "t-nav", title: "Fix navbar bugs", projectId: "p-web", createdDay: first, doneDay: dayKey(addDays(today, -1)) },
    { id: "t-course", title: "Finish the Next.js course", projectId: "p-learn", createdDay: first },
    { id: "t-report", title: "Write the site visit report", projectId: "p-app", createdDay: dayKey(today) },
  ];
  const taskFor: Record<string, string> = { "Homepage layout": "t-home", "Fix navbar bugs": "t-nav", "Next.js course": "t-course" };
  for (const e of entries) if (taskFor[e.description]) e.taskId = taskFor[e.description];
  // A couple of notes for the Discussion page.
  const at = (daysAgo: number, h: number) => new Date(addDays(today, -daysAgo).getTime() + h * 3_600_000).toISOString();
  const notes: Note[] = [
    {
      id: "n-review", kind: "meeting", title: "Homepage review with Acme", at: at(1, 14), projectId: "p-web", people: ["Sarah", "Mike"], pinned: true,
      body: "# Discussed\n- Hero section looks good, keep the blue\n- Navbar needs a search button\n# Action items\n[x] Send the updated mockup\n[ ] Fix navbar on phones",
      createdAt: at(1, 15),
    },
    { id: "n-ideas", kind: "scratch", title: "Ideas for the app", at: at(2, 10), projectId: "p-app", body: "Try a bottom tab bar.\n> Keep it simple - Sarah\n---\n[ ] Ask about offline mode", createdAt: at(2, 10) },
  ];
  return { version: 1, projects, entries, tasks, notes, updatedAt: new Date().toISOString() };
}
