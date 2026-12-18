"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronDown, Copy, MoreHorizontal, Pencil, Pin, PinOff, Plus, Search, Trash2, Users, X, ArrowLeftRight } from "lucide-react";
import { NoteEditor } from "@/components/NoteEditor";
import { ProjectPicker } from "@/components/ProjectPicker";
import { RichText } from "@/components/RichText";
import { useNow, useStore } from "@/components/StoreProvider";
import { editedLabel, fromLocalInput, toLocalInput, visibleNotes, type NoteRange } from "@/lib/notes";
import { toggleCheck } from "@/lib/richtext";
import type { Note } from "@/lib/types";

/**
 * Discussion: meeting notes and scratch notes as cards, in two columns like the Tasks page.
 * Notes aren't linked to your hours; each one just records when it happened.
 * Click a card to open it out and read everything; Edit opens it in a side panel to write.
 */

type Kind = Note["kind"];
const KINDS: { key: Kind; title: string; color: string; line: string }[] = [
  { key: "meeting", title: "Meeting notes", color: "#3b82f6", line: "border-blue-500 text-blue-600 dark:text-blue-400" },
  { key: "scratch", title: "Scratch notes", color: "#a855f7", line: "border-purple-500 text-purple-600 dark:text-purple-400" },
];
const kindInfo = (k: Kind) => KINDS.find((x) => x.key === k)!;
const CARD_COLORS = ["#3b82f6", "#a855f7", "#22c55e", "#eab308", "#ef4444", "#f97316", "#64748b"];
const DRAG_TYPE = "application/x-tempo-note";

const RANGES: { key: NoteRange; label: string }[] = [
  { key: "all", label: "All" },
  { key: "week", label: "This week" },
  { key: "month", label: "This month" },
  { key: "pinned", label: "Pinned" },
];

const whenLabel = (iso: string, now: Date) => {
  const d = new Date(iso);
  const date = d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
  return `${date} · ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
};

export default function DiscussionPage() {
  const { data, addNote, updateNote, deleteNote } = useStore();
  const now = useNow(60_000);
  const [range, setRange] = useState<NoteRange>("all");
  const [projectId, setProjectId] = useState<string | null | undefined>(undefined);
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const notes = useMemo(() => visibleNotes(data.notes ?? [], { range, projectId, query }, now), [data.notes, range, projectId, query, now]);
  const editing = (data.notes ?? []).find((n) => n.id === openId) ?? null;
  const projects = data.projects.filter((p) => !p.archived);

  const create = (kind: Kind) => {
    const n = addNote({ kind, title: "", at: new Date().toISOString(), body: "", projectId: projectId ?? null });
    setOpenId(n.id);
  };

  // Closing an untouched new note throws it away instead of leaving an empty card.
  const close = () => {
    if (editing && !editing.title.trim() && !editing.body.trim() && !editing.people?.length && !editing.props?.length) deleteNote(editing.id);
    setOpenId(null);
  };

  const all = data.notes ?? [];
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Discussion</h1>
        <span className="flex-1" />
        <label className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="input w-48 pl-9 sm:w-56" placeholder="Search notes" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <button className="btn-primary" onClick={() => create("meeting")}><Plus size={16} /> New note</button>
      </div>
      <p className="mb-4 text-sm text-muted">Meeting notes and scratch notes. Not linked to your hours.</p>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {RANGES.map((r) => (
          <button key={r.key} onClick={() => setRange(r.key)}
            className={`rounded-full border px-3 py-1 text-[13px] transition ${range === r.key ? "border-accent bg-accent-soft font-semibold text-accent" : "border-border text-muted hover:text-text"}`}>
            {r.label}
          </button>
        ))}
        <span className="flex-1" />
        <select className="input py-1.5" value={projectId === undefined ? "*" : projectId ?? ""} aria-label="Project"
          onChange={(e) => setProjectId(e.target.value === "*" ? undefined : e.target.value || null)}>
          <option value="*">All projects</option>
          <option value="">No project</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {KINDS.map((k) => {
          const list = notes.filter((n) => n.kind === k.key);
          return (
            <Column key={k.key} title={k.title} line={k.line} count={list.length} onAdd={() => create(k.key)}
              onDrop={(id) => updateNote(id, { kind: k.key })}>
              {list.map((n) => <NoteCard key={n.id} note={n} now={now} onEdit={() => setOpenId(n.id)} />)}
              {!list.length && (
                <button className="rounded-xl border border-dashed border-border px-3 py-6 text-sm text-muted hover:text-text" onClick={() => create(k.key)}>
                  {all.some((n) => n.kind === k.key) ? "No notes match these filters" : `+ Add your first ${k.key === "meeting" ? "meeting note" : "scratch note"}`}
                </button>
              )}
            </Column>
          );
        })}
      </div>

      {editing && <NotePanel note={editing} onClose={close} />}
    </div>
  );
}

function Column({ title, line, count, onAdd, onDrop, children }: { title: string; line: string; count: number; onAdd: () => void; onDrop: (id: string) => void; children: React.ReactNode }) {
  const [over, setOver] = useState(0);
  return (
    <section
      className={`min-w-0 rounded-2xl transition ${over ? "bg-accent-soft/40 outline-2 outline-offset-4 outline-dashed outline-accent/50" : ""}`}
      onDragEnter={(e) => e.dataTransfer.types.includes(DRAG_TYPE) && setOver((n) => n + 1)}
      onDragLeave={(e) => e.dataTransfer.types.includes(DRAG_TYPE) && setOver((n) => Math.max(0, n - 1))}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
      }}
      onDrop={(e) => {
        const id = e.dataTransfer.getData(DRAG_TYPE);
        setOver(0);
        if (id) {
          e.preventDefault();
          onDrop(id);
        }
      }}
    >
      <h2 className={`mb-3 flex items-center gap-2 border-b-2 pb-2 text-xs font-semibold uppercase tracking-wider ${line}`}>
        {title} <span className="font-medium text-muted">{count}</span>
        <button className="ml-auto rounded-md p-0.5 text-muted hover:bg-surface-2 hover:text-text" onClick={onAdd} aria-label={`Add to ${title}`} title="Add a note here">
          <Plus size={16} />
        </button>
      </h2>
      <div className="flex min-h-24 flex-col gap-2.5">{children}</div>
    </section>
  );
}

function NoteCard({ note, now, onEdit }: { note: Note; now: Date; onEdit: () => void }) {
  const { projectById, updateNote } = useStore();
  const [expanded, setExpanded] = useState(false);
  const project = projectById(note.projectId ?? null);
  const color = note.color ?? kindInfo(note.kind).color;
  const toggle = (i: number) => updateNote(note.id, { body: toggleCheck(note.body, i) });

  return (
    <article
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(DRAG_TYPE, note.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      className="card relative cursor-pointer border-l-[3px] px-3.5 py-3 transition hover:shadow-md"
      style={{ borderLeftColor: color, ...(note.pinned && { boxShadow: `0 0 0 1px color-mix(in srgb, ${color} 45%, transparent)` }) }}
      onClick={(e) => {
        // Clicks on buttons, checkboxes and links inside the card don't fold it.
        if ((e.target as HTMLElement).closest("button, input, a, [role=menu]")) return;
        setExpanded((x) => !x);
      }}
    >
      <div className="flex items-start gap-2">
        <h3 className="min-w-0 flex-1 break-words text-[15px] font-semibold">{note.title.trim() || <span className="text-muted">Untitled</span>}</h3>
        <div className="flex shrink-0 items-center gap-0.5 text-muted">
          {note.pinned && <Pin size={14} className="mr-1 text-accent" aria-label="Pinned" />}
          <button className="rounded-md p-1 hover:bg-surface-2 hover:text-text" onClick={onEdit} aria-label="Edit note" title="Edit"><Pencil size={14} /></button>
          <NoteMenu note={note} />
        </div>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1 font-medium text-text"><CalendarDays size={13} className="text-muted" />{whenLabel(note.at, now)}</span>
        {project && <span className="inline-flex items-center gap-1 font-medium" style={{ color: project.color }}><span className="h-1.5 w-1.5 rounded-full" style={{ background: project.color }} />{project.name}</span>}
        {!!note.people?.length && <span className="inline-flex items-center gap-1 rounded-md border border-border px-1.5 py-px"><Users size={12} />{note.people.join(", ")}</span>}
      </div>

      {note.body.trim() && (
        <div className={`relative mt-2 text-sm text-text/85 ${expanded ? "" : "max-h-[5.5rem] overflow-hidden"}`}>
          <RichText text={note.body} onToggle={toggle} />
          {!expanded && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-surface to-transparent" />}
        </div>
      )}

      {expanded && !!note.props?.length && (
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-border pt-2 text-xs">
          {note.props.map((p, i) => <Fragment2 key={i} name={p.name} value={p.value} />)}
        </dl>
      )}

      <div className="mt-2 flex items-center gap-2 text-[11px] text-muted">
        <span>{editedLabel(note.updatedAt ?? note.createdAt, now)}</span>
        <span className="flex-1" />
        {expanded && <button className="btn-outline px-2.5 py-1 text-xs" onClick={onEdit}><Pencil size={12} /> Edit</button>}
        <ChevronDown size={14} className={`transition ${expanded ? "rotate-180" : ""}`} aria-hidden />
      </div>
    </article>
  );
}

const Fragment2 = ({ name, value }: { name: string; value: string }) => (
  <>
    <dt className="text-muted">{name}</dt>
    <dd className="break-words">{value}</dd>
  </>
);

/** The ⋯ menu: pin, duplicate, move to the other column, color, delete. */
function NoteMenu({ note, align = "right" }: { note: Note; align?: "right" | "left" }) {
  const { addNote, updateNote, deleteNote } = useStore();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", off);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", off);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const other = note.kind === "meeting" ? "scratch" : "meeting";
  const run = (fn: () => void) => () => {
    fn();
    setOpen(false);
  };
  const item = "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-surface-2";

  return (
    <div className="relative" ref={ref}>
      <button className="rounded-md p-1 hover:bg-surface-2 hover:text-text" onClick={() => setOpen((o) => !o)} aria-label="More options" aria-expanded={open} title="More">
        <MoreHorizontal size={15} />
      </button>
      {open && (
        <div role="menu" className={`absolute top-8 z-20 w-52 rounded-xl border border-border bg-surface p-1.5 text-text shadow-xl ${align === "right" ? "right-0" : "left-0"}`}>
          <button role="menuitem" className={item} onClick={run(() => updateNote(note.id, { pinned: !note.pinned }))}>
            {note.pinned ? <PinOff size={15} /> : <Pin size={15} />} {note.pinned ? "Unpin" : "Pin to top"}
          </button>
          <button role="menuitem" className={item}
            onClick={run(() => {
              const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = note;
              void _id; void _c; void _u;
              addNote({ ...rest, title: `${note.title || "Untitled"} (copy)`, pinned: false });
            })}>
            <Copy size={15} /> Duplicate
          </button>
          <button role="menuitem" className={item} onClick={run(() => updateNote(note.id, { kind: other }))}>
            <ArrowLeftRight size={15} /> Move to {kindInfo(other).title}
          </button>
          <div className="px-2.5 pb-1 pt-1.5 text-xs text-muted">Color</div>
          <div className="flex flex-wrap gap-1.5 px-2.5 pb-2">
            {CARD_COLORS.map((c) => (
              <button key={c} aria-label={`Color ${c}`} onClick={run(() => updateNote(note.id, { color: c }))}
                className={`h-5 w-5 rounded-full ring-offset-2 ring-offset-surface ${note.color === c ? "ring-2 ring-text" : ""}`} style={{ background: c }} />
            ))}
            <button aria-label="Default color" title="Default" onClick={run(() => updateNote(note.id, { color: undefined }))}
              className={`grid h-5 w-5 place-items-center rounded-full border border-border text-[10px] text-muted ${!note.color ? "ring-2 ring-text ring-offset-2 ring-offset-surface" : ""}`}>×</button>
          </div>
          <div className="my-1 border-t border-border" />
          <button role="menuitem" className={`${item} text-[var(--danger)]`}
            onClick={run(() => confirm(`Delete "${note.title || "Untitled"}"? This can't be undone.`) && deleteNote(note.id))}>
            <Trash2 size={15} /> Delete note
          </button>
        </div>
      )}
    </div>
  );
}

/** The side panel where you write a note, laid out like a Notion page: title, properties, then the note. */
function NotePanel({ note, onClose }: { note: Note; onClose: () => void }) {
  const { updateNote } = useStore();
  const set = (patch: Partial<Note>) => updateNote(note.id, patch);
  const [person, setPerson] = useState("");
  const titleRef = useRef<HTMLTextAreaElement>(null);

  // Esc closes the panel. Read onClose through a ref so it sees the note as it is now (it throws
  // away a note only if it's still empty when you close it).
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!note.title) titleRef.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && closeRef.current();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addPerson = () => {
    const names = person.split(",").map((s) => s.trim()).filter(Boolean);
    if (names.length) set({ people: [...(note.people ?? []), ...names] });
    setPerson("");
  };
  const props = note.props ?? [];
  const setProp = (i: number, patch: Partial<{ name: string; value: string }>) => set({ props: props.map((p, j) => (j === i ? { ...p, ...patch } : p)) });

  const row = "grid grid-cols-[110px_1fr] items-center gap-3 text-sm";
  const kind = kindInfo(note.kind);

  return (
    <div className="fixed inset-0 z-40 flex justify-end print:hidden" role="dialog" aria-modal="true" aria-label="Note">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative flex h-full w-full max-w-[600px] flex-col overflow-y-auto border-l border-border bg-surface px-5 py-5 shadow-2xl sm:px-8">
        <div className="mb-4 flex items-center gap-2 text-xs text-muted">
          <span>Discussion / {kind.title}</span>
          <span className="flex-1" />
          <span>Saved automatically</span>
          <NoteMenu note={note} />
          <button className="rounded-md p-1 hover:bg-surface-2 hover:text-text" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>

        <textarea
          ref={titleRef}
          rows={1}
          className="mb-4 w-full resize-none bg-transparent text-2xl font-bold leading-tight outline-none placeholder:text-muted/60 [field-sizing:content] sm:text-3xl"
          placeholder="Untitled"
          value={note.title}
          onChange={(e) => set({ title: e.target.value.replace(/\n/g, " ") })}
        />

        <div className="mb-5 space-y-2.5 border-b border-border pb-5">
          <div className={row}>
            <span className="text-muted">Type</span>
            <div className="flex gap-1.5">
              {KINDS.map((k) => (
                <button key={k.key} onClick={() => set({ kind: k.key })}
                  className={`rounded-md px-2 py-0.5 text-xs font-semibold transition ${note.kind === k.key ? "text-white" : "bg-surface-2 text-muted hover:text-text"}`}
                  style={note.kind === k.key ? { background: k.color } : undefined}>
                  {k.title}
                </button>
              ))}
            </div>
          </div>
          <div className={row}>
            <span className="text-muted">Date &amp; time</span>
            <input type="datetime-local" className="input w-fit py-1" value={toLocalInput(note.at)}
              onChange={(e) => e.target.value && set({ at: fromLocalInput(e.target.value) })} />
          </div>
          <div className={row}>
            <span className="text-muted">Project</span>
            <div className="w-fit"><ProjectPicker value={note.projectId ?? null} onChange={(id) => set({ projectId: id })} align="left" /></div>
          </div>
          <div className={row}>
            <span className="text-muted">People</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(note.people ?? []).map((p, i) => (
                <span key={i} className="inline-flex items-center gap-1 rounded-full bg-surface-2 py-0.5 pl-2.5 pr-1 text-xs">
                  {p}
                  <button aria-label={`Remove ${p}`} className="rounded-full p-0.5 text-muted hover:text-text"
                    onClick={() => set({ people: note.people!.filter((_, j) => j !== i) })}><X size={11} /></button>
                </span>
              ))}
              <input className="min-w-24 flex-1 bg-transparent py-0.5 text-xs outline-none placeholder:text-muted" placeholder="+ add (Enter)"
                value={person} onChange={(e) => setPerson(e.target.value)} onBlur={addPerson}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addPerson();
                  }
                }} />
            </div>
          </div>
          {props.map((p, i) => (
            <div key={i} className={row}>
              <input className="min-w-0 bg-transparent text-muted outline-none placeholder:text-muted/60" placeholder="Name" value={p.name}
                onChange={(e) => setProp(i, { name: e.target.value })} aria-label="Property name" />
              <div className="flex items-center gap-2">
                <input className="input flex-1 py-1" placeholder="Value" value={p.value} onChange={(e) => setProp(i, { value: e.target.value })} aria-label="Property value" />
                <button className="rounded-md p-1 text-muted hover:bg-surface-2 hover:text-text" aria-label="Remove property"
                  onClick={() => set({ props: props.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>
              </div>
            </div>
          ))}
          <button className="text-sm text-muted hover:text-text" onClick={() => set({ props: [...props, { name: "", value: "" }] })}>+ Add a property</button>
        </div>

        <NoteEditor value={note.body} onChange={(body) => set({ body })} />
      </div>
    </div>
  );
}
