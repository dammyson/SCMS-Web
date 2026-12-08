// Per-device display preferences (not server data): theme, table density, reduced motion.
// Applied as data-attributes on <html>; tokens.css carries the [data-theme="dark"] overrides.
export interface Appearance {
  theme: "light" | "dark" | "system";
  density: "comfortable" | "compact";
  reduceMotion: boolean;
}
const KEY = "sm-appearance-v1";
export const DEFAULT_APPEARANCE: Appearance = { theme: "light", density: "comfortable", reduceMotion: false };

export function loadAppearance(): Appearance {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULT_APPEARANCE, ...(JSON.parse(raw) as Partial<Appearance>) } : DEFAULT_APPEARANCE;
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

let mq: MediaQueryList | undefined;
const onSystemChange = () => applyAppearance(loadAppearance());

export function applyAppearance(a: Appearance): void {
  const root = document.documentElement;
  const dark =
    a.theme === "dark" ||
    (a.theme === "system" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
  root.dataset.theme = dark ? "dark" : "light";
  root.dataset.density = a.density;
  root.dataset.reduceMotion = String(a.reduceMotion);
  mq?.removeEventListener("change", onSystemChange);
  if (a.theme === "system" && window.matchMedia) {
    mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", onSystemChange);
  }
}

export function saveAppearance(a: Appearance): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    /* private mode: still applies for this page */
  }
  applyAppearance(a);
}
