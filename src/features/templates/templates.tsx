// Branded graphic templates (spec §18). Each renders at exact pixel sizes per ratio and is
// reused scaled-down in previews. Fields come from structured data only.
import type { CSSProperties, ReactNode } from "react";
import { cx } from "@/lib/format";
import { useCardBrand } from "./brand";
import type { Ratio, TemplateId } from "@/types/domain";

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

function frame(ratio: Ratio) {
  const { w, h } = RATIO_SIZE[ratio];
  const landscape = w > h;
  // Scale relative to the 1080×1350 master; landscape gets a little more so type stays legible.
  const s = landscape ? h / 900 : Math.min(w / 1080, h / 1350);
  return { w, h, s, landscape };
}

const px = (n: number) => `${Math.round(n)}px`;

function Wordmark({ size, dark }: { size: number; dark?: boolean }) {
  const { name } = useCardBrand();
  return (
    <span
      className="flex items-center font-display font-extrabold"
      style={{ gap: px(size * 0.42), fontSize: px(size) }}
    >
      <svg width={size * 1.38} height={size * 1.38} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 4h7v16H4z" className={dark ? "fill-gfx-white" : "fill-gfx-ink"} />
        <path d="M14 4h6v7h-6z" className="fill-gfx-teal" />
      </svg>
      {name.toUpperCase()}
    </span>
  );
}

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

const ACCENT: Record<string, string> = {
  teal: "bg-gfx-teal",
  amber: "bg-gfx-amber",
  orange: "bg-gfx-orange",
};
const ACCENT_TEXT: Record<string, string> = {
  teal: "text-gfx-teal",
  amber: "text-gfx-amber",
  orange: "text-gfx-orange",
};

function Canvas({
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

// ─── Full-time result ────────────────────────────────────────────────────
export function FullTimeResult({ ratio, fields: f }: TemplateProps) {
  const { s, landscape } = frame(ratio);
  const accent = f.accent ?? "teal";
  const team = (n?: string) =>
    88 *
    s *
    stepDown(n, [
      [9, 0.86],
      [13, 0.74],
      [17, 0.62],
    ]);
  // Deviation from the source design: there the home score sits under the accent block and is
  // unreadable. The block is narrower and the score row stops short of it.
  const blockW = 220 * s;
  return (
    <Canvas
      ratio={ratio}
      label={`Full time: ${f.home} ${f.homeScore}, ${f.away} ${f.awayScore}, ${f.competition}`}
      className="flex flex-col justify-between bg-gfx-ink text-gfx-white"
      style={{ padding: `${px(96 * s)} ${px(88 * s)} ${px(88 * s)}` }}
    >
      <div
        className={cx("absolute right-0 top-0", ACCENT[accent])}
        style={{ width: px(blockW), height: px((landscape ? 0.62 : 0.46) * RATIO_SIZE[ratio].h) }}
      />
      <div
        className="absolute right-0 bg-gfx-white"
        style={{
          top: px((landscape ? 0.62 : 0.46) * RATIO_SIZE[ratio].h + 20 * s),
          width: px(180 * s),
          height: px(180 * s),
        }}
      />
      <div className="relative flex flex-col" style={{ gap: px(28 * s) }}>
        <span
          className="self-start bg-gfx-white font-black text-gfx-ink"
          style={{ padding: `${px(14 * s)} ${px(22 * s)}`, fontSize: px(34 * s), letterSpacing: "0.14em" }}
        >
          FULL TIME
        </span>
        <span
          className="font-body font-semibold text-gfx-grey-1"
          style={{ fontSize: px(30 * s), letterSpacing: "0.08em" }}
        >
          {f.competition}
        </span>
      </div>
      <div
        className="relative flex flex-col"
        style={{ gap: px(36 * s), maxWidth: px(RATIO_SIZE[ratio].w - 88 * s - blockW - 56 * s) }}
      >
        {[
          { name: f.home, score: f.homeScore, lead: true },
          { name: f.away, score: f.awayScore, lead: false },
        ].map((t, i) => (
          <div key={i} className="contents">
            {i === 1 && <div className="bg-gfx-grey-3" style={{ height: px(4 * s) }} />}
            <div className="flex items-center justify-between" style={{ gap: px(32 * s) }}>
              <span className="flex items-center" style={{ gap: px(24 * s) }}>
                {f.crests === "on" && <Crest name={t.name ?? ""} size={96 * s} dark />}
                <span
                  className={cx("font-black uppercase", !t.lead && "text-gfx-grey-1")}
                  style={{ fontSize: px(team(t.name)), lineHeight: 0.95, letterSpacing: "-0.02em" }}
                >
                  {t.name}
                </span>
              </span>
              <span
                className={cx("tabular font-black", t.lead ? ACCENT_TEXT[accent] : "text-gfx-grey-1")}
                style={{ fontSize: px(200 * s), lineHeight: 0.85 }}
              >
                {t.score}
              </span>
            </div>
          </div>
        ))}
      </div>
      <div className="relative flex items-end justify-between font-body">
        <span
          className="font-semibold text-gfx-grey-2"
          style={{ fontSize: px(28 * s), letterSpacing: "0.06em" }}
        >
          {f.date}
        </span>
        <Wordmark size={32 * s} dark />
      </div>
    </Canvas>
  );
}

// ─── Breaking / confirmed / developing / official ────────────────────────
export function BreakingNews({ ratio, fields: f, imageUrl }: TemplateProps) {
  const { s, landscape } = frame(ratio);
  const accent = f.label === "DEVELOPING" ? "amber" : f.label === "BREAKING" ? "orange" : "teal";
  const headSize =
    (imageUrl ? 88 : 104) *
    s *
    stepDown(f.headline, [
      [48, 0.86],
      [70, 0.74],
      [95, 0.62],
      [120, 0.54],
    ]);
  return (
    <Canvas
      ratio={ratio}
      label={`${f.label}: ${f.headline}`}
      className="flex flex-col justify-between bg-gfx-paper text-gfx-ink"
      style={{ padding: px(88 * s) }}
    >
      <div className="absolute left-0 top-0 h-full bg-gfx-ink" style={{ width: px(64 * s) }} />
      <div
        className={cx("absolute top-0", ACCENT[accent])}
        style={{ left: px(64 * s), width: px(64 * s), height: px(260 * s) }}
      />
      <div className="relative flex items-center justify-between" style={{ paddingLeft: px(72 * s) }}>
        <span
          className={cx("flex items-center font-black text-gfx-ink", ACCENT[accent])}
          style={{
            gap: px(16 * s),
            padding: `${px(16 * s)} ${px(24 * s)}`,
            fontSize: px(36 * s),
            letterSpacing: "0.14em",
          }}
        >
          <span
            className={cx("bg-gfx-ink", f.label === "DEVELOPING" && "rounded-[3px]")}
            style={{ width: px(18 * s), height: px(18 * s) }}
          />
          {f.label}
        </span>
        <span className="font-body font-semibold text-gfx-text-2" style={{ fontSize: px(28 * s) }}>
          {f.date}
        </span>
      </div>
      <div
        className={cx("relative flex", landscape && imageUrl ? "flex-row items-center" : "flex-col")}
        style={{ gap: px(40 * s), paddingLeft: px(72 * s) }}
      >
        {imageUrl && (
          <img
            src={imageUrl}
            alt=""
            className="object-cover"
            style={
              landscape ? { width: px(360 * s), height: px(360 * s) } : { width: "100%", height: px(340 * s) }
            }
          />
        )}
        <div className="flex flex-col" style={{ gap: px(40 * s) }}>
          <span
            className="block font-black"
            style={{ fontSize: px(headSize), lineHeight: 0.98, letterSpacing: "-0.025em" }}
          >
            {f.headline}
          </span>
          {f.sub && (
            <span
              className="block font-body font-medium text-gfx-text-2"
              style={{
                fontSize: px(
                  38 *
                    s *
                    stepDown(f.sub, [
                      [90, 0.82],
                      [140, 0.7],
                    ]),
                ),
                lineHeight: 1.35,
                maxWidth: px(800 * s * (landscape ? 1.4 : 1)),
              }}
            >
              {f.sub}
            </span>
          )}
        </div>
      </div>
      <div
        className="relative flex items-center justify-between border-gfx-ink"
        style={{ paddingLeft: px(72 * s), borderTopWidth: px(4 * s), paddingTop: px(32 * s) }}
      >
        <span className="font-body font-semibold text-gfx-text-2" style={{ fontSize: px(26 * s) }}>
          {f.source}
        </span>
        <Wordmark size={32 * s} />
      </div>
    </Canvas>
  );
}

// ─── Transfer update ─────────────────────────────────────────────────────
export function TransferUpdate({ ratio, fields: f, imageUrl }: TemplateProps) {
  const { s } = frame(ratio);
  const rumour = f.status === "rumour";
  return (
    <Canvas
      ratio={ratio}
      label={`Transfer update, ${rumour ? "UNCONFIRMED" : "CONFIRMED"}: ${f.player}, ${f.fromClub} to ${f.toClub}`}
      className="flex flex-col justify-between bg-gfx-ink text-gfx-white"
      style={{ padding: px(80 * s) }}
    >
      <div className="flex items-center justify-between">
        <span
          className="font-extrabold text-gfx-grey-1"
          style={{ fontSize: px(30 * s), letterSpacing: "0.16em" }}
        >
          TRANSFER UPDATE
        </span>
        <span
          className={cx("flex items-center font-black text-gfx-ink", rumour ? "bg-gfx-amber" : "bg-gfx-teal")}
          style={{
            gap: px(12 * s),
            padding: `${px(12 * s)} ${px(20 * s)}`,
            fontSize: px(28 * s),
            letterSpacing: "0.1em",
          }}
        >
          <span
            className={cx("bg-gfx-ink", rumour ? "rounded-[2px]" : "rounded-full")}
            style={{ width: px(14 * s), height: px(14 * s) }}
          />
          {rumour ? "UNCONFIRMED" : "CONFIRMED"}
        </span>
      </div>
      <div className="flex items-end" style={{ gap: px(40 * s) }}>
        <div className="flex min-w-0 flex-1 flex-col" style={{ gap: px(28 * s) }}>
          <span
            className="block font-black uppercase"
            style={{
              fontSize: px(
                120 *
                  s *
                  stepDown(f.player, [
                    [12, 0.8],
                    [18, 0.66],
                    [24, 0.56],
                  ]),
              ),
              lineHeight: 0.92,
              letterSpacing: "-0.025em",
            }}
          >
            {f.player}
          </span>
          <div
            className="flex flex-wrap items-center font-extrabold"
            style={{
              gap: px(28 * s),
              fontSize: px(
                48 *
                  s *
                  stepDown(`${f.fromClub}${f.toClub}`, [
                    [30, 0.82],
                    [40, 0.7],
                  ]),
              ),
            }}
          >
            <span className="text-gfx-grey-1">{f.fromClub}</span>
            <svg width={72 * s} height={40 * s} viewBox="0 0 72 40" aria-hidden="true">
              <path d="M2 20h62M48 4l16 16-16 16" fill="none" className="stroke-gfx-teal" strokeWidth="6" />
            </svg>
            <span>{f.toClub}</span>
          </div>
          {f.detail && (
            <span
              className="block font-body font-medium text-gfx-grey-1"
              style={{
                fontSize: px(
                  32 *
                    s *
                    stepDown(f.detail, [
                      [90, 0.82],
                      [140, 0.7],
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
        {imageUrl && (
          <img
            src={imageUrl}
            alt=""
            className="shrink-0 object-cover"
            style={{ width: px(300 * s), height: px(360 * s) }}
          />
        )}
      </div>
      <div
        className="flex items-center justify-between border-gfx-grey-3"
        style={{ borderTopWidth: px(4 * s), paddingTop: px(28 * s) }}
      >
        <span className="font-body font-semibold text-gfx-grey-2" style={{ fontSize: px(24 * s) }}>
          {f.source}
        </span>
        <Wordmark size={28 * s} dark />
      </div>
    </Canvas>
  );
}

// ─── Match preview ───────────────────────────────────────────────────────
export function MatchPreview({ ratio, fields: f }: TemplateProps) {
  const { w, h } = RATIO_SIZE[ratio];
  const landscape = w > h;
  const s = landscape ? h / 675 : w / 1200 + 0.12;
  const team = (n?: string) =>
    84 *
    s *
    stepDown(n, [
      [13, 0.84],
      [17, 0.72],
      [22, 0.6],
    ]);
  const info = [
    { k: "KICKOFF", v: f.kickoff, sub: f.tz, big: true },
    { k: "DATE", v: f.date },
    { k: "VENUE", v: f.venue },
  ];
  return (
    <Canvas
      ratio={ratio}
      label={`Match preview: ${f.home} versus ${f.away}, ${f.kickoff} ${f.tz ?? ""}, ${f.venue}`}
      className={cx("bg-gfx-paper text-gfx-ink", landscape ? "grid" : "flex flex-col")}
      style={landscape ? { gridTemplateColumns: `minmax(0,1fr) ${px(360 * s)}` } : undefined}
    >
      <div
        className="flex flex-1 flex-col justify-between"
        style={{ padding: `${px(56 * s)} ${px(64 * s)}` }}
      >
        <div className="flex flex-wrap items-center" style={{ gap: px(14 * s) }}>
          <span
            className="bg-gfx-ink font-black text-gfx-white"
            style={{ padding: `${px(10 * s)} ${px(16 * s)}`, fontSize: px(22 * s), letterSpacing: "0.14em" }}
          >
            MATCH PREVIEW
          </span>
          <span
            className="font-body font-semibold text-gfx-text-2"
            style={{ fontSize: px(20 * s), letterSpacing: "0.04em" }}
          >
            {f.competition}
          </span>
        </div>
        <div className="flex flex-col" style={{ gap: px(8 * s) }}>
          {[f.home, "VS", f.away].map((t, i) =>
            i === 1 ? (
              <span key={i} className="font-extrabold text-gfx-teal-dark" style={{ fontSize: px(32 * s) }}>
                VS
              </span>
            ) : (
              <span key={i} className="flex items-center" style={{ gap: px(20 * s) }}>
                {f.crests === "on" && <Crest name={t ?? ""} size={76 * s} />}
                <span
                  className="font-black uppercase"
                  style={{ fontSize: px(team(t)), lineHeight: 0.95, letterSpacing: "-0.02em" }}
                >
                  {t}
                </span>
              </span>
            ),
          )}
        </div>
        <Wordmark size={22 * s} />
      </div>
      <div
        className={cx(
          "relative flex bg-gfx-ink text-gfx-white",
          landscape ? "flex-col justify-center" : "flex-row flex-wrap items-end justify-between",
        )}
        style={{
          padding: landscape ? `${px(56 * s)} ${px(44 * s)}` : `${px(56 * s)} ${px(64 * s)}`,
          gap: px(36 * s),
        }}
      >
        <div className="absolute left-0 top-0 w-full bg-gfx-teal" style={{ height: px(16 * s) }} />
        {info.map((x) => (
          <div key={x.k} className="flex flex-col" style={{ gap: px(6 * s) }}>
            <span
              className="font-body font-semibold text-gfx-grey-2"
              style={{ fontSize: px(16 * s), letterSpacing: "0.12em" }}
            >
              {x.k}
            </span>
            <span
              className={cx("font-black", x.big && "tabular")}
              style={{
                fontSize: px((x.big ? 64 : x.k === "DATE" ? 32 : 28) * s),
                lineHeight: x.big ? 1 : 1.15,
              }}
            >
              {x.v}
            </span>
            {x.sub && (
              <span className="font-body font-semibold text-gfx-grey-1" style={{ fontSize: px(20 * s) }}>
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
    name: "Full-time result",
    version: "v3",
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
    name: "Breaking / confirmed news",
    version: "v2",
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
    name: "Transfer update",
    version: "v2",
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
    name: "Match preview",
    version: "v1",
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
};

export const TEMPLATE_LIST = Object.values(TEMPLATES) as TemplateDef[];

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
