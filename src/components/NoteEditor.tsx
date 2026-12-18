"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Bold, Heading, List, ListChecks, ListOrdered, Minus, Quote } from "lucide-react";
import { toggleCheck } from "@/lib/richtext";
import { RichText } from "./RichText";

/** The blocks you can add with the toolbar or by typing "/" at the start of a line (like Notion). */
const BLOCKS = [
  { key: "heading", label: "Heading", hint: "Big section title", icon: Heading, prefix: "# " },
  { key: "bullet", label: "Bulleted list", hint: "Simple list", icon: List, prefix: "- " },
  { key: "number", label: "Numbered list", hint: "1, 2, 3", icon: ListOrdered, prefix: "1. " },
  { key: "check", label: "To-do checkbox", hint: "Action items", icon: ListChecks, prefix: "[ ] " },
  { key: "quote", label: "Quote", hint: "Something someone said", icon: Quote, prefix: "> " },
  { key: "divider", label: "Divider", hint: "A line between sections", icon: Minus, prefix: "---\n" },
] as const;

const MARKER = /^(?:#{1,3}\s+|>\s?|\s*(?:[-*•]\s+)?\[(?: |x|X)\]\s?|\s*[-*•]\s+|\s*\d+[.)]\s+)/;
const LIST = /^(\s*)(?:(\d+)[.)]\s+|([-*•])\s+(?:\[(?: |x|X)\]\s?)?|\[(?: |x|X)\]\s?|>\s?)/;

/**
 * Writing area for a Discussion note. Text is stored with simple marks (# heading, - bullet,
 * 1. numbered, [ ] to-do, > quote, --- divider, **bold**), and shown formatted underneath.
 * Type "/" at the start of a line to pick a block from a menu.
 */
export function NoteEditor({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const pending = useRef<[number, number] | null>(null);
  // Slash menu: where the "/" is, and which item is highlighted.
  const [slash, setSlash] = useState<{ at: number; pick: number } | null>(null);

  useLayoutEffect(() => {
    const sel = pending.current;
    if (!sel || !ref.current) return;
    pending.current = null;
    ref.current.focus();
    ref.current.setSelectionRange(sel[0], sel[1]);
  }, [value]);

  const apply = (next: string, a: number, b = a) => {
    pending.current = [a, b];
    onChange(next);
  };

  const query = slash && ref.current ? value.slice(slash.at + 1, ref.current.selectionStart).toLowerCase() : "";
  const matches = slash ? BLOCKS.filter((b) => b.label.toLowerCase().includes(query) || b.key.startsWith(query)) : [];

  /** Turn the current line into a block (from the toolbar or the slash menu). */
  const insertBlock = (key: (typeof BLOCKS)[number]["key"], removeFrom?: number) => {
    const el = ref.current!;
    const block = BLOCKS.find((b) => b.key === key)!;
    let text = value;
    let pos = el.selectionStart;
    if (removeFrom !== undefined) {
      text = value.slice(0, removeFrom) + value.slice(pos); // drop the "/query" that was typed
      pos = removeFrom;
    }
    const lineStart = text.lastIndexOf("\n", pos - 1) + 1;
    let lineEnd = text.indexOf("\n", pos);
    if (lineEnd === -1) lineEnd = text.length;
    const bare = text.slice(lineStart, lineEnd).replace(MARKER, "");
    if (key === "divider") {
      // A divider goes on its own line, after the current line if that one has text.
      const before = text.slice(0, lineEnd);
      const glue = bare.trim() ? "\n" : "";
      const next = before + glue + "---\n" + text.slice(lineEnd).replace(/^\n/, "");
      const at = before.length + glue.length + 4;
      setSlash(null);
      return apply(next, at);
    }
    const line = block.prefix + bare;
    setSlash(null);
    apply(text.slice(0, lineStart) + line + text.slice(lineEnd), lineStart + line.length);
  };

  const bold = () => {
    const el = ref.current!;
    const { selectionStart: s, selectionEnd: e } = el;
    const picked = value.slice(s, e);
    if (value.slice(s - 2, s) === "**" && value.slice(e, e + 2) === "**")
      return apply(value.slice(0, s - 2) + picked + value.slice(e + 2), s - 2, e - 2);
    const inner = picked || "bold text";
    apply(value.slice(0, s) + `**${inner}**` + value.slice(e), s + 2, s + 2 + inner.length);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (slash && matches.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const d = e.key === "ArrowDown" ? 1 : -1;
        return setSlash({ ...slash, pick: (slash.pick + d + matches.length) % matches.length });
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        return insertBlock(matches[Math.min(slash.pick, matches.length - 1)].key, slash.at);
      }
    }
    if (slash && e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation(); // close the menu, not the whole note
      return setSlash(null);
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
      e.preventDefault();
      return bold();
    }
    if (e.key !== "Enter" || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    // Enter inside a list or quote continues it; Enter on an empty item ends it.
    const el = e.currentTarget;
    if (el.selectionStart !== el.selectionEnd) return;
    const pos = el.selectionStart;
    const lineStart = value.lastIndexOf("\n", pos - 1) + 1;
    const line = value.slice(lineStart, pos);
    const m = LIST.exec(line);
    if (!m) return;
    e.preventDefault();
    if (!line.slice(m[0].length).trim()) return apply(value.slice(0, lineStart) + value.slice(pos), lineStart);
    const prefix = m[2] ? `${m[1]}${Number(m[2]) + 1}. ` : /\[/.test(m[0]) ? `${m[1]}[ ] ` : m[0].startsWith(">") ? "> " : `${m[1]}- `;
    apply(value.slice(0, pos) + "\n" + prefix + value.slice(pos), pos + 1 + prefix.length);
  };

  const onInput = (next: string, caret: number) => {
    onChange(next);
    // Open the menu when "/" is typed at the start of a line (or after a space); close it when the
    // typed word no longer fits, or the cursor leaves it.
    const typed = next.length > value.length && next[caret - 1] === "/";
    if (typed && (caret === 1 || /[\n ]/.test(next[caret - 2]))) return setSlash({ at: caret - 1, pick: 0 });
    if (slash && (caret <= slash.at || next[slash.at] !== "/" || /\s/.test(next.slice(slash.at + 1, caret)))) setSlash(null);
  };

  return (
    <div className="relative">
      <div className="mb-2 flex flex-wrap items-center gap-0.5">
        {[{ key: "bold", label: "Bold (Ctrl+B)", icon: Bold }, ...BLOCKS].map((b) => {
          const Icon = b.icon;
          return (
            <button
              key={b.key}
              type="button"
              title={b.label}
              aria-label={b.label}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => (b.key === "bold" ? bold() : insertBlock(b.key as (typeof BLOCKS)[number]["key"]))}
              className="grid h-7 w-7 place-items-center rounded-md text-muted transition hover:bg-surface-2 hover:text-text"
            >
              <Icon size={15} />
            </button>
          );
        })}
        <span className="ml-2 text-xs text-muted">Tip: type / for blocks</span>
      </div>
      <textarea
        ref={ref}
        className="input block min-h-40 w-full resize-y leading-relaxed"
        placeholder="Write anything… type / for headings, lists, to-dos"
        rows={Math.min(18, Math.max(6, value.split("\n").length + 2))}
        value={value}
        onChange={(e) => onInput(e.target.value, e.target.selectionStart)}
        onKeyDown={onKeyDown}
        onBlur={() => setSlash(null)}
      />
      {slash && matches.length > 0 && (
        <div className="absolute left-3 z-10 mt-1 w-64 rounded-xl border border-border bg-surface p-1.5 shadow-xl" role="listbox" aria-label="Blocks">
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted">Basic blocks</div>
          {matches.map((b, i) => {
            const Icon = b.icon;
            return (
              <button
                key={b.key}
                type="button"
                role="option"
                aria-selected={i === slash.pick}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertBlock(b.key, slash.at)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm ${i === slash.pick ? "bg-accent-soft text-accent" : "hover:bg-surface-2"}`}
              >
                <Icon size={15} className="shrink-0" />
                <span className="flex-1">{b.label}</span>
                <span className="text-[11px] text-muted">{b.hint}</span>
              </button>
            );
          })}
        </div>
      )}
      {value.trim() && (
        <div className="mt-4 border-t border-border pt-3 text-sm">
          <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted">How it looks</div>
          <RichText text={value} onToggle={(i) => onChange(toggleCheck(value, i))} />
        </div>
      )}
    </div>
  );
}
