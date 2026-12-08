// Shared building blocks for every card design: sizes, field types, scaling and the canvas.
import { useId, type CSSProperties, type ReactNode } from "react";
import { cx } from "@/lib/format";
import type { Ratio } from "@/types/domain";

export const RATIO_SIZE: Record<Ratio, { w: number; h: number }> = {
  "4:5": { w: 1080, h: 1350 },
  "1:1": { w: 1080, h: 1080 },
  "16:9": { w: 1200, h: 675 },
  "9:16": { w: 1080, h: 1920 },
};

export type Fields = Record<string, string | undefined>;
export interface TemplateProps {
  ratio: Ratio;
  fields: Fields;
  /** Rights-cleared image URL, if any (no-photo variant otherwise). */
  imageUrl?: string;
}

export interface FieldSpec {
  key: string;
  label: string;
  max: number;
  kind?: "text" | "select";
  options?: string[];
  /** The server render refuses to run without it. */
  required?: boolean;
  /** Integer only (scores). */
  numeric?: boolean;
}

/** Auto step-down: returns a font-size multiplier based on text length. */
export function stepDown(text: string | undefined, steps: Array<[number, number]>): number {
  const n = (text ?? "").length;
  let f = 1;
  for (const [len, factor] of steps) if (n > len) f = factor;
  return f;
}

export function frame(ratio: Ratio) {
  const { w, h } = RATIO_SIZE[ratio];
  const landscape = w > h;
  // Scale relative to the 1080×1350 master; landscape gets a little more so type stays legible.
  const s = landscape ? h / 900 : Math.min(w / 1080, h / 1350);
  return { w, h, s, landscape };
}

export const px = (n: number) => `${Math.round(n)}px`;

/** Unknown-logo fallback: initials block in the club's place. */
export function Crest({
  name,
  size,
  logoUrl,
  dark,
}: {
  name: string;
  size: number;
  logoUrl?: string;
  dark?: boolean;
}) {
  if (logoUrl)
    return (
      <img
        src={logoUrl}
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size, objectFit: "contain" }}
      />
    );
  const ini = name
    .split(/\s+/)
    .filter((p) => !/^(fc|afc|cf)$/i.test(p))
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex shrink-0 items-center justify-center font-display font-black",
        dark ? "bg-gfx-grey-3 text-gfx-white" : "bg-gfx-ink text-gfx-white",
      )}
      style={{ width: size, height: size, fontSize: px(size * 0.38) }}
    >
      {ini || "?"}
    </span>
  );
}

export function Canvas({
  ratio,
  label,
  className,
  children,
  style,
}: {
  ratio: Ratio;
  label: string;
  className: string;
  children: ReactNode;
  style?: CSSProperties;
}) {
  const { w, h } = RATIO_SIZE[ratio];
  return (
    <div
      role="img"
      aria-label={label}
      className={cx("relative overflow-hidden font-display", className)}
      style={{ width: w, height: h, ...style }}
    >
      {children}
    </div>
  );
}

/** Fine film grain: keeps flat colour from looking digital. */
export function Grain({ w, h, opacity = 0.09 }: { w: number; h: number; opacity?: number }) {
  const id = `grain${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg aria-hidden="true" className="absolute inset-0" width={w} height={h} style={{ opacity }}>
      <filter id={id}>
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="100%" height="100%" filter={`url(#${id})`} />
    </svg>
  );
}
