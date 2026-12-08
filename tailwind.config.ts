// Tailwind v3 config mapping utilities to the CSS variables in src/styles/tokens.css.
// Usage: bg-surface text-ink border-line rounded-card shadow-dialog font-display, etc.
// Starter mapping from the handoff, extended with the additive build tokens.
import type { Config } from "tailwindcss";

const v = (name: string) => `var(--${name})`;

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: ["selector", '[data-theme="dark"]'],
  theme: {
    screens: {
      sm: "480px",
      md: "768px",
      lg: "1025px", // above this the sidebar is in-flow (rail)
      xl: "1200px", // studio three-column threshold
      "2xl": "1281px", // full 240 px sidebar
    },
    fontSize: {
      xs: [v("text-xs"), { lineHeight: "1.4" }], // 11
      sm: [v("text-sm"), { lineHeight: "1.45" }], // 12
      md: [v("text-md"), { lineHeight: "1.45" }], // 13
      base: [v("text-base"), { lineHeight: v("leading-body") }], // 14
      lg: [v("text-lg"), { lineHeight: v("leading-body") }], // 15
      h3: [v("h3"), { lineHeight: "1.3" }], // 16
      h2: [v("h2"), { lineHeight: "1.25" }], // 18
      "h2-lg": [v("h2-lg"), { lineHeight: "1.2" }], // 22
      h1: [v("h1"), { lineHeight: v("leading-tight") }], // 34
      display: [v("display"), { lineHeight: "1" }], // 56
    },
    extend: {
      colors: {
        graphite: { 900: v("graphite-900"), 800: v("graphite-800"), 700: v("graphite-700") },
        ink: { DEFAULT: v("ink"), 2: v("ink-2") },
        muted: { DEFAULT: v("muted"), dark: v("muted-on-dark") },
        canvas: v("canvas"),
        surface: { DEFAULT: v("surface"), 2: v("surface-2") },
        line: {
          DEFAULT: v("line"),
          strong: v("line-strong"),
          soft: v("line-soft"),
          input: v("line-input"),
          card: v("line-card"),
          dashed: v("line-dashed"),
        },
        teal: {
          action: v("teal-action"),
          hover: v("teal-action-hover"),
          brand: v("teal-brand"),
          tint: v("teal-tint"),
          ink: v("teal-ink"),
          border: v("teal-border"),
          disabled: v("teal-disabled"),
        },
        ok: { bg: v("ok-bg"), fg: v("ok-fg"), tint: v("ok-tint"), "tint-border": v("ok-tint-border") },
        warn: {
          bg: v("warn-bg"),
          fg: v("warn-fg"),
          ink: v("warn-ink"),
          "ink-2": v("warn-ink-2"),
          border: v("warn-border"),
          tint: v("warn-tint"),
          "tint-border": v("warn-tint-border"),
        },
        danger: {
          bg: v("danger-bg"),
          fg: v("danger-fg"),
          border: v("danger-border"),
          ink: v("danger-ink"),
          "ink-2": v("danger-ink-2"),
          tint: v("danger-tint"),
          outline: v("danger-outline"),
          disabled: v("danger-disabled"),
        },
        info: { bg: v("info-bg"), fg: v("info-fg"), tint: v("info-tint"), "tint-border": v("info-tint-border") },
        active: { bg: v("active-bg"), fg: v("active-fg") },
        neutral: { bg: v("neutral-bg"), fg: v("neutral-fg") },
        chip: v("chip-bg"),
        skeleton: v("skeleton"),
        row: { selected: v("row-selected"), unread: v("row-unread") },
        today: v("today-tint"),
        avatar: v("avatar"),
        disabled: v("disabled-bg"),
        nav: { fg: v("nav-fg"), label: v("nav-label"), text: v("nav-text") },
        "on-dark": {
          card: v("on-dark-card"),
          "card-border": v("on-dark-card-border"),
          "ok-bg": v("on-dark-ok-bg"),
          "ok-fg": v("on-dark-ok-fg"),
          "warn-bg": v("on-dark-warn-bg"),
          "warn-fg": v("on-dark-warn-fg"),
          line: v("on-dark-line"),
        },
        gfx: {
          ink: v("gfx-ink"),
          paper: v("gfx-paper"),
          white: v("gfx-white"),
          teal: v("gfx-teal"),
          "teal-dark": v("gfx-teal-dark"),
          amber: v("gfx-amber"),
          orange: v("gfx-orange"),
          "grey-1": v("gfx-grey-1"),
          "grey-2": v("gfx-grey-2"),
          "grey-3": v("gfx-grey-3"),
          "text-2": v("gfx-text-2"),
        },
        sf: {
          navy: v("sf-navy"),
          "navy-deep": v("sf-navy-deep"),
          blue: v("sf-blue"),
          light: v("sf-light"),
          red: v("sf-red"),
          "red-dark": v("sf-red-dark"),
          pitch: v("sf-pitch"),
          white: v("sf-white"),
        },
        swatch: { "dark-bg": v("swatch-dark-bg"), "dark-side": v("swatch-dark-side"), "dark-card": v("swatch-dark-card") },
        scrim: v("scrim"),
        "on-action": v("on-action"),
      },
      fontFamily: { display: [v("font-display")], body: [v("font-body")] },
      borderRadius: {
        tag: v("r-tag"),
        input: v("r-input"),
        button: v("r-button"),
        card: v("r-card"),
        panel: v("r-panel"),
        sheet: v("r-sheet"),
      },
      boxShadow: {
        drawer: v("shadow-drawer"),
        dialog: v("shadow-dialog"),
        palette: v("shadow-palette"),
      },
      letterSpacing: { label: v("tracking-label") },
      minHeight: { target: v("target-min") },
      minWidth: { target: v("target-min") },
      maxWidth: { content: v("content-max") },
      width: { sidebar: v("sidebar-w"), rail: v("sidebar-w-collapsed") },
      height: { topbar: v("topbar-h") },
      keyframes: {
        shimmer: { "0%, 100%": { opacity: "1" }, "50%": { opacity: "0.55" } },
      },
      animation: { shimmer: "shimmer 1.4s ease-in-out infinite" },
    },
  },
  plugins: [],
} satisfies Config;
