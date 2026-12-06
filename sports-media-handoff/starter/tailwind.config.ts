// Tailwind v3 config mapping utilities to the CSS variables in src/styles/tokens.css.
// Usage: bg-surface text-ink border-line rounded-card shadow-dialog font-display, etc.
import type { Config } from "tailwindcss";

const v = (name: string) => `var(--${name})`;

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: ["selector", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        graphite: { 900: v("graphite-900"), 800: v("graphite-800"), 700: v("graphite-700") },
        ink: { DEFAULT: v("ink"), 2: v("ink-2") },
        muted: { DEFAULT: v("muted"), dark: v("muted-on-dark") },
        canvas: v("canvas"),
        surface: { DEFAULT: v("surface"), 2: v("surface-2") },
        line: { DEFAULT: v("line"), strong: v("line-strong"), soft: v("line-soft") },
        teal: {
          action: v("teal-action"), hover: v("teal-action-hover"),
          brand: v("teal-brand"), tint: v("teal-tint"), ink: v("teal-ink"),
        },
        ok: { bg: v("ok-bg"), fg: v("ok-fg") },
        warn: { bg: v("warn-bg"), fg: v("warn-fg") },
        danger: { bg: v("danger-bg"), fg: v("danger-fg"), border: v("danger-border") },
        info: { bg: v("info-bg"), fg: v("info-fg") },
        active: { bg: v("active-bg"), fg: v("active-fg") },
        neutral: { bg: v("neutral-bg"), fg: v("neutral-fg") },
      },
      fontFamily: { display: [v("font-display")], body: [v("font-body")] },
      borderRadius: {
        tag: v("r-tag"), input: v("r-input"), button: v("r-button"),
        card: v("r-card"), panel: v("r-panel"), sheet: v("r-sheet"),
      },
      boxShadow: { drawer: v("shadow-drawer"), dialog: v("shadow-dialog"), palette: v("shadow-palette") },
      minHeight: { target: v("target-min") },
      minWidth: { target: v("target-min") },
      maxWidth: { content: v("content-max") },
      width: { sidebar: v("sidebar-w"), rail: v("sidebar-w-collapsed") },
    },
  },
  plugins: [],
} satisfies Config;
