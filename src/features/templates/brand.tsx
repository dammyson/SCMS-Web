// The brand the cards are drawn in: the wordmark name and, once saved in Brand Settings, the card
// colours. A module-level store rather than React context, because cards are also drawn off-screen
// for capture (capture.tsx), outside the app's providers. The Brand Settings preview overrides it
// for unsaved edits with <CardBrandPreview>.
import { createContext, useContext, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

export interface CardColours {
  ink: string;
  accent: string;
  paper: string;
}

export interface CardBrand {
  name: string;
  /** Unset: the card design's own colours. */
  colours?: CardColours;
}

const FALLBACK_NAME = "Sports Media";
let current: CardBrand = { name: FALLBACK_NAME };
const subs = new Set<() => void>();

/** CSS variables for a set of card colours (accent also drives the darker accent shade). */
export function cardVars(c: CardColours | undefined): CSSProperties {
  if (!c) return {};
  return {
    "--gfx-ink": c.ink,
    "--gfx-paper": c.paper,
    "--gfx-teal": c.accent,
    "--gfx-teal-dark": `color-mix(in srgb, ${c.accent} 72%, black)`,
  } as CSSProperties;
}

/** Applies the saved brand to every card on the page and to captured cards. */
export function setCardBrand(b: CardBrand) {
  current = { name: b.name.trim() || FALLBACK_NAME, colours: b.colours };
  const root = document.documentElement.style;
  for (const k of ["--gfx-ink", "--gfx-paper", "--gfx-teal", "--gfx-teal-dark"]) root.removeProperty(k);
  for (const [k, v] of Object.entries(cardVars(b.colours))) root.setProperty(k, String(v));
  subs.forEach((f) => f());
}

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};

const PreviewCtx = createContext<CardBrand | null>(null);

/** The brand a card should use: an unsaved preview if one wraps it, else the saved brand. */
export function useCardBrand(): CardBrand {
  const saved = useSyncExternalStore(subscribe, () => current);
  return useContext(PreviewCtx) ?? saved;
}

/** Shows cards in a brand that isn't saved yet (Brand Settings preview). */
export function CardBrandPreview({ brand, children }: { brand: CardBrand; children: ReactNode }) {
  return (
    <PreviewCtx.Provider value={brand}>
      <div style={cardVars(brand.colours)}>{children}</div>
    </PreviewCtx.Provider>
  );
}

/** The card design's own colours, read from the design tokens. */
export function defaultCardColours(): CardColours {
  const cs = getComputedStyle(document.documentElement);
  const v = (k: string) => cs.getPropertyValue(k).trim();
  return { ink: v("--gfx-ink-default"), accent: v("--gfx-teal-default"), paper: v("--gfx-paper-default") };
}
