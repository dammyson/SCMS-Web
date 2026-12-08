// Branded graphic templates (spec §18). Each renders at exact pixel sizes per ratio and is
// reused scaled-down in previews. Fields come from structured data only.
import type { CSSProperties, ReactNode } from "react";
import {
  Canvas,
  Crest,
  Grain,
  RATIO_SIZE,
  frame,
  px,
  stepDown,
  type FieldSpec,
  type Fields,
  type TemplateProps,
} from "./base";

export { Crest, RATIO_SIZE, stepDown };
export type { FieldSpec, Fields, TemplateProps };
import { cx } from "@/lib/format";
import { useCardBrand } from "./brand";
import {
  ROUNDUP_SLOTS,
  SfBreaking,
  SfMatchday,
  SfQuote,
  SfResult,
  SfRoundup,
  SfStat,
  SfTransfer,
} from "./sportflux";
import type { Ratio, TemplateId } from "@/types/domain";

function Wordmark({ size, dark }: { size: number; dark?: boolean }) {
  const { name } = useCardBrand();
  return (
    <span
      className="flex shrink-0 items-center whitespace-nowrap font-display font-extrabold"
      style={{ gap: px(size * 0.42), fontSize: px(size) }}
    >
      <svg width={size * 1.38} height={size * 1.38} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 4h7v16H4z" className={dark ? "fill-gfx-white" : "fill-gfx-ink"} />
        <path d="M14 4h6v7h-6z" className="fill-gfx-teal" />
      </svg>
      {name}
    </span>
  );
}

// ─── Shared art direction ────────────────────────────────────────────────
// Everything below is drawn with real elements, gradients and inline SVG (no pseudo-elements),
// because the browser capture copies computed styles element by element. Colours are the brand's
// card variables, so Brand Settings restyles every design.
const ACCENT_VAR: Record<string, string> = {
  teal: "var(--gfx-teal)",
  amber: "var(--gfx-amber)",
  orange: "var(--gfx-orange)",
};
const accentVar = (a?: string) => ACCENT_VAR[a ?? ""] ?? ACCENT_VAR.teal!;

/** Soft light source in one corner. */
function Glow({
  color,
  at,
  size = 60,
  opacity = 0.32,
}: {
  color: string;
  at: string;
  size?: number;
  opacity?: number;
}) {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0"
      style={{ background: `radial-gradient(circle at ${at}, ${color} 0%, transparent ${size}%)`, opacity }}
    />
  );
}

/** Print-style halftone dots, fading out toward `fade`. */
function Halftone({
  box,
  dot,
  gap,
  fade,
  opacity = 0.12,
  color = "var(--gfx-white)",
}: {
  box: CSSProperties;
  dot: number;
  gap: number;
  fade: string;
  opacity?: number;
  color?: string;
}) {
  const mask = `linear-gradient(${fade}, black 0%, transparent 75%)`;
  return (
    <div
      aria-hidden="true"
      className="absolute"
      style={{
        ...box,
        opacity,
        backgroundImage: `radial-gradient(${color} ${px(dot)}, transparent ${px(dot + 1)})`,
        backgroundSize: `${px(gap)} ${px(gap)}`,
        maskImage: mask,
        WebkitMaskImage: mask,
      }}
    />
  );
}

/** Faint pitch markings: halfway line, centre circle and both penalty areas. */
function PitchLines({
  w,
  h,
  cy,
  s,
  opacity = 0.08,
}: {
  w: number;
  h: number;
  cy: number;
  s: number;
  opacity?: number;
}) {
  const r = 190 * s;
  const boxW = Math.min(w * 0.6, 640 * s);
  const boxH = 210 * s;
  const sw = 3 * s;
  return (
    <svg aria-hidden="true" className="absolute inset-0" width={w} height={h} style={{ opacity }}>
      <g fill="none" stroke="var(--gfx-white)" strokeWidth={sw}>
        <line x1={0} y1={cy} x2={w} y2={cy} />
        <circle cx={w / 2} cy={cy} r={r} />
        <circle cx={w / 2} cy={cy} r={6 * s} fill="var(--gfx-white)" />
        <rect x={(w - boxW) / 2} y={-sw} width={boxW} height={boxH} />
        <rect x={(w - boxW * 0.45) / 2} y={-sw} width={boxW * 0.45} height={boxH * 0.42} />
        <rect x={(w - boxW) / 2} y={h - boxH + sw} width={boxW} height={boxH} />
        <rect x={(w - boxW * 0.45) / 2} y={h - boxH * 0.42 + sw} width={boxW * 0.45} height={boxH * 0.42} />
      </g>
    </svg>
  );
}

/** Thin editorial column grid. */
function EditorialGrid({
  w,
  h,
  step,
  opacity = 0.06,
}: {
  w: number;
  h: number;
  step: number;
  opacity?: number;
}) {
  const xs = Array.from({ length: Math.floor(w / step) }, (_, i) => (i + 1) * step);
  return (
    <svg aria-hidden="true" className="absolute inset-0" width={w} height={h} style={{ opacity }}>
      {xs.map((x) => (
        <line key={x} x1={x} y1={0} x2={x} y2={h} stroke="var(--gfx-white)" strokeWidth={1.5} />
      ))}
    </svg>
  );
}

/** Oversized outlined word used as background texture. */
function GhostWord({ text, size, style }: { text: string; size: number; style: CSSProperties }) {
  return (
    <span
      aria-hidden="true"
      className="absolute whitespace-nowrap font-black italic uppercase"
      style={{
        fontSize: px(size),
        lineHeight: 0.8,
        letterSpacing: "-0.04em",
        color: "transparent",
        WebkitTextStroke: `${px(Math.max(2, size / 110))} var(--gfx-white)`,
        opacity: 0.07,
        ...style,
      }}
    >
      {text}
    </span>
  );
}

/** Slanted label block, the signature shape across every design. */
function Tag({
  children,
  s,
  size,
  bg,
  fg = "var(--gfx-ink)",
  dot,
}: {
  children: ReactNode;
  s: number;
  size: number;
  bg: string;
  fg?: string;
  dot?: "round" | "square";
}) {
  return (
    <span
      className="inline-flex items-center self-start font-black italic uppercase"
      style={{
        background: bg,
        color: fg,
        transform: "skewX(-12deg)",
        padding: `${px(size * 0.36)} ${px(size * 0.7)}`,
        fontSize: px(size),
        letterSpacing: "0.12em",
        lineHeight: 1,
        gap: px(size * 0.45),
      }}
    >
      {dot && (
        <span
          style={{
            width: px(size * 0.42),
            height: px(size * 0.42),
            background: fg,
            borderRadius: dot === "round" ? "999px" : px(2 * s),
            transform: "skewX(12deg)",
          }}
        />
      )}
      <span style={{ transform: "skewX(12deg)", display: "inline-block" }}>{children}</span>
    </span>
  );
}

// ─── Full-time result: bold matchday ─────────────────────────────────────
export function FullTimeResult({ ratio, fields: f }: TemplateProps) {
  const { w, h, s, landscape } = frame(ratio);
  const accent = accentVar(f.accent);
  const hs = Number.parseInt(f.homeScore ?? "", 10);
  const as = Number.parseInt(f.awayScore ?? "", 10);
  const homeWon = hs > as;
  const awayWon = as > hs;
  const team = (n?: string) =>
    (landscape ? 78 : 92) *
    s *
    stepDown(n, [
      [9, 0.88],
      [13, 0.76],
      [17, 0.64],
    ]);
  const scoreSize = (landscape ? 250 : 300) * s;
  const pad = (landscape ? 64 : 84) * s;
  const digit = (v: string | undefined, solid: boolean) => (
    <span
      className="tabular font-black italic"
      style={{
        fontSize: px(scoreSize),
        lineHeight: 0.82,
        letterSpacing: "-0.04em",
        color: solid ? "var(--gfx-ink)" : "transparent",
        WebkitTextStroke: solid ? undefined : `${px(7 * s)} var(--gfx-ink)`,
      }}
    >
      {v}
    </span>
  );
  const name = (n: string | undefined, align: "left" | "right", dim: boolean) => (
    <span
      className="flex items-center"
      style={{ gap: px(26 * s), justifyContent: align === "left" ? "flex-start" : "flex-end" }}
    >
      {align === "left" && f.crests === "on" && <Crest name={n ?? ""} size={104 * s} dark />}
      <span
        className="font-black italic uppercase"
        style={{
          fontSize: px(team(n)),
          lineHeight: 0.92,
          letterSpacing: "-0.03em",
          color: dim ? "var(--gfx-grey-2)" : "var(--gfx-white)",
          textAlign: align,
        }}
      >
        {n}
      </span>
      {align === "right" && f.crests === "on" && <Crest name={n ?? ""} size={104 * s} dark />}
    </span>
  );
  return (
    <Canvas
      ratio={ratio}
      label={`Full time: ${f.home} ${f.homeScore}, ${f.away} ${f.awayScore}, ${f.competition}`}
      className="flex flex-col justify-between bg-gfx-ink text-gfx-white"
      style={{ padding: px(pad) }}
    >
      <PitchLines w={w} h={h} cy={h * 0.5} s={s} />
      <Glow color={accent} at="88% 6%" size={58} opacity={0.42} />
      <Halftone
        box={{ left: 0, bottom: 0, width: w * 0.75, height: h * 0.5 }}
        dot={2.4 * s}
        gap={20 * s}
        fade="to top right"
      />
      <Grain w={w} h={h} />

      <div className="relative flex items-start justify-between" style={{ gap: px(24 * s) }}>
        <div className="flex flex-col" style={{ gap: px(22 * s) }}>
          <Tag s={s} size={40 * s} bg="var(--gfx-white)">
            Full time
          </Tag>
          {f.competition && (
            <span
              className="whitespace-nowrap font-body font-bold uppercase"
              style={{
                fontSize: px(
                  26 *
                    s *
                    stepDown(f.competition, [
                      [28, 0.86],
                      [36, 0.74],
                    ]),
                ),
                letterSpacing: "0.14em",
                color: accent,
              }}
            >
              {f.competition}
            </span>
          )}
        </div>
        {f.date && (
          <span
            className="whitespace-nowrap font-body font-semibold uppercase text-gfx-grey-1"
            style={{ fontSize: px(24 * s), letterSpacing: "0.12em", paddingTop: px(12 * s) }}
          >
            {f.date}
          </span>
        )}
      </div>

      <div className="relative flex flex-col" style={{ gap: px((landscape ? 18 : 30) * s) }}>
        {name(f.home, "left", awayWon)}
        <div
          className="flex items-center justify-center"
          style={{
            background: accent,
            margin: `0 ${px(-pad)}`,
            padding: `${px((landscape ? 46 : 64) * s)} ${px(pad)}`,
            clipPath: "polygon(0 16%, 100% 0, 100% 84%, 0 100%)",
            gap: px(54 * s),
            boxShadow: "inset 0 0 0 0 transparent",
          }}
        >
          {digit(f.homeScore, !awayWon)}
          <span
            style={{
              width: px(70 * s),
              height: px(16 * s),
              background: "var(--gfx-ink)",
              transform: "skewX(-12deg)",
            }}
          />
          {digit(f.awayScore, !homeWon)}
        </div>
        {name(f.away, "right", homeWon)}
      </div>

      <div
        className="relative flex items-center justify-between"
        style={{ borderTop: `${px(3 * s)} solid var(--gfx-grey-3)`, paddingTop: px(28 * s) }}
      >
        <Wordmark size={32 * s} dark />
        <span
          className="font-body font-bold uppercase text-gfx-grey-2"
          style={{ fontSize: px(22 * s), letterSpacing: "0.2em" }}
        >
          Final score
        </span>
      </div>
    </Canvas>
  );
}

// ─── Breaking / confirmed / developing / official: editorial ─────────────
export function BreakingNews({ ratio, fields: f, imageUrl }: TemplateProps) {
  const { w, h, s, landscape } = frame(ratio);
  const accent =
    f.label === "DEVELOPING"
      ? "var(--gfx-amber)"
      : f.label === "BREAKING"
        ? "var(--gfx-orange)"
        : "var(--gfx-teal)";
  const photo = !!imageUrl;
  const headSize =
    (photo ? 84 : 108) *
    s *
    stepDown(f.headline, [
      [40, 0.9],
      [60, 0.8],
      [80, 0.7],
      [100, 0.62],
    ]);
  const pad = 84 * s;
  const photoH = landscape ? h : h * 0.5;
  const photoW = landscape ? w * 0.46 : w;
  return (
    <Canvas
      ratio={ratio}
      label={`${f.label}: ${f.headline}`}
      className="flex flex-col justify-between bg-gfx-ink text-gfx-white"
      style={{
        padding: landscape && photo ? `${px(pad)} ${px(pad)} ${px(pad)} ${px(photoW + pad * 0.6)}` : px(pad),
      }}
    >
      <EditorialGrid w={w} h={h} step={w / 6} />
      {photo ? (
        <div
          className="absolute left-0 top-0 overflow-hidden"
          style={{ width: px(photoW), height: px(photoH) }}
        >
          <img
            src={imageUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            style={{ filter: "grayscale(0.35) contrast(1.08)" }}
          />
          <div
            className="absolute inset-0"
            style={{ background: accent, opacity: 0.16, mixBlendMode: "multiply" }}
          />
          <div
            className="absolute inset-0"
            style={{
              background: landscape
                ? "linear-gradient(to right, transparent 55%, var(--gfx-ink) 100%)"
                : "linear-gradient(to bottom, transparent 35%, var(--gfx-ink) 100%)",
            }}
          />
        </div>
      ) : (
        <>
          <GhostWord text={f.label ?? "NEWS"} size={300 * s} style={{ left: px(56 * s), top: px(160 * s) }} />
          <Glow color={accent} at="100% 100%" size={55} opacity={0.3} />
          <Halftone
            box={{ right: 0, top: 0, width: w * 0.55, height: h * 0.4 }}
            dot={2.2 * s}
            gap={18 * s}
            fade="to bottom left"
          />
        </>
      )}
      <div className="absolute left-0 top-0 h-full" style={{ width: px(16 * s), background: accent }} />
      <Grain w={w} h={h} />

      <div className="relative flex items-center justify-between">
        <Tag s={s} size={34 * s} bg={accent} dot={f.label === "DEVELOPING" ? "square" : "round"}>
          {f.label}
        </Tag>
        {f.date && (
          <span
            className="font-body font-semibold uppercase text-gfx-grey-1"
            style={{ fontSize: px(24 * s), letterSpacing: "0.12em" }}
          >
            {f.date}
          </span>
        )}
      </div>

      <div
        className="relative flex flex-col"
        style={{ gap: px(34 * s), marginTop: photo && !landscape ? px(photoH * 0.62) : 0 }}
      >
        <span style={{ width: px(120 * s), height: px(10 * s), background: accent }} />
        <span
          className="block font-black"
          style={{ fontSize: px(headSize), lineHeight: 1, letterSpacing: "-0.03em", textWrap: "balance" }}
        >
          {f.headline}
        </span>
        {f.sub && (
          <span
            className="block font-body font-medium text-gfx-grey-1"
            style={{
              fontSize: px(
                36 *
                  s *
                  stepDown(f.sub, [
                    [90, 0.84],
                    [140, 0.72],
                  ]),
              ),
              lineHeight: 1.4,
              maxWidth: px(840 * s * (landscape && !photo ? 1.4 : 1)),
            }}
          >
            {f.sub}
          </span>
        )}
      </div>

      <div
        className="relative flex items-center justify-between"
        style={{ borderTop: `${px(3 * s)} solid var(--gfx-grey-3)`, paddingTop: px(28 * s), gap: px(24 * s) }}
      >
        <span className="font-body font-semibold text-gfx-grey-2" style={{ fontSize: px(24 * s) }}>
          {f.source}
        </span>
        <Wordmark size={30 * s} dark />
      </div>
    </Canvas>
  );
}

// ─── Transfer update: editorial ──────────────────────────────────────────
export function TransferUpdate({ ratio, fields: f, imageUrl }: TemplateProps) {
  const { w, h, s, landscape } = frame(ratio);
  const rumour = f.status === "rumour";
  const accent = rumour ? "var(--gfx-amber)" : "var(--gfx-teal)";
  const photo = !!imageUrl;
  const pad = 80 * s;
  const club = (label: string, n?: string) => (
    <div className="flex min-w-0 flex-col" style={{ gap: px(10 * s) }}>
      <span
        className="font-body font-bold uppercase text-gfx-grey-2"
        style={{ fontSize: px(20 * s), letterSpacing: "0.2em" }}
      >
        {label}
      </span>
      <span className="flex items-center" style={{ gap: px(18 * s) }}>
        <Crest name={n ?? ""} size={64 * s} dark />
        <span
          className="font-extrabold uppercase"
          style={{
            fontSize: px(
              40 *
                s *
                stepDown(n, [
                  [14, 0.84],
                  [20, 0.72],
                ]),
            ),
            lineHeight: 1,
          }}
        >
          {n}
        </span>
      </span>
    </div>
  );
  return (
    <Canvas
      ratio={ratio}
      label={`Transfer update, ${rumour ? "UNCONFIRMED" : "CONFIRMED"}: ${f.player}, ${f.fromClub} to ${f.toClub}`}
      className="flex flex-col justify-between bg-gfx-ink text-gfx-white"
      style={{ padding: px(pad) }}
    >
      {photo && (
        <div
          className="absolute right-0 top-0 overflow-hidden"
          style={{ width: px(w * (landscape ? 0.42 : 0.62)), height: px(h * (landscape ? 1 : 0.68)) }}
        >
          <img
            src={imageUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            style={{ filter: "grayscale(0.4) contrast(1.1)" }}
          />
          <div
            className="absolute inset-0"
            style={{ background: accent, opacity: 0.18, mixBlendMode: "multiply" }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(to left, transparent 30%, var(--gfx-ink) 100%), linear-gradient(to bottom, transparent 55%, var(--gfx-ink) 100%)",
            }}
          />
        </div>
      )}
      <GhostWord text="Transfer" size={260 * s} style={{ left: px(-20 * s), top: px(h * 0.3) }} />
      <Glow color={accent} at="0% 100%" size={60} opacity={0.34} />
      <Halftone
        box={{ right: 0, bottom: 0, width: w * 0.6, height: h * 0.35 }}
        dot={2.2 * s}
        gap={18 * s}
        fade="to top left"
      />
      <Grain w={w} h={h} />

      <div className="relative flex items-center justify-between">
        <span
          className="font-black italic uppercase"
          style={{ fontSize: px(30 * s), letterSpacing: "0.16em" }}
        >
          Transfer <span style={{ color: accent }}>update</span>
        </span>
        <Tag s={s} size={28 * s} bg={accent} dot={rumour ? "square" : "round"}>
          {rumour ? "Unconfirmed" : "Confirmed"}
        </Tag>
      </div>

      <div
        className="relative flex flex-col"
        style={{ gap: px(40 * s), maxWidth: photo && landscape ? px(w * 0.6) : undefined }}
      >
        <span
          className="block font-black italic uppercase"
          style={{
            fontSize: px(
              (landscape ? 104 : 132) *
                s *
                stepDown(f.player, [
                  [10, 0.86],
                  [14, 0.74],
                  [20, 0.62],
                ]),
            ),
            lineHeight: 0.9,
            letterSpacing: "-0.035em",
          }}
        >
          {f.player}
        </span>
        <div className="flex items-center" style={{ gap: px(30 * s) }}>
          {f.fromClub && club("From", f.fromClub)}
          {f.fromClub && (
            <svg
              width={96 * s}
              height={48 * s}
              viewBox="0 0 96 48"
              aria-hidden="true"
              style={{ flexShrink: 0 }}
            >
              <path
                d="M6 6l20 18-20 18M38 6l20 18-20 18M70 6l20 18-20 18"
                fill="none"
                stroke={accent}
                strokeWidth="8"
              />
            </svg>
          )}
          {club("To", f.toClub)}
        </div>
        {f.detail && (
          <span
            className="block font-body font-medium text-gfx-grey-1"
            style={{
              fontSize: px(
                32 *
                  s *
                  stepDown(f.detail, [
                    [90, 0.84],
                    [140, 0.72],
                  ]),
              ),
              lineHeight: 1.4,
              maxWidth: px(860 * s),
            }}
          >
            {f.detail}
          </span>
        )}
      </div>

      <div
        className="relative flex items-center justify-between"
        style={{ borderTop: `${px(3 * s)} solid var(--gfx-grey-3)`, paddingTop: px(28 * s), gap: px(24 * s) }}
      >
        <span className="font-body font-semibold text-gfx-grey-2" style={{ fontSize: px(22 * s) }}>
          {f.source}
        </span>
        <Wordmark size={28 * s} dark />
      </div>
    </Canvas>
  );
}

// ─── Match preview: bold split ───────────────────────────────────────────
export function MatchPreview({ ratio, fields: f }: TemplateProps) {
  const { w, h, s, landscape } = frame(ratio);
  const stripH = (landscape ? 150 : 230) * s;
  const top = h - stripH; // height of the split area
  const pad = (landscape ? 56 : 76) * s;
  const team = (n?: string) =>
    (landscape ? 70 : 96) *
    s *
    stepDown(n, [
      [10, 0.86],
      [14, 0.74],
      [19, 0.62],
    ]);
  // Diagonal seam through the split area.
  const seam = landscape
    ? "polygon(56% 0, 100% 0, 100% 100%, 44% 100%)"
    : "polygon(0 58%, 100% 42%, 100% 100%, 0 100%)";
  const teamName = (n: string | undefined, onAccent: boolean) => (
    <span className="flex items-center" style={{ gap: px(22 * s) }}>
      {f.crests === "on" && <Crest name={n ?? ""} size={92 * s} dark={!onAccent} />}
      <span
        className="font-black italic uppercase"
        style={{
          fontSize: px(team(n)),
          lineHeight: 0.92,
          letterSpacing: "-0.03em",
          color: onAccent ? "var(--gfx-ink)" : "var(--gfx-white)",
        }}
      >
        {n}
      </span>
    </span>
  );
  const info = [
    { k: "Kickoff", v: f.kickoff, sub: f.tz, big: true },
    { k: "Date", v: f.date },
    { k: "Venue", v: f.venue },
  ].filter((x) => x.v);
  return (
    <Canvas
      ratio={ratio}
      label={`Match preview: ${f.home} versus ${f.away}, ${f.kickoff} ${f.tz ?? ""}, ${f.venue}`}
      className="bg-gfx-paper text-gfx-ink"
    >
      {/* split area */}
      <div className="absolute left-0 top-0 overflow-hidden bg-gfx-ink" style={{ width: w, height: top }}>
        <PitchLines w={w} h={top} cy={top / 2} s={s} opacity={0.09} />
        <Glow color="var(--gfx-teal)" at="10% 0%" size={55} opacity={0.3} />
        <div className="absolute inset-0 bg-gfx-teal" style={{ clipPath: seam }} />
        <div className="absolute inset-0" style={{ clipPath: seam }}>
          <Halftone
            box={{ left: 0, top: 0, width: w, height: top }}
            dot={2.4 * s}
            gap={20 * s}
            fade={landscape ? "to left" : "to top"}
            color="var(--gfx-ink)"
            opacity={0.16}
          />
        </div>
        <Grain w={w} h={top} />

        <div className="absolute flex flex-col" style={{ left: pad, top: pad, gap: px(18 * s) }}>
          <Tag s={s} size={(landscape ? 24 : 30) * s} bg="var(--gfx-white)">
            Match preview
          </Tag>
          {f.competition && (
            <span
              className="font-body font-bold uppercase text-gfx-teal"
              style={{ fontSize: px((landscape ? 18 : 24) * s), letterSpacing: "0.16em" }}
            >
              {f.competition}
            </span>
          )}
        </div>
        <div className="absolute text-gfx-white" style={{ right: pad, top: pad + 6 * s }}>
          <Wordmark size={(landscape ? 22 : 28) * s} dark />
        </div>

        {landscape ? (
          <>
            <div className="absolute" style={{ left: pad, bottom: pad, maxWidth: w * 0.4 }}>
              {teamName(f.home, false)}
            </div>
            <div className="absolute" style={{ right: pad, bottom: pad, maxWidth: w * 0.4 }}>
              {teamName(f.away, true)}
            </div>
          </>
        ) : (
          <>
            <div className="absolute" style={{ left: pad, top: top * 0.3, right: pad }}>
              {teamName(f.home, false)}
            </div>
            <div className="absolute flex justify-end" style={{ right: pad, bottom: pad, left: pad }}>
              {teamName(f.away, true)}
            </div>
          </>
        )}

        {/* VS medallion on the seam */}
        <div
          className="absolute flex items-center justify-center rounded-full bg-gfx-white font-black italic text-gfx-ink"
          style={{
            width: px(150 * s),
            height: px(150 * s),
            left: w / 2 - 75 * s,
            top: top / 2 - 75 * s,
            fontSize: px(56 * s),
            letterSpacing: "-0.02em",
            boxShadow: `0 0 0 ${px(12 * s)} var(--gfx-ink), 0 ${px(18 * s)} ${px(40 * s)} rgba(0,0,0,0.45)`,
          }}
        >
          VS
        </div>
      </div>

      {/* info strip */}
      <div
        className="absolute bottom-0 left-0 flex items-center"
        style={{ width: w, height: stripH, padding: `0 ${px(pad)}`, gap: px(40 * s) }}
      >
        <div className="absolute left-0 top-0 w-full bg-gfx-teal" style={{ height: px(10 * s) }} />
        {info.map((x, i) => (
          <div
            key={x.k}
            className="flex flex-col"
            style={{
              gap: px(6 * s),
              paddingLeft: i ? px(40 * s) : 0,
              borderLeft: i ? `${px(3 * s)} solid var(--gfx-grey-1)` : undefined,
              flex: x.big ? "0 0 auto" : "1 1 0",
              minWidth: 0,
            }}
          >
            <span
              className="font-body font-bold uppercase text-gfx-text-2"
              style={{ fontSize: px((landscape ? 14 : 18) * s), letterSpacing: "0.18em" }}
            >
              {x.k}
            </span>
            <span
              className={cx("font-black", x.big && "tabular italic")}
              style={{
                fontSize: px((x.big ? (landscape ? 58 : 84) : landscape ? 26 : 34) * s),
                lineHeight: 1,
                letterSpacing: x.big ? "-0.03em" : "-0.01em",
              }}
            >
              {x.v}
            </span>
            {x.sub && (
              <span
                className="font-body font-semibold text-gfx-text-2"
                style={{ fontSize: px((landscape ? 15 : 20) * s) }}
              >
                {x.sub}
              </span>
            )}
          </div>
        ))}
      </div>
    </Canvas>
  );
}

// ─── Registry ────────────────────────────────────────────────────────────
export interface TemplateDef {
  id: TemplateId;
  name: string;
  version: string;
  component: (p: TemplateProps) => JSX.Element;
  fields: FieldSpec[];
  sample: Fields;
  supportsImage: boolean;
}

export const TEMPLATES: Partial<Record<TemplateId, TemplateDef>> = {
  full_time: {
    id: "full_time",
    name: "Classic · Full-time result",
    version: "v4",
    component: FullTimeResult,
    supportsImage: false,
    fields: [
      { key: "home", label: "Home team", max: 20, required: true },
      { key: "homeScore", label: "Home score", max: 2, required: true, numeric: true },
      { key: "away", label: "Away team", max: 20, required: true },
      { key: "awayScore", label: "Away score", max: 2, required: true, numeric: true },
      { key: "competition", label: "Competition", max: 40 },
      { key: "date", label: "Date", max: 20 },
      {
        key: "accent",
        label: "Accent",
        max: 10,
        kind: "select",
        options: ["teal", "amber", "orange"],
      },
    ],
    sample: {
      home: "North City",
      away: "East United",
      homeScore: "2",
      awayScore: "1",
      competition: "CONTINENTAL LEAGUE · MATCHWEEK 15",
      date: "SAT 5 DEC 2026",
      accent: "teal",
    },
  },
  breaking: {
    id: "breaking",
    name: "Classic · Breaking news",
    version: "v3",
    component: BreakingNews,
    supportsImage: true,
    fields: [
      {
        key: "label",
        label: "Label",
        max: 12,
        kind: "select",
        options: ["BREAKING", "CONFIRMED", "DEVELOPING", "OFFICIAL"],
      },
      { key: "headline", label: "Headline", max: 110, required: true },
      { key: "sub", label: "Sub-line", max: 160 },
      { key: "date", label: "Date", max: 20 },
      { key: "source", label: "Source line", max: 60 },
    ],
    sample: {
      label: "CONFIRMED",
      headline: "Riverside Rovers complete loan move for first-choice goalkeeper",
      sub: "Club statement confirms a season-long loan with no option to buy.",
      date: "SUN 6 DEC 2026",
      source: "Source: Riverside Rovers club statement",
    },
  },
  transfer: {
    id: "transfer",
    name: "Classic · Transfer update",
    version: "v3",
    component: TransferUpdate,
    supportsImage: true,
    fields: [
      { key: "status", label: "Status", max: 10, kind: "select", options: ["confirmed", "rumour"] },
      { key: "player", label: "Player", max: 28, required: true },
      { key: "fromClub", label: "From club", max: 20 },
      { key: "toClub", label: "To club", max: 20, required: true },
      { key: "detail", label: "Detail", max: 160 },
      { key: "source", label: "Source line", max: 60 },
    ],
    sample: {
      status: "confirmed",
      player: "A. Mensah",
      fromClub: "Harbor Athletic",
      toClub: "Riverside Rovers",
      detail: "Season-long loan confirmed by both clubs.",
      source: "Source: club statements",
    },
  },
  preview: {
    id: "preview",
    name: "Classic · Match preview",
    version: "v2",
    component: MatchPreview,
    supportsImage: false,
    fields: [
      { key: "home", label: "Home team", max: 20, required: true },
      { key: "away", label: "Away team", max: 20, required: true },
      { key: "competition", label: "Competition", max: 40 },
      { key: "kickoff", label: "Kickoff", max: 8, required: true },
      { key: "tz", label: "Time-zone line", max: 30 },
      { key: "date", label: "Date", max: 16 },
      { key: "venue", label: "Venue", max: 28 },
    ],
    sample: {
      home: "Westbrook FC",
      away: "Lakeside Town",
      competition: "CONTINENTAL LEAGUE · MATCHWEEK 16",
      kickoff: "15:30",
      tz: "GMT · 09:30 CST",
      date: "SAT 12 DEC",
      venue: "Westbrook Park",
    },
  },
  sf_result: {
    id: "sf_result",
    name: "SportFlux · Full time",
    version: "v1",
    component: SfResult,
    supportsImage: false,
    fields: [
      { key: "home", label: "Home team", max: 20, required: true },
      { key: "homeScore", label: "Home score", max: 2, required: true, numeric: true },
      { key: "away", label: "Away team", max: 20, required: true },
      { key: "awayScore", label: "Away score", max: 2, required: true, numeric: true },
      { key: "competition", label: "Competition", max: 40 },
      { key: "date", label: "Date", max: 20 },
    ],
    sample: {
      home: "North City",
      away: "East United",
      homeScore: "3",
      awayScore: "1",
      competition: "CONTINENTAL LEAGUE · MATCHWEEK 15",
      date: "SAT 5 DEC 2026",
    },
  },
  sf_breaking: {
    id: "sf_breaking",
    name: "SportFlux · Breaking news",
    version: "v1",
    component: SfBreaking,
    supportsImage: true,
    fields: [
      {
        key: "label",
        label: "Label",
        max: 12,
        kind: "select",
        options: ["BREAKING", "CONFIRMED", "DEVELOPING", "OFFICIAL"],
      },
      { key: "headline", label: "Headline", max: 110, required: true },
      { key: "sub", label: "Sub-line", max: 160 },
      { key: "date", label: "Date", max: 20 },
      { key: "source", label: "Source line", max: 60 },
    ],
    sample: {
      label: "BREAKING",
      headline: "Riverside Rovers appoint new head coach on three-year deal",
      sub: "The club confirmed the appointment this morning after a two-week search.",
      date: "SUN 6 DEC 2026",
      source: "Source: Riverside Rovers club statement",
    },
  },
  sf_transfer: {
    id: "sf_transfer",
    name: "SportFlux · Transfer",
    version: "v1",
    component: SfTransfer,
    supportsImage: true,
    fields: [
      { key: "status", label: "Status", max: 10, kind: "select", options: ["confirmed", "rumour"] },
      { key: "player", label: "Player", max: 28, required: true },
      { key: "fromClub", label: "From club", max: 20 },
      { key: "toClub", label: "To club", max: 20, required: true },
      { key: "detail", label: "Detail", max: 160 },
      { key: "source", label: "Source line", max: 60 },
    ],
    sample: {
      status: "confirmed",
      player: "A. Mensah",
      fromClub: "Harbor Athletic",
      toClub: "Riverside Rovers",
      detail: "Season-long loan confirmed by both clubs.",
      source: "Source: club statements",
    },
  },
  sf_matchday: {
    id: "sf_matchday",
    name: "SportFlux · Matchday",
    version: "v1",
    component: SfMatchday,
    supportsImage: false,
    fields: [
      { key: "home", label: "Home team", max: 20, required: true },
      { key: "away", label: "Away team", max: 20, required: true },
      { key: "competition", label: "Competition", max: 40 },
      { key: "kickoff", label: "Kickoff", max: 8, required: true },
      { key: "tz", label: "Time-zone line", max: 30 },
      { key: "date", label: "Date", max: 16 },
      { key: "venue", label: "Venue", max: 28 },
    ],
    sample: {
      home: "Westbrook FC",
      away: "Lakeside Town",
      competition: "CONTINENTAL LEAGUE",
      kickoff: "15:30",
      tz: "GMT · 09:30 CST",
      date: "SAT 12 DEC",
      venue: "Westbrook Park",
    },
  },
  sf_quote: {
    id: "sf_quote",
    name: "SportFlux · Quote",
    version: "v1",
    component: SfQuote,
    supportsImage: true,
    fields: [
      { key: "quote", label: "Quote", max: 170, required: true },
      { key: "speaker", label: "Who said it", max: 32, required: true },
      { key: "role", label: "Role", max: 50 },
      { key: "source", label: "Source line", max: 60 },
    ],
    sample: {
      quote: "We showed character tonight. The lads never stopped believing and the fans carried us home.",
      speaker: "J. Okafor",
      role: "Head coach, North City",
      source: "Source: post-match press conference",
    },
  },
  sf_stat: {
    id: "sf_stat",
    name: "SportFlux · Big stat",
    version: "v1",
    component: SfStat,
    supportsImage: false,
    fields: [
      { key: "subject", label: "Player or team", max: 32, required: true },
      { key: "stat", label: "Number", max: 7, required: true },
      { key: "statLabel", label: "What it counts", max: 40, required: true },
      { key: "context", label: "Context", max: 140 },
      { key: "source", label: "Source line", max: 60 },
    ],
    sample: {
      subject: "A. Mensah",
      stat: "21",
      statLabel: "Goals in all competitions",
      context: "The most by any player in the league this season, with five games still to play.",
      source: "Source: league statistics",
    },
  },
  sf_roundup: {
    id: "sf_roundup",
    name: "SportFlux · Results roundup",
    version: "v1",
    component: SfRoundup,
    supportsImage: false,
    fields: [
      {
        key: "title",
        label: "Title",
        max: 24,
        kind: "select",
        options: [
          "Full-time results",
          "Half-time scores",
          "Live scores",
          "Matchday previews",
          "Today's fixtures",
          "Upcoming fixtures",
        ],
      },
      { key: "competition", label: "Competition", max: 40 },
      { key: "date", label: "Date", max: 20 },
      ...Array.from({ length: ROUNDUP_SLOTS }, (_, i) => ({
        key: `g${i + 1}`,
        label: `Game ${i + 1} (Home 2-1 Away, or Home v Away 15:30 / SAT 15:30)`,
        max: 48,
        required: i < 2,
      })),
    ],
    sample: {
      title: "Full-time results",
      competition: "CONTINENTAL LEAGUE · MATCHWEEK 15",
      date: "SAT 5 DEC 2026",
      g1: "North City 3-1 East United",
      g2: "Westbrook FC 0-0 Lakeside Town",
      g3: "Harbor Athletic 2-2 Riverside Rovers",
      g4: "South Athletic 1-4 West Rovers",
      g5: "Kingsport 2-0 Millbrook",
      g6: "Ashford City 1-3 Northgate",
    },
  },
};

// SportFlux designs first (the default for new drafts), then the classic ones.
export const TEMPLATE_LIST = (Object.values(TEMPLATES) as TemplateDef[]).sort(
  (a, b) => Number(!a.id.startsWith("sf_")) - Number(!b.id.startsWith("sf_")),
);

export function TemplateRender({
  templateId,
  ratio,
  fields,
  imageUrl,
}: {
  templateId: TemplateId;
  ratio: Ratio;
  fields: Fields;
  imageUrl?: string;
}) {
  const def = TEMPLATES[templateId];
  if (!def) {
    const { w, h } = RATIO_SIZE[ratio];
    return (
      <div
        role="img"
        aria-label="Template not designed yet"
        className="flex items-center justify-center bg-gfx-paper font-display font-black text-gfx-grey-3"
        style={{ width: w, height: h, fontSize: 48 }}
      >
        TEMPLATE NOT DESIGNED YET
      </div>
    );
  }
  const C = def.component;
  return <C ratio={ratio} fields={fields} imageUrl={imageUrl} />;
}

/** Scales a native-size template to `width` CSS px for previews. */
export function ScaledTemplate({
  width,
  className,
  ...p
}: {
  width: number;
  className?: string;
  templateId: TemplateId;
  ratio: Ratio;
  fields: Fields;
  imageUrl?: string;
}) {
  const { w, h } = RATIO_SIZE[p.ratio];
  const k = width / w;
  return (
    <div className={cx("relative overflow-hidden", className)} style={{ width, height: Math.round(h * k) }}>
      <div style={{ transform: `scale(${k})`, transformOrigin: "top left", width: w, height: h }}>
        <TemplateRender {...p} />
      </div>
    </div>
  );
}

/** Required fields that are still empty or invalid, by label (checked before asking the server to render). */
export function missingFields(templateId: TemplateId, fields: Fields): string[] {
  const def = TEMPLATES[templateId];
  if (!def) return [];
  return def.fields
    .filter((f) => {
      const v = (fields[f.key] ?? "").trim();
      if (f.required && !v) return true;
      return !!v && !!f.numeric && !/^\d+$/.test(v);
    })
    .map((f) => (f.numeric && (fields[f.key] ?? "").trim() ? `${f.label} (a whole number)` : f.label));
}
