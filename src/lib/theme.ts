/**
 * Light / dark switch. "system" follows the computer's setting. The choice is kept per browser
 * (localStorage) and applied as data-theme on <html>; globals.css does the rest.
 */
export type Theme = "system" | "light" | "dark";
const KEY = "tempo:theme";

export function getTheme(): Theme {
  try {
    const t = localStorage.getItem(KEY);
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}

export function setTheme(t: Theme) {
  try {
    if (t === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, t);
  } catch {}
  if (t === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", t);
  window.dispatchEvent(new Event("tempo:theme"));
}

/** What is showing right now, after "system" is resolved. */
export const effectiveTheme = (t: Theme): "light" | "dark" =>
  t !== "system" ? t : window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

/** Accent colour presets. Any other colour can be picked too; light and dark shades are mixed from it. */
export const ACCENTS: { name: string; color: string }[] = [
  { name: "Purple", color: "#7c3aed" },
  { name: "Blue", color: "#2563eb" },
  { name: "Teal", color: "#0d9488" },
  { name: "Green", color: "#16a34a" },
  { name: "Orange", color: "#ea580c" },
  { name: "Red", color: "#dc2626" },
  { name: "Pink", color: "#db2777" },
  { name: "Slate", color: "#475569" },
];
export const DEFAULT_ACCENT = ACCENTS[0].color;
const ACCENT_KEY = "tempo:accent";
const isHex = (c: string | null): c is string => !!c && /^#[0-9a-f]{6}$/i.test(c);

export function getAccent(): string {
  try {
    const c = localStorage.getItem(ACCENT_KEY);
    return isHex(c) ? c.toLowerCase() : DEFAULT_ACCENT;
  } catch {
    return DEFAULT_ACCENT;
  }
}

export function setAccent(color: string) {
  if (!isHex(color)) return;
  const reset = color.toLowerCase() === DEFAULT_ACCENT;
  try {
    if (reset) localStorage.removeItem(ACCENT_KEY);
    else localStorage.setItem(ACCENT_KEY, color);
  } catch {}
  if (reset) document.documentElement.style.removeProperty("--brand");
  else document.documentElement.style.setProperty("--brand", color);
  window.dispatchEvent(new Event("tempo:theme"));
}

/** Runs before the page paints, so a saved choice doesn't flash the other theme or colour first. */
export const themeBootScript = `try{var d=document.documentElement,t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")d.setAttribute("data-theme",t);var a=localStorage.getItem("${ACCENT_KEY}");if(a&&/^#[0-9a-f]{6}$/i.test(a))d.style.setProperty("--brand",a)}catch(e){}`;
