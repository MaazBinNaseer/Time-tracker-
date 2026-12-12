"use client";

import { toSummary } from "@/lib/richtext";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Cloud, Download, FileInput, FileSpreadsheet, FolderOpen, HardDrive, KeyRound, LogOut, Plus, RotateCcw, Monitor, Sparkles, Trash2, Upload, UserPlus, Users } from "lucide-react";
import { useStore } from "@/components/StoreProvider";
import { demoData } from "@/lib/demo";
import { addUser, changePassword, listUsers, removeUser, resetUserPassword, setUserRole, type SessionUser } from "@/lib/storage";
import { chooseFolder, folderSupported, leaveFolderMode } from "@/lib/storage/folder";
import { formatHours, rollupByDay } from "@/lib/time";
import { DEFAULT_WORK_TYPES, emptyData, entryTypeId, PROJECT_COLORS, workTypesOf, type AppData, type WorkType } from "@/lib/types";
import { uid } from "@/components/StoreProvider";
import { ACCENTS, getAccent, setAccent, getTheme, setTheme, type Theme } from "@/lib/theme";
import { DEFAULT_HOURS_PER_DAY, DEFAULT_SKIP_FEDERAL, DEFAULT_WORK_DAYS, federalHolidays } from "@/lib/workdays";

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

const csvCell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;

export default function SettingsPage() {
  const { data, adapter, replaceData, projectById, user, signOut, updateSettings } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const stamp = new Date().toISOString().slice(0, 10);

  const exportJson = () => download(`tempo-backup-${stamp}.json`, JSON.stringify(data, null, 2), "application/json");

  const exportCsv = () => {
    // One row per project per day: the same rolled-up view as the timer page.
    const rows = [["Date", "Project", "Code", "Client", "Hours", "Billable hours", "Sessions", "Types of work", "Activities"].map(csvCell).join(",")];
    const types = workTypesOf(data);
    // "Fieldwork 3.5h; Travel 1h": how the day's hours on this project split by type.
    const typeSplit = (sessions: { entry: { typeId?: string }; ms: number }[]) => {
      const by = new Map<string, number>();
      for (const s of sessions) by.set(entryTypeId(s.entry), (by.get(entryTypeId(s.entry)) ?? 0) + s.ms);
      return [...by.entries()].sort((x, y) => y[1] - x[1])
        .map(([id, ms]) => `${types.find((t) => t.id === id)?.name ?? "Removed type"} ${formatHours(ms, 2).replace(/\.?0+$/, "")}h`).join("; ");
    };
    for (const d of rollupByDay(data.entries.filter((e) => e.end), new Date()).reverse()) {
      for (const p of d.projects) {
        const proj = projectById(p.projectId);
        rows.push([d.day, proj?.name ?? "No project", proj?.code ?? "", proj?.client ?? "", formatHours(p.ms, 2), formatHours(p.billableMs, 2), p.sessions.length, typeSplit(p.sessions), p.descriptions.map(toSummary).join("; ")].map(csvCell).join(","));
      }
    }
    download(`tempo-daily-${stamp}.csv`, rows.join("\n"), "text/csv");
  };

  const importJson = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as AppData;
      if (!Array.isArray(parsed.projects) || !Array.isArray(parsed.entries)) throw new Error("not a Tempo backup");
      if (!confirm(`Replace current data with ${parsed.projects.length} projects and ${parsed.entries.length} sessions from this file?`)) return;
      replaceData({ ...emptyData(), ...parsed, version: 1 });
      setMessage("Backup imported.");
    } catch (err) {
      setMessage(`Could not import: ${(err as Error).message}`);
    }
  };

  const Icon = adapter?.kind === "redis" ? Cloud : adapter?.kind === "folder" ? FolderOpen : adapter?.kind === "file" ? HardDrive : Monitor;

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      <p className="mt-1 text-sm text-muted">Where your data lives, backups, and exports.</p>

      <section className="card mt-6 p-5">
        <h2 className="font-semibold">Storage</h2>
        <div className="mt-3 flex items-start gap-3 rounded-xl bg-surface-2 p-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent"><Icon size={18} /></span>
          <div className="text-sm">
            <div className="font-medium">{adapter?.label}</div>
            <p className="mt-0.5 text-muted">
              {adapter?.kind === "browser" &&
                "Your data is saved inside this browser only. Export a backup regularly, or connect a cloud database to sync across devices (see README)."}
              {adapter?.kind === "file" &&
                (user
                  ? "Your data is saved as a JSON file in the app's data folder on this computer, separate from every other user's. Back up that folder like any other file."
                  : "Your data is saved as a JSON file in the app's data folder on this computer. Back up that folder like any other file.")}
              {adapter?.kind === "redis" && "Your data is saved in your cloud database under your account, so every device you sign in on sees the same timers."}
              {adapter?.kind === "folder" &&
                "Your data is saved as tempo-data.json in this folder and is never sent to the server. If the folder is inside OneDrive, Google Drive or Dropbox, your other computers see the same data: pick the same synced folder on each one."}
            </p>
          </div>
        </div>
        <p className="mt-3 text-xs text-muted">
          {data.projects.length} projects · {data.entries.length} sessions
        </p>
        {adapter?.kind === "file" && (
          <p className="mt-1 text-xs text-muted">
            Automatic backups: {adapter.backups?.length
              ? `${adapter.backups.length} daily ${adapter.backups.length === 1 ? "copy" : "copies"} in data/backups, newest ${adapter.backups[0]}`
              : "the first daily copy is made the next time you save"}. The last 14 days are kept.
          </p>
        )}
        {adapter?.kind === "redis" && <CloudBackups days={adapter.backups ?? []} />}
        {adapter?.kind === "folder" && (
          <p className="mt-1 text-xs text-muted">
            Automatic backups: {adapter.backups?.length
              ? `${adapter.backups.length} daily ${adapter.backups.length === 1 ? "copy" : "copies"} in ${adapter.folderName}/backups, newest ${adapter.backups[0]}`
              : "the first daily copy is made the next time you save"}. The last 14 days are kept.
          </p>
        )}
        <StorageSwitch kind={adapter?.kind} signedIn={!!user} data={data} />
      </section>

      <section className="card mt-4 p-5">
        <h2 className="font-semibold">Timer reminder</h2>
        <p className="mt-1 text-sm text-muted">Warn me when a timer has been running longer than this, in case I forgot to stop it.</p>
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input
            type="number"
            min={0}
            max={24}
            step={0.5}
            className="input w-24"
            value={data.settings?.longTimerHours ?? 10}
            onChange={(e) => updateSettings({ longTimerHours: Math.max(0, Math.min(24, Number(e.target.value) || 0)) })}
          />
          hours <span className="text-muted">(0 turns the reminder off)</span>
        </label>
      </section>

      <WorkWeekSection />

      <AppearanceSection />

      <WorkTypesSection />

      {user && <AccountSection username={user.username} onSignOut={signOut} />}
      {user?.role === "admin" && <UsersSection me={user.username} />}

      <section className="card mt-4 p-5">
        <h2 className="font-semibold">Backup, export &amp; import</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn-outline" onClick={exportJson}><Download size={16} /> Download backup (JSON)</button>
          <button className="btn-outline" onClick={() => fileRef.current?.click()}><Upload size={16} /> Restore from backup</button>
          <button className="btn-outline" onClick={exportCsv}><FileSpreadsheet size={16} /> Export daily totals (CSV)</button>
          <Link className="btn-outline" href="/import"><FileInput size={16} /> Import from Toggl, Jibble, Clockify…</Link>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
        </div>
        {message && <p className="mt-3 text-sm text-muted">{message}</p>}
      </section>

      <section className="card mt-4 p-5">
        <h2 className="font-semibold">Try it out</h2>
        <p className="mt-1 text-sm text-muted">Fill the app with two weeks of sample data to see the dashboard. This replaces your current data.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn-outline" onClick={() => confirm("Replace current data with sample data?") && replaceData(demoData())}><Sparkles size={16} /> Load sample data</button>
          <button className="btn-outline text-danger" onClick={() => confirm("Delete ALL projects and time entries? Download a backup first if unsure.") && replaceData(emptyData())}><Trash2 size={16} /> Erase all data</button>
        </div>
      </section>
    </div>
  );
}

function AccountSection({ username, onSignOut }: { username: string; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = await changePassword(current, next);
    setMsg(err ? { ok: false, text: err } : { ok: true, text: "Password changed. Other devices have been signed out." });
    if (!err) {
      setCurrent("");
      setNext("");
      setOpen(false);
    }
  };

  return (
    <section className="card mt-4 p-5">
      <h2 className="font-semibold">Account</h2>
      <p className="mt-1 text-sm text-muted">Signed in as <span className="font-medium text-text">{username}</span></p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn-outline" onClick={() => setOpen((o) => !o)}><KeyRound size={16} /> Change password</button>
        <button className="btn-outline" onClick={onSignOut}><LogOut size={16} /> Sign out</button>
      </div>
      {open && (
        <form className="mt-4 grid max-w-sm gap-2" onSubmit={submit}>
          <input className="input" type="password" placeholder="Current password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
          <input className="input" type="password" placeholder="New password (8+ characters)" autoComplete="new-password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} />
          <button className="btn-primary justify-self-start" type="submit">Save new password</button>
        </form>
      )}
      {msg && <p className={`mt-3 text-sm ${msg.ok ? "text-muted" : "text-danger"}`}>{msg.text}</p>}
    </section>
  );
}

/** Admin only: everyone who can sign in to this Tempo. Each person's time data is separate. */
function UsersSection({ me }: { me: string }) {
  const [users, setUsers] = useState<SessionUser[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [role, setRole] = useState<"member" | "admin">("member");
  const [resetting, setResetting] = useState<string | null>(null);
  const [newPw, setNewPw] = useState("");

  const refresh = useCallback(async () => {
    const r = await listUsers();
    if (typeof r === "string") setMsg({ ok: false, text: r });
    else setUsers(r);
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const run = async (p: Promise<string | null>, ok: string) => {
    const err = await p;
    setMsg(err ? { ok: false, text: err } : { ok: true, text: ok });
    if (!err) await refresh();
    return !err;
  };

  return (
    <section className="card mt-4 p-5">
      <h2 className="flex items-center gap-2 font-semibold"><Users size={18} /> Users</h2>
      <p className="mt-1 text-sm text-muted">
        Everyone listed here can sign in on this app with their own username and password. Each person sees only their own projects and time.
      </p>

      <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
        {users.map((u) => (
          <li key={u.id} className="px-3 py-2.5 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{u.username}</span>
              {u.username === me && <span className="text-xs text-muted">(you)</span>}
              <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${u.role === "admin" ? "bg-accent-soft text-accent" : "bg-surface-2 text-muted"}`}>{u.role}</span>
              <span className="flex-1" />
              <button className="btn-ghost px-2 py-1 text-xs" onClick={() => { setResetting(resetting === u.username ? null : u.username); setNewPw(""); }}>Reset password</button>
              {u.username !== me && (
                <>
                  <button className="btn-ghost px-2 py-1 text-xs" onClick={() => run(setUserRole(u.username, u.role === "admin" ? "member" : "admin"), `${u.username} is now ${u.role === "admin" ? "a member" : "an admin"}.`)}>
                    {u.role === "admin" ? "Make member" : "Make admin"}
                  </button>
                  <button
                    className="btn-ghost px-2 py-1 text-xs hover:text-danger"
                    onClick={() => confirm(`Remove ${u.username}? Their projects and tracked time are deleted too.`) && run(removeUser(u.username), `${u.username} was removed.`)}
                  >
                    Remove
                  </button>
                </>
              )}
            </div>
            {resetting === u.username && (
              <form
                className="mt-2 flex flex-wrap gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await run(resetUserPassword(u.username, newPw), `New password set for ${u.username}. Tell them what it is; they can change it in Settings.`)) setResetting(null);
                }}
              >
                <input className="input min-w-0 flex-1" type="text" placeholder="New password (8+ characters)" minLength={8} required value={newPw} onChange={(e) => setNewPw(e.target.value)} autoFocus />
                <button className="btn-primary" type="submit">Set password</button>
              </form>
            )}
          </li>
        ))}
      </ul>

      <form
        className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run(addUser(name, pw, role), `Added ${name.trim().toLowerCase()}. They can now sign in with that username and password.`)) {
            setName("");
            setPw("");
            setRole("member");
          }
        }}
      >
        <input className="input" placeholder="Username" autoCapitalize="none" spellCheck={false} required value={name} onChange={(e) => setName(e.target.value)} />
        <input className="input" type="text" placeholder="Password (8+ characters)" minLength={8} required value={pw} onChange={(e) => setPw(e.target.value)} />
        <select className="input" value={role} onChange={(e) => setRole(e.target.value as "member" | "admin")}>
          <option value="member">Member</option>
          <option value="admin">Admin</option>
        </select>
        <button className="btn-primary whitespace-nowrap" type="submit"><UserPlus size={16} /> Add user</button>
      </form>
      {msg && <p className={`mt-3 text-sm ${msg.ok ? "text-muted" : "text-danger"}`}>{msg.text}</p>}
    </section>
  );
}

/** Daily copies kept in the cloud database. Download one, then use "Restore from backup" to go back to it. */
function CloudBackups({ days }: { days: string[] }) {
  const [day, setDay] = useState(days[0] ?? "");
  if (days.length === 0)
    return <p className="mt-1 text-xs text-muted">Automatic backups: the first daily copy is made the next time you save. The last 14 days are kept.</p>;
  return (
    <div className="mt-2 text-xs text-muted">
      <p>
        Automatic backups: {days.length} daily {days.length === 1 ? "copy" : "copies"} in the cloud database, newest {days[0]}. The last 14 days are kept.
        To go back to one, download it, then use <span className="font-medium text-text">Restore from backup</span> below.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select className="input py-1.5 text-sm" value={day} onChange={(e) => setDay(e.target.value)} aria-label="Backup day">
          {days.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <a className="btn-outline" href={`/api/data/backup?day=${day}`} download><Download size={16} /> Download this day</a>
      </div>
    </div>
  );
}

/** Move between "online account" and "a folder on this computer". */
function StorageSwitch({ kind, signedIn, data }: { kind?: string; signedIn: boolean; data: AppData }) {
  const [msg, setMsg] = useState<string | null>(null);
  const pick = async (copy: boolean) => {
    setMsg(null);
    const err = await chooseFolder(copy ? data : undefined);
    if (err) setMsg(err);
    else window.location.reload();
  };
  if (kind === "folder")
    return (
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn-outline" onClick={() => pick(true)}><FolderOpen size={16} /> Change folder</button>
        <button
          className="btn-outline"
          onClick={() => {
            if (!confirm("Switch this browser back to an online account? Your folder stays as it is, and you can come back to it any time.")) return;
            leaveFolderMode();
            window.location.reload();
          }}
        >
          <Cloud size={16} /> Use an online account instead
        </button>
        {msg && <p className="w-full text-sm text-danger">{msg}</p>}
      </div>
    );
  if (!folderSupported()) return null;
  return (
    <div className="mt-3">
      <button
        className="btn-outline"
        onClick={() =>
          pick(
            confirm(
              signedIn
                ? "Copy your current time into the folder you pick? (Your online account keeps its copy too.) Cancel to start the folder empty, or to use one that already has Tempo data."
                : "Copy your current time into the folder you pick? Cancel to start the folder empty, or to use one that already has Tempo data.",
            ),
          )
        }
      >
        <FolderOpen size={16} /> Keep my data in a folder on this computer instead
      </button>
      {msg && <p className="mt-2 text-sm text-danger">{msg}</p>}
    </div>
  );
}

const BILLABLE_LABEL: Record<WorkType["billable"], string> = { project: "Same as project", yes: "Always billable", no: "Never billable" };

/** Edit the list of work types offered in the entry box. Changes apply to every session using that type. */
function WorkTypesSection() {
  const { data, setWorkTypes } = useStore();
  const types = workTypesOf(data);
  const used = new Map<string, number>();
  for (const e of data.entries) used.set(entryTypeId(e), (used.get(entryTypeId(e)) ?? 0) + 1);

  const change = (id: string, patch: Partial<WorkType>) => setWorkTypes(types.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const remove = (t: WorkType) => {
    const n = used.get(t.id) ?? 0;
    if (types.length <= 1) return alert("Keep at least one type.");
    if (!confirm(n ? `${n} ${n === 1 ? "session uses" : "sessions use"} "${t.name}". They keep their hours but will show as "Removed type". Remove it?` : `Remove "${t.name}"?`)) return;
    setWorkTypes(types.filter((x) => x.id !== t.id));
  };
  const add = () =>
    setWorkTypes([...types, { id: `type-${uid()}`, name: "New type", color: PROJECT_COLORS[types.length % PROJECT_COLORS.length], billable: "project" }]);
  const move = (i: number, dir: -1 | 1) => {
    const next = [...types];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    setWorkTypes(next);
  };

  return (
    <section className="card mt-4 p-5">
      <h2 className="font-semibold">Types of work</h2>
      <p className="mt-1 text-sm text-muted">
        The choices in the entry box, like Fieldwork or Meeting. Renaming a type renames it on every session. The hint shows under the
        buttons to remind you what belongs there. The first type is picked for new entries.
      </p>
      <ul className="mt-3 space-y-2">
        {types.map((t, i) => (
          <li key={t.id} className="grid grid-cols-[auto_1fr_auto] items-start gap-2 rounded-xl border border-border p-2 sm:grid-cols-[auto_1fr_1.4fr_auto_auto]">
            <input type="color" aria-label={`Colour for ${t.name}`} className="mt-1 h-7 w-7 cursor-pointer rounded border-0 bg-transparent p-0" value={t.color} onChange={(e) => change(t.id, { color: e.target.value })} />
            <input className="input w-full" aria-label="Name" value={t.name} onChange={(e) => change(t.id, { name: e.target.value })} />
            <input className="input col-span-3 w-full sm:col-span-1" aria-label="Hint" placeholder="Hint, e.g. Site inspection, surveying" value={t.hint ?? ""} onChange={(e) => change(t.id, { hint: e.target.value || undefined })} />
            <select className="input col-span-2 w-full sm:col-span-1 sm:w-auto" aria-label="Billable" value={t.billable} onChange={(e) => change(t.id, { billable: e.target.value as WorkType["billable"] })}>
              {Object.entries(BILLABLE_LABEL).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
            <div className="col-start-3 row-start-1 flex items-center sm:col-start-auto sm:row-start-auto">
              <button className="btn-ghost px-1.5 py-1 text-xs" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">↑</button>
              <button className="btn-ghost px-1.5 py-1 text-xs" disabled={i === types.length - 1} onClick={() => move(i, 1)} aria-label="Move down">↓</button>
              <button className="btn-ghost p-1.5 hover:text-danger" onClick={() => remove(t)} aria-label={`Remove ${t.name}`} title="Remove"><Trash2 size={15} /></button>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn-outline" onClick={add}><Plus size={16} /> Add a type</button>
        {data.workTypes && (
          <button className="btn-ghost" onClick={() => confirm("Go back to the suggested list? Your own types and changes are removed; sessions keep their hours.") && setWorkTypes(DEFAULT_WORK_TYPES)}>
            <RotateCcw size={15} /> Reset to suggested list
          </button>
        )}
      </div>
    </section>
  );
}

/** Light, dark, or follow the computer. Saved in this browser only. */
function AppearanceSection() {
  const [theme, setLocal] = useState<Theme>("system");
  const [accent, setAccentLocal] = useState("");
  useEffect(() => {
    const sync = () => {
      setLocal(getTheme());
      setAccentLocal(getAccent());
    };
    sync();
    window.addEventListener("tempo:theme", sync);
    return () => window.removeEventListener("tempo:theme", sync);
  }, []);
  const options: [Theme, string][] = [["system", "Match my computer"], ["light", "Light"], ["dark", "Dark"]];
  return (
    <section className="card mt-4 p-5">
      <h2 className="font-semibold">Appearance</h2>
      <p className="mt-1 text-sm text-muted">The sun/moon button at the top right switches quickly. This choice is remembered on this browser.</p>
      <div className="mt-3 flex w-max rounded-xl border border-border p-1">
        {options.map(([value, label]) => (
          <button
            key={value}
            onClick={() => setTheme(value)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${theme === value ? "bg-accent text-white dark:text-[#140f1f]" : "text-muted hover:text-text"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-5 text-sm font-medium">Accent color</div>
      <p className="text-xs text-muted">Buttons, highlights and the sidebar. Project colors don&apos;t change.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {ACCENTS.map((a) => {
          const on = accent === a.color;
          return (
            <button key={a.color} onClick={() => setAccent(a.color)} title={a.name} aria-label={`${a.name} accent`} aria-pressed={on}
              className={`grid h-9 w-9 place-items-center rounded-full ring-offset-2 ring-offset-surface transition ${on ? "ring-2 ring-text" : "hover:scale-110"}`}
              style={{ background: a.color }}>
              {on && <Check size={16} className="text-white" strokeWidth={3} />}
            </button>
          );
        })}
        <label className={`flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm transition ${accent && !ACCENTS.some((a) => a.color === accent) ? "border-text" : "border-border text-muted hover:text-text"}`}>
          <input type="color" className="h-5 w-5 cursor-pointer rounded-full border-0 bg-transparent p-0" value={accent || "#7c3aed"}
            onChange={(e) => setAccent(e.target.value)} aria-label="Custom accent color" />
          Custom
        </label>
      </div>
    </section>
  );
}

const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const weekdayName = (d: number) => new Date(2026, 9, 11 + d).toLocaleDateString([], { weekday: "short" }); // 11 Oct 2026 is a Sunday

/** Which days you work, normal hours per day, and days off (federal + your own). */
function WorkWeekSection() {
  const { data, updateSettings } = useStore();
  const s = data.settings ?? {};
  const workDays = s.workDays ?? DEFAULT_WORK_DAYS;
  const holidays = [...(s.holidays ?? [])].sort((a, b) => (a.date < b.date ? -1 : 1));
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const year = new Date().getFullYear();
  const pretty = (d: string) => new Date(`${d}T00:00`).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", year: "numeric" });

  const skip = s.skipFederal ?? DEFAULT_SKIP_FEDERAL;
  const toggleFederal = (holiday: string) =>
    updateSettings({ skipFederal: skip.includes(holiday) ? skip.filter((x) => x !== holiday) : [...skip, holiday] });
  const toggleDay = (d: number) =>
    updateSettings({ workDays: workDays.includes(d) ? workDays.filter((x) => x !== d) : [...workDays, d].sort() });
  const add = () => {
    if (!date) return;
    updateSettings({ holidays: [...(s.holidays ?? []).filter((h) => h.date !== date), { date, name: name.trim() || "Day off" }] });
    setDate("");
    setName("");
  };

  return (
    <section className="card mt-4 p-5">
      <h2 className="font-semibold">Work week &amp; holidays</h2>
      <p className="mt-1 text-sm text-muted">
        Days off are shaded in the calendar and left out of your expected hours. You can still log time on them if you work.
      </p>

      <div className="mt-4 text-sm font-medium">Work days</div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {WEEKDAY_ORDER.map((d) => {
          const on = workDays.includes(d);
          return (
            <button key={d} onClick={() => toggleDay(d)} aria-pressed={on}
              className={`w-14 rounded-lg border py-1.5 text-sm font-medium transition ${on ? "border-transparent bg-accent text-white dark:text-[#140f1f]" : "border-border text-muted hover:text-text"}`}>
              {weekdayName(d)}
            </button>
          );
        })}
      </div>

      <label className="mt-4 flex items-center gap-2 text-sm">
        Normal hours per work day
        <input type="number" min={1} max={24} step={0.5} className="input w-20 py-1.5"
          value={s.hoursPerDay ?? DEFAULT_HOURS_PER_DAY}
          onChange={(e) => updateSettings({ hoursPerDay: Math.max(0.5, Math.min(24, Number(e.target.value) || DEFAULT_HOURS_PER_DAY)) })} />
        <span className="text-muted">({(s.hoursPerDay ?? DEFAULT_HOURS_PER_DAY) * workDays.length}h a week)</span>
      </label>

      <label className="mt-4 flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5" checked={!!s.federalHolidays} onChange={(e) => updateSettings({ federalHolidays: e.target.checked })} />
        <span>
          <span className="font-medium">US federal holidays are days off</span>
          <span className="block text-muted">On the day they are observed (e.g. 4 July on a Saturday is taken Friday), worked out every year automatically. Private employers don&apos;t have to give all of them, so untick the ones you work.</span>
        </span>
      </label>
      {s.federalHolidays && (
        <ul className="ml-6 mt-2 gap-x-6 text-sm sm:columns-2">
          {federalHolidays(year).map((h) => {
            const off = !skip.includes(h.name);
            return (
              <li key={h.name} className="mb-1 break-inside-avoid">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={off} onChange={() => toggleFederal(h.name)} aria-label={`${h.name} is a day off`} />
                  <span className={off ? "" : "text-muted line-through"}>{h.name}</span>
                  <span className="tabular text-xs text-muted">{pretty(h.date)}</span>
                </label>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-5 text-sm font-medium">Other days off</div>
      <p className="text-xs text-muted">Company holidays, vacation, sick days. For several days in a row, add each day.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input type="date" className="input py-1.5" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Day off date" />
        <input className="input w-56 py-1.5" placeholder="Name, e.g. Day after Thanksgiving" value={name} onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()} aria-label="Day off name" />
        <button className="btn-outline py-1.5" onClick={add} disabled={!date}><Plus size={16} /> Add day off</button>
      </div>
      {holidays.length > 0 && (
        <ul className="mt-3 divide-y divide-border rounded-xl border border-border text-sm">
          {holidays.map((h) => (
            <li key={h.date} className="flex items-center gap-3 px-3 py-1.5">
              <span className="tabular w-36 shrink-0">{pretty(h.date)}</span>
              <span className="min-w-0 flex-1 truncate">{h.name}</span>
              <button className="btn-ghost p-1.5 hover:text-danger" aria-label={`Remove ${h.name}`}
                onClick={() => updateSettings({ holidays: (s.holidays ?? []).filter((x) => x.date !== h.date) })}>
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
