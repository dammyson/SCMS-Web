// SportFlux theme: deep stadium navy, signal red and white, heavy italic type, floodlight glow and
// red swooshes, taken from the brand's own logo and banner artwork. Colours are fixed theme tokens
// (--sf-*), so these designs keep their look whatever Brand Settings colours are saved; the wordmark
// still uses the saved brand name.
import { useId, type CSSProperties, type ReactNode } from "react";
import { cx } from "@/lib/format";
import { Canvas, Crest, Grain, frame, px, stepDown, type TemplateProps } from "./base";
import { useCardBrand } from "./brand";

const BADGE = "/brand/sportflux-badge.jpg";
const RED = "var(--sf-red)";
const WHITE = "var(--sf-white)";
const LIGHT = "var(--sf-light)";
const NAVY = "var(--sf-navy)";
const DEEP = "var(--sf-navy-deep)";
const tint = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, transparent)`;

// ─── Shared pieces ───────────────────────────────────────────────────────

/** Night-stadium backdrop: navy vault, floodlight banks, haze and a pitch fading in at the foot. */
function Stadium({ w, h, s, pitch = true }: { w: number; h: number; s: number; pitch?: boolean }) {
  const id = `sf${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const bank = (cx0: number, cy0: number, flip: boolean) =>
    Array.from({ length: 10 }, (_, i) => {
      const col = i % 5;
      const row = Math.floor(i / 5);
      return {
        x: cx0 + (flip ? -1 : 1) * (col * 26 * s + row * 12 * s),
        y: cy0 + row * 22 * s + col * 7 * s,
      };
    });
  const lights = [...bank(w * 0.05, h * 0.035, false), ...bank(w * 0.95, h * 0.035, true)];
  return (
    <>
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 90% 70% at 50% 18%, var(--sf-blue) 0%, ${NAVY} 42%, ${DEEP} 100%)`,
        }}
      />
      {/* Floodlight beams */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 55% 45% at 6% 0%, ${tint(LIGHT, 38)} 0%, transparent 70%), radial-gradient(ellipse 55% 45% at 94% 0%, ${tint(LIGHT, 38)} 0%, transparent 70%)`,
        }}
      />
      <svg aria-hidden="true" className="absolute inset-0" width={w} height={h}>
        <defs>
          <filter id={`${id}b`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation={9 * s} />
          </filter>
        </defs>
        <g filter={`url(#${id}b)`} fill={LIGHT} opacity={0.9}>
          {lights.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={11 * s} />
          ))}
        </g>
        <g fill={WHITE}>
          {lights.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={4.5 * s} />
          ))}
        </g>
      </svg>
      {pitch && (
        <>
          {/* Crowd haze line, then the pitch */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0"
            style={{
              top: px(h * 0.76),
              height: px(h * 0.05),
              background: `linear-gradient(to bottom, transparent, ${tint(LIGHT, 14)}, transparent)`,
            }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0"
            style={{
              height: px(h * 0.22),
              background: `repeating-linear-gradient(90deg, ${tint(WHITE, 4)} 0 ${px(w / 12)}, transparent ${px(w / 12)} ${px(w / 6)}), linear-gradient(to bottom, transparent 0%, ${tint("var(--sf-pitch)", 85)} 100%)`,
              maskImage: "linear-gradient(to bottom, transparent, black 60%)",
              WebkitMaskImage: "linear-gradient(to bottom, transparent, black 60%)",
            }}
          />
        </>
      )}
      <Grain w={w} h={h} opacity={0.07} />
    </>
  );
}

/** The banner's red corner sweeps. */
function CornerSweeps({ w, h, s, right = true }: { w: number; h: number; s: number; right?: boolean }) {
  const id = `sw${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const t = 22 * s;
  return (
    <svg aria-hidden="true" className="absolute inset-0" width={w} height={h}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={RED} />
          <stop offset="1" stopColor="var(--sf-red-dark)" />
        </linearGradient>
      </defs>
      <path
        d={`M0 ${h * 0.88} Q ${w * 0.14} ${h * 0.95} ${w * 0.34} ${h} L0 ${h} Z`}
        fill={`url(#${id})`}
        opacity={0.95}
      />
      <path
        d={`M0 ${h * 0.85} Q ${w * 0.17} ${h * 0.93} ${w * 0.42} ${h}`}
        fill="none"
        stroke={RED}
        strokeWidth={t * 0.22}
        opacity={0.7}
      />
      {right && (
        <>
          <path
            d={`M${w} ${h * 0.9} Q ${w * 0.88} ${h * 0.96} ${w * 0.72} ${h} L${w} ${h} Z`}
            fill={`url(#${id})`}
            opacity={0.95}
          />
          <path
            d={`M${w} ${h * 0.87} Q ${w * 0.85} ${h * 0.94} ${w * 0.64} ${h}`}
            fill="none"
            stroke={RED}
            strokeWidth={t * 0.22}
            opacity={0.7}
          />
        </>
      )}
    </svg>
  );
}

/** Tapered red brush stroke, as under the logo lettering. */
function Underline({ width, s, style }: { width: number; s: number; style?: CSSProperties }) {
  const hgt = 22 * s;
  return (
    <svg aria-hidden="true" width={width} height={hgt} style={{ display: "block", flexShrink: 0, ...style }}>
      <path
        d={`M0 ${hgt} Q ${width * 0.5} ${hgt * 0.05} ${width} 0 Q ${width * 0.55} ${hgt * 0.55} 0 ${hgt} Z`}
        fill={RED}
      />
    </svg>
  );
}

/** Logo badge + two-tone wordmark ("Sport" white, "Flux" red, split at the last capital). */
function Brand({ size, badge = true }: { size: number; badge?: boolean }) {
  const { name } = useCardBrand();
  const m = /^(.+?)([A-Z][^A-Z\s]*)$/.exec(name);
  const [first, last] = m && m[1]!.trim() ? [m[1]!, m[2]!] : [name, ""];
  return (
    <span className="flex shrink-0 items-center whitespace-nowrap" style={{ gap: px(size * 0.4) }}>
      {badge && (
        <img
          src={BADGE}
          alt=""
          width={size * 1.9}
          height={size * 1.9}
          style={{
            width: px(size * 1.9),
            height: px(size * 1.9),
            borderRadius: "999px",
            objectFit: "cover",
            boxShadow: `0 0 ${px(size * 0.6)} ${tint(RED, 45)}`,
          }}
        />
      )}
      <span
        className="font-black italic"
        style={{ fontSize: px(size), letterSpacing: "-0.02em", lineHeight: 1, color: WHITE }}
      >
        {first}
        {last && <span style={{ color: RED }}>{last}</span>}
      </span>
    </span>
  );
}

/** Slanted red label. */
function Flag({
  children,
  size,
  outline,
  pulse,
}: {
  children: ReactNode;
  size: number;
  outline?: boolean;
  pulse?: boolean;
}) {
  return (
    <span
      className="inline-flex items-center self-start font-black italic uppercase"
      style={{
        background: outline ? "transparent" : RED,
        border: outline ? `${px(size * 0.1)} solid ${WHITE}` : undefined,
        color: WHITE,
        transform: "skewX(-14deg)",
        padding: `${px(size * 0.34)} ${px(size * 0.75)}`,
        fontSize: px(size),
        letterSpacing: "0.1em",
        lineHeight: 1,
        gap: px(size * 0.5),
        boxShadow: outline ? undefined : `0 ${px(size * 0.3)} ${px(size * 1.2)} ${tint(RED, 40)}`,
      }}
    >
      {pulse && (
        <span
          style={{
            width: px(size * 0.45),
            height: px(size * 0.45),
            borderRadius: "999px",
            background: WHITE,
            boxShadow: `0 0 0 ${px(size * 0.16)} ${tint(WHITE, 35)}`,
            transform: "skewX(14deg)",
          }}
        />
      )}
      <span style={{ transform: "skewX(14deg)", display: "inline-block" }}>{children}</span>
    </span>
  );
}

const Meta = ({ children, size, style }: { children: ReactNode; size: number; style?: CSSProperties }) => (
  <span
    className="whitespace-nowrap font-body font-bold uppercase"
    style={{ fontSize: px(size), letterSpacing: "0.16em", color: LIGHT, ...style }}
  >
    {children}
  </span>
);

/** Rights-cleared photo with the navy fade into the card. */
function Photo({ url, box, fade }: { url: string; box: CSSProperties; fade: "bottom" | "right" | "left" }) {
  const to = fade === "bottom" ? "to bottom" : fade === "right" ? "to right" : "to left";
  return (
    <div aria-hidden="true" className="absolute overflow-hidden" style={box}>
      <img
        src={url}
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
        style={{ filter: "contrast(1.1) saturate(1.05)" }}
      />
      <div className="absolute inset-0" style={{ background: tint(NAVY, 22), mixBlendMode: "multiply" }} />
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(${to}, transparent 40%, ${DEEP} 100%)` }}
      />
    </div>
  );
}

/** Splits the last word off so it can be set in red ("A. MENSAH" → "A." + "MENSAH"). */
function splitLast(text: string): [string, string] {
  const t = text.trim();
  const i = t.lastIndexOf(" ");
  return i > 0 ? [t.slice(0, i), t.slice(i + 1)] : ["", t];
}

// ─── 1. Full time ────────────────────────────────────────────────────────
export function SfResult({ ratio, fields: f }: TemplateProps) {
  const { w, h, s, landscape } = frame(ratio);
  const hs = Number(f.homeScore);
  const as = Number(f.awayScore);
  const pad = 70 * s;
  const rows = [
    { name: f.home ?? "", score: f.homeScore ?? "", win: hs > as },
    { name: f.away ?? "", score: f.awayScore ?? "", win: as > hs },
  ];
  const nameSize =
    66 *
    s *
    stepDown(f.home && f.away ? (f.home.length > f.away.length ? f.home : f.away) : "", [
      [12, 0.85],
      [16, 0.72],
    ]);
  return (
    <Canvas
      ratio={ratio}
      label={`Full time: ${f.home} ${f.homeScore}, ${f.away} ${f.awayScore}`}
      className="flex flex-col"
      style={{ padding: px(pad), gap: px((landscape ? 22 : 44) * s), color: WHITE }}
    >
      <Stadium w={w} h={h} s={s} />
      <CornerSweeps w={w} h={h} s={s} />

      <div className="relative flex items-center justify-between" style={{ gap: px(24 * s) }}>
        <Brand size={40 * s} />
        {f.date && <Meta size={24 * s}>{f.date}</Meta>}
      </div>

      <div
        className="relative flex flex-col items-center"
        style={{ gap: px(16 * s), marginTop: px((landscape ? 0 : 40) * s) }}
      >
        <span
          className="font-black italic uppercase"
          style={{ fontSize: px((landscape ? 96 : 128) * s), lineHeight: 0.9, letterSpacing: "-0.03em" }}
        >
          Full <span style={{ color: RED }}>time</span>
        </span>
        <Underline width={(landscape ? 380 : 460) * s} s={s} />
        {f.competition && (
          <Meta size={24 * s} style={{ marginTop: px(6 * s) }}>
            {f.competition}
          </Meta>
        )}
      </div>

      <div className="relative flex flex-1 flex-col justify-center" style={{ gap: px(18 * s) }}>
        {rows.map((r) => (
          <div
            key={r.name || r.score}
            className="flex items-center"
            style={{
              height: px((landscape ? 104 : 168) * s),
              background: `linear-gradient(90deg, ${tint(DEEP, 88)} 0%, ${tint(NAVY, 70)} 100%)`,
              borderLeft: `${px(12 * s)} solid ${r.win ? RED : tint(WHITE, 25)}`,
              boxShadow: `0 ${px(14 * s)} ${px(40 * s)} ${tint(DEEP, 60)}`,
              transform: "skewX(-6deg)",
              paddingLeft: px(34 * s),
              gap: px(28 * s),
            }}
          >
            <span style={{ transform: "skewX(6deg)", display: "flex" }}>
              <Crest name={r.name} size={(landscape ? 74 : 100) * s} dark />
            </span>
            <span
              className="min-w-0 flex-1 truncate font-black italic uppercase"
              style={{
                fontSize: px(nameSize * (landscape ? 0.8 : 1)),
                letterSpacing: "-0.01em",
                transform: "skewX(6deg)",
                opacity: r.win || hs === as ? 1 : 0.78,
              }}
            >
              {r.name}
            </span>
            <span
              className="flex h-full items-center justify-center font-black italic"
              style={{
                width: px((landscape ? 150 : 200) * s),
                background: r.win ? RED : tint(WHITE, 8),
                fontSize: px((landscape ? 96 : 132) * s),
                lineHeight: 1,
              }}
            >
              <span style={{ transform: "skewX(6deg)" }}>{r.score}</span>
            </span>
          </div>
        ))}
      </div>
      {!landscape && <div style={{ height: px(h * 0.1) }} />}
    </Canvas>
  );
}

// ─── 2. Breaking news ────────────────────────────────────────────────────
export function SfBreaking({ ratio, fields: f, imageUrl }: TemplateProps) {
  const { w, h, s, landscape } = frame(ratio);
  const photo = !!imageUrl;
  const pad = 70 * s;
  const head =
    (photo ? 84 : 104) *
    s *
    (landscape ? 0.92 : 1) *
    stepDown(f.headline, [
      [40, 0.88],
      [60, 0.76],
      [80, 0.66],
      [100, 0.58],
    ]);
  const photoBox: CSSProperties = landscape
    ? { right: 0, top: 0, width: px(w * 0.5), height: px(h) }
    : { left: 0, top: 0, width: px(w), height: px(h * 0.56) };
  const label = f.label === "BREAKING" ? "Breaking news" : (f.label ?? "News");
  return (
    <Canvas
      ratio={ratio}
      label={`${f.label}: ${f.headline}`}
      className="flex flex-col justify-between"
      style={{
        padding: landscape && photo ? `${px(pad)} ${px(w * 0.5)} ${px(pad)} ${px(pad)}` : px(pad),
        color: WHITE,
      }}
    >
      <Stadium w={w} h={h} s={s} pitch={!photo} />
      {photo ? (
        <Photo url={imageUrl} box={photoBox} fade={landscape ? "left" : "bottom"} />
      ) : (
        <span
          aria-hidden="true"
          className="absolute whitespace-nowrap font-black italic uppercase"
          style={{
            right: px(-40 * s),
            top: px(h * 0.16),
            fontSize: px(360 * s),
            lineHeight: 0.8,
            color: "transparent",
            WebkitTextStroke: `${px(3 * s)} ${WHITE}`,
            opacity: 0.08,
          }}
        >
          {f.label ?? "NEWS"}
        </span>
      )}
      <CornerSweeps w={w} h={h} s={s} right={!photo || !landscape} />

      <div className="relative flex items-center justify-between" style={{ gap: px(24 * s) }}>
        <Brand size={38 * s} />
        {f.date && !(landscape && photo) && <Meta size={22 * s}>{f.date}</Meta>}
      </div>

      <div
        className="relative flex flex-col"
        style={{ gap: px(28 * s), marginTop: photo && !landscape ? px(h * 0.3) : 0 }}
      >
        <Flag size={34 * s} pulse={f.label === "BREAKING" || f.label === "DEVELOPING"}>
          {label}
        </Flag>
        <span
          className="block font-black italic uppercase"
          style={{
            fontSize: px(head),
            lineHeight: 0.98,
            letterSpacing: "-0.02em",
            textWrap: "balance",
            textShadow: `0 ${px(6 * s)} ${px(30 * s)} ${tint(DEEP, 80)}`,
          }}
        >
          {f.headline}
        </span>
        <Underline width={300 * s} s={s} />
        {f.sub && (
          <span
            className="block font-body font-medium"
            style={{
              fontSize: px(
                32 *
                  s *
                  stepDown(f.sub, [
                    [100, 0.86],
                    [140, 0.76],
                  ]),
              ),
              lineHeight: 1.4,
              color: LIGHT,
              maxWidth: px(860 * s),
            }}
          >
            {f.sub}
          </span>
        )}
      </div>

      <div
        className="relative flex items-end justify-between"
        style={{ gap: px(24 * s), minHeight: px(40 * s) }}
      >
        <span
          className="font-body font-semibold"
          style={{ fontSize: px(22 * s), color: LIGHT, opacity: 0.85 }}
        >
          {f.source}
        </span>
      </div>
    </Canvas>
  );
}

// ─── 3. Transfer ─────────────────────────────────────────────────────────
export function SfTransfer({ ratio, fields: f, imageUrl }: TemplateProps) {
  const { w, h, s, landscape } = frame(ratio);
  const rumour = f.status === "rumour";
  const photo = !!imageUrl;
  const pad = 70 * s;
  const [first, last] = splitLast(f.player ?? "");
  const nameSize =
    (landscape ? 104 : 132) *
    s *
    stepDown(f.player, [
      [12, 0.86],
      [18, 0.72],
      [24, 0.6],
    ]) *
    (photo && !landscape ? 0.9 : 1);
  const club = (name: string | undefined, label: string) => (
    <div className="flex min-w-0 flex-1 items-center" style={{ gap: px(20 * s) }}>
      <Crest name={name || "?"} size={84 * s} dark />
      <span className="flex min-w-0 flex-col" style={{ gap: px(6 * s) }}>
        <Meta size={18 * s} style={{ color: tint(LIGHT, 75) }}>
          {label}
        </Meta>
        <span
          className="line-clamp-2 font-black italic uppercase"
          style={{ fontSize: px(34 * s * stepDown(name, [[14, 0.86]])), lineHeight: 1.05 }}
        >
          {name || "—"}
        </span>
      </span>
    </div>
  );
  return (
    <Canvas
      ratio={ratio}
      label={`${rumour ? "Transfer rumour" : "Done deal"}: ${f.player} from ${f.fromClub} to ${f.toClub}`}
      className="flex flex-col justify-between"
      style={{
        padding: landscape && photo ? `${px(pad)} ${px(w * 0.42)} ${px(pad)} ${px(pad)}` : px(pad),
        color: WHITE,
      }}
    >
      <Stadium w={w} h={h} s={s} pitch={!photo} />
      {photo && (
        <Photo
          url={imageUrl}
          box={
            landscape
              ? { right: 0, top: 0, width: px(w * 0.42), height: px(h) }
              : { left: 0, top: 0, width: px(w), height: px(h * 0.5) }
          }
          fade={landscape ? "left" : "bottom"}
        />
      )}
      <CornerSweeps w={w} h={h} s={s} right={!(landscape && photo)} />

      <div className="relative flex items-center justify-between" style={{ gap: px(24 * s) }}>
        <Flag size={32 * s} outline={rumour}>
          {rumour ? "Transfer rumour" : "Done deal"}
        </Flag>
        {!(landscape && photo) && <Brand size={34 * s} />}
      </div>

      <div
        className="relative flex flex-col"
        style={{ gap: px(26 * s), marginTop: photo && !landscape ? px(h * 0.26) : 0 }}
      >
        <span
          className="block font-black italic uppercase"
          style={{
            fontSize: px(nameSize),
            lineHeight: 0.92,
            letterSpacing: "-0.03em",
            textShadow: `0 ${px(6 * s)} ${px(30 * s)} ${tint(DEEP, 80)}`,
          }}
        >
          {first && <span className="block">{first}</span>}
          <span className="block" style={{ color: RED }}>
            {last}
          </span>
        </span>
        <div
          className="flex items-center"
          style={{
            gap: px(22 * s),
            padding: px(24 * s),
            background: tint(DEEP, 80),
            borderTop: `${px(4 * s)} solid ${RED}`,
          }}
        >
          {club(f.fromClub, "From")}
          <svg
            aria-hidden="true"
            width={70 * s}
            height={40 * s}
            viewBox="0 0 70 40"
            style={{ flexShrink: 0 }}
          >
            {[0, 22, 44].map((x, i) => (
              <path
                key={x}
                d={`M${x} 4 L${x + 18} 20 L${x} 36`}
                fill="none"
                stroke={RED}
                strokeWidth={7}
                opacity={0.45 + i * 0.27}
              />
            ))}
          </svg>
          {club(f.toClub, "To")}
        </div>
        {f.detail && (
          <span
            className="block font-body font-medium"
            style={{
              fontSize: px(30 * s * stepDown(f.detail, [[110, 0.84]])),
              lineHeight: 1.4,
              color: LIGHT,
            }}
          >
            {f.detail}
          </span>
        )}
      </div>

      <div className="relative flex items-end justify-between" style={{ gap: px(24 * s) }}>
        <span
          className="font-body font-semibold"
          style={{ fontSize: px(22 * s), color: LIGHT, opacity: 0.85 }}
        >
          {f.source}
        </span>
        {landscape && photo && <Brand size={28 * s} />}
      </div>
    </Canvas>
  );
}

// ─── 4. Matchday preview ─────────────────────────────────────────────────
export function SfMatchday({ ratio, fields: f }: TemplateProps) {
  const { w, h, s, landscape } = frame(ratio);
  const pad = 70 * s;
  const crest = (landscape ? 150 : 210) * s;
  const team = (name: string | undefined) => (
    <div className="flex min-w-0 flex-1 flex-col items-center" style={{ gap: px(22 * s) }}>
      <span
        style={{
          padding: px(14 * s),
          borderRadius: "999px",
          background: tint(DEEP, 70),
          boxShadow: `0 0 0 ${px(4 * s)} ${tint(WHITE, 14)}, 0 ${px(20 * s)} ${px(60 * s)} ${tint(DEEP, 80)}`,
          display: "flex",
        }}
      >
        <span style={{ borderRadius: "999px", overflow: "hidden", display: "flex" }}>
          <Crest name={name || "?"} size={crest} dark />
        </span>
      </span>
      <span
        className="max-w-full text-center font-black italic uppercase"
        style={{
          fontSize: px(
            46 *
              s *
              stepDown(name, [
                [12, 0.84],
                [16, 0.72],
              ]),
          ),
          lineHeight: 1.05,
        }}
      >
        {name}
      </span>
    </div>
  );
  return (
    <Canvas
      ratio={ratio}
      label={`Matchday: ${f.home} v ${f.away}, ${f.date ?? ""} ${f.kickoff ?? ""}`}
      className="flex flex-col justify-between"
      style={{ padding: px(pad), color: WHITE }}
    >
      <Stadium w={w} h={h} s={s} />
      <CornerSweeps w={w} h={h} s={s} />

      <div className="relative flex items-center justify-between" style={{ gap: px(24 * s) }}>
        <Brand size={38 * s} />
        {f.competition && <Meta size={22 * s}>{f.competition}</Meta>}
      </div>

      <div className="relative flex flex-col items-center" style={{ gap: px(10 * s) }}>
        <span
          className="font-black italic uppercase"
          style={{ fontSize: px((landscape ? 100 : 150) * s), lineHeight: 0.88, letterSpacing: "-0.03em" }}
        >
          Match<span style={{ color: RED }}>day</span>
        </span>
        <Underline width={(landscape ? 360 : 520) * s} s={s} />
      </div>

      <div className="relative flex items-center" style={{ gap: px(20 * s) }}>
        {team(f.home)}
        <span
          className="flex shrink-0 items-center justify-center font-black italic"
          style={{
            width: px(112 * s),
            height: px(112 * s),
            borderRadius: "999px",
            background: RED,
            boxShadow: `0 0 0 ${px(6 * s)} ${WHITE}, 0 0 ${px(60 * s)} ${tint(RED, 70)}`,
            fontSize: px(46 * s),
            marginBottom: px(60 * s),
          }}
        >
          VS
        </span>
        {team(f.away)}
      </div>

      <div
        className="relative flex flex-col items-center"
        style={{ gap: px(10 * s), marginBottom: px((landscape ? 0 : 60) * s) }}
      >
        <div className="flex items-center" style={{ gap: px(26 * s) }}>
          {f.date && <Meta size={28 * s}>{f.date}</Meta>}
          {f.date && <span style={{ width: px(4 * s), height: px(40 * s), background: RED }} />}
          <span className="tabular font-black italic" style={{ fontSize: px(72 * s), lineHeight: 1 }}>
            {f.kickoff}
          </span>
        </div>
        {(f.tz || f.venue) && (
          <Meta size={20 * s} style={{ color: tint(LIGHT, 85) }}>
            {[f.tz, f.venue].filter(Boolean).join("  ·  ")}
          </Meta>
        )}
      </div>
    </Canvas>
  );
}

// ─── 5. Quote ────────────────────────────────────────────────────────────
export function SfQuote({ ratio, fields: f, imageUrl }: TemplateProps) {
  const { w, h, s, landscape } = frame(ratio);
  const photo = !!imageUrl;
  const pad = 70 * s;
  const size =
    (landscape ? 58 : 72) *
    s *
    stepDown(f.quote, [
      [60, 0.88],
      [100, 0.76],
      [140, 0.66],
    ]);
  return (
    <Canvas
      ratio={ratio}
      label={`${f.speaker}: “${f.quote}”`}
      className="flex flex-col justify-between"
      style={{
        padding: landscape && photo ? `${px(pad)} ${px(w * 0.4)} ${px(pad)} ${px(pad)}` : px(pad),
        color: WHITE,
      }}
    >
      <Stadium w={w} h={h} s={s} pitch={!photo} />
      {photo && (
        <Photo
          url={imageUrl}
          box={
            landscape
              ? { right: 0, top: 0, width: px(w * 0.4), height: px(h) }
              : { right: 0, top: 0, width: px(w), height: px(h * 0.46) }
          }
          fade={landscape ? "left" : "bottom"}
        />
      )}
      <CornerSweeps w={w} h={h} s={s} right={!(landscape && photo)} />

      <div className="relative flex items-center justify-between" style={{ gap: px(24 * s) }}>
        <Brand size={36 * s} />
      </div>

      <div
        className="relative flex flex-col"
        style={{ gap: px(26 * s), marginTop: photo && !landscape ? px(h * 0.2) : 0 }}
      >
        <span
          aria-hidden="true"
          className="block font-black italic"
          style={{ fontSize: px(220 * s), lineHeight: 0.6, color: RED, height: px(110 * s) }}
        >
          “
        </span>
        <span
          className="block font-extrabold italic"
          style={{
            fontSize: px(size),
            lineHeight: 1.12,
            letterSpacing: "-0.01em",
            textWrap: "balance",
            textShadow: `0 ${px(6 * s)} ${px(30 * s)} ${tint(DEEP, 80)}`,
          }}
        >
          {f.quote}
        </span>
        <div className="flex items-center" style={{ gap: px(22 * s), marginTop: px(8 * s) }}>
          <span
            style={{ width: px(70 * s), height: px(8 * s), background: RED, transform: "skewX(-20deg)" }}
          />
          <span className="flex flex-col" style={{ gap: px(6 * s) }}>
            <span className="font-black italic uppercase" style={{ fontSize: px(40 * s), lineHeight: 1 }}>
              {f.speaker}
            </span>
            {f.role && <Meta size={20 * s}>{f.role}</Meta>}
          </span>
        </div>
      </div>

      <div className="relative" style={{ minHeight: px(30 * s) }}>
        <span
          className="font-body font-semibold"
          style={{ fontSize: px(22 * s), color: LIGHT, opacity: 0.85 }}
        >
          {f.source}
        </span>
      </div>
    </Canvas>
  );
}

// ─── 6. Big stat ─────────────────────────────────────────────────────────
export function SfStat({ ratio, fields: f }: TemplateProps) {
  const { w, h, s, landscape } = frame(ratio);
  const pad = 70 * s;
  const statSize =
    (landscape ? 300 : 400) *
    s *
    stepDown(f.stat, [
      [3, 0.8],
      [5, 0.6],
      [6, 0.5],
    ]);
  return (
    <Canvas
      ratio={ratio}
      label={`${f.subject}: ${f.stat} ${f.statLabel}`}
      className={cx("flex", landscape ? "flex-row items-center" : "flex-col justify-between")}
      style={{ padding: px(pad), color: WHITE, gap: px(40 * s) }}
    >
      <Stadium w={w} h={h} s={s} />
      <CornerSweeps w={w} h={h} s={s} />

      {!landscape && (
        <div className="relative flex items-center justify-between" style={{ gap: px(24 * s) }}>
          <Brand size={38 * s} />
          <Flag size={28 * s}>By the numbers</Flag>
        </div>
      )}

      <div
        className={cx("relative flex flex-col", landscape ? "flex-1" : "items-center text-center")}
        style={{ gap: px(14 * s) }}
      >
        {landscape && <Flag size={26 * s}>By the numbers</Flag>}
        {f.subject && (
          <span
            className="font-black italic uppercase"
            style={{
              fontSize: px(
                52 *
                  s *
                  stepDown(f.subject, [
                    [18, 0.82],
                    [26, 0.7],
                  ]),
              ),
              lineHeight: 1,
              marginTop: px(16 * s),
            }}
          >
            {f.subject}
          </span>
        )}
        <span
          className="tabular font-black italic"
          style={{
            fontSize: px(statSize),
            lineHeight: 0.86,
            letterSpacing: "-0.05em",
            color: WHITE,
            textShadow: `${px(10 * s)} ${px(10 * s)} 0 ${RED}, 0 0 ${px(80 * s)} ${tint(RED, 45)}`,
          }}
        >
          {f.stat}
        </span>
        <span
          className="font-black italic uppercase"
          style={{
            fontSize: px(
              44 *
                s *
                stepDown(f.statLabel, [
                  [22, 0.84],
                  [32, 0.7],
                ]),
            ),
            lineHeight: 1.05,
            color: RED,
            letterSpacing: "0.02em",
            maxWidth: px(landscape ? w * 0.45 : 880 * s),
          }}
        >
          {f.statLabel}
        </span>
        <Underline width={300 * s} s={s} style={{ alignSelf: landscape ? "flex-start" : "center" }} />
      </div>

      <div
        className={cx(
          "relative flex flex-col",
          landscape ? "w-[38%] justify-between self-stretch" : "items-center text-center",
        )}
        style={{ gap: px(20 * s), marginBottom: px((landscape ? 0 : 70) * s) }}
      >
        {landscape && <Brand size={30 * s} />}
        {f.context && (
          <span
            className="block font-body font-medium"
            style={{
              fontSize: px(30 * s * stepDown(f.context, [[100, 0.86]])),
              lineHeight: 1.4,
              color: LIGHT,
              maxWidth: px(840 * s),
            }}
          >
            {f.context}
          </span>
        )}
        {f.source && (
          <span
            className="font-body font-semibold"
            style={{ fontSize: px(20 * s), color: LIGHT, opacity: 0.8 }}
          >
            {f.source}
          </span>
        )}
      </div>
    </Canvas>
  );
}

// ─── 7. Results / fixtures roundup ───────────────────────────────────────
export const ROUNDUP_SLOTS = 8;

export interface RoundupGame {
  home: string;
  away: string;
  /** Final or live score, when it's a result. */
  hs?: string;
  as?: string;
  /** Kickoff time, when it's a fixture, and its day when the games span several days. */
  ko?: string;
  day?: string;
}

/** "North City 2-1 East United" or "Westbrook v Lakeside 15:30" → a game; anything else is skipped. */
export function parseGame(line: string | undefined): RoundupGame | null {
  const t = (line ?? "").trim().replace(/\s+/g, " ");
  if (!t) return null;
  const score = /^(.+?) (\d{1,2}) ?[-–:] ?(\d{1,2}) (.+)$/.exec(t);
  if (score) return { home: score[1]!, hs: score[2]!, as: score[3]!, away: score[4]! };
  const fx = /^(.+?) (?:v|vs\.?|-|–) (.+?)(?:(?: (mon|tue|wed|thu|fri|sat|sun))? (\d{1,2}[:.]\d{2}))?$/i.exec(
    t,
  );
  if (fx) return { home: fx[1]!, away: fx[2]!, day: fx[3]?.toUpperCase(), ko: fx[4]?.replace(".", ":") };
  return null;
}

export function SfRoundup({ ratio, fields: f }: TemplateProps) {
  const { w, h, s, landscape } = frame(ratio);
  const games = Array.from({ length: ROUNDUP_SLOTS }, (_, i) => parseGame(f[`g${i + 1}`])).filter(
    (g): g is RoundupGame => !!g,
  );
  const pad = 64 * s;
  const cols = landscape && games.length > 4 ? 2 : 1;
  const perCol = Math.max(1, Math.ceil(games.length / cols));
  const listH = h * (landscape ? 0.6 : 0.62);
  const gap = 12 * s;
  const rowH = Math.min(132 * s, (listH - gap * (perCol - 1)) / perCol);
  const k = rowH / (132 * s); // shrink type with the rows
  const [first, last] = splitLast((f.title ?? "Full-time results").toUpperCase());
  const longest = Math.max(0, ...games.flatMap((g) => [g.home.length, g.away.length]));
  const nameSize =
    38 *
    s *
    k *
    (cols === 2 ? 0.64 : 1) *
    stepDown("x".repeat(longest), [
      [12, 0.88],
      [16, 0.76],
      [20, 0.66],
    ]);
  const row = (g: RoundupGame, i: number) => {
    const result = g.hs !== undefined;
    const hw = result && Number(g.hs) > Number(g.as);
    const aw = result && Number(g.as) > Number(g.hs);
    return (
      <div
        key={i}
        className="flex items-center"
        style={{
          height: px(rowH),
          gap: px(16 * s * k),
          padding: `0 ${px(22 * s * k)}`,
          background: `linear-gradient(90deg, ${tint(DEEP, 88)} 0%, ${tint(NAVY, 72)} 50%, ${tint(DEEP, 88)} 100%)`,
          borderLeft: `${px(8 * s)} solid ${hw ? RED : tint(WHITE, 18)}`,
          borderRight: `${px(8 * s)} solid ${aw ? RED : tint(WHITE, 18)}`,
          transform: "skewX(-6deg)",
        }}
      >
        <span
          className="min-w-0 flex-1 truncate text-right font-black italic uppercase"
          style={{ fontSize: px(nameSize), transform: "skewX(6deg)", opacity: aw ? 0.72 : 1 }}
        >
          {g.home}
        </span>
        <span
          className="tabular flex shrink-0 items-center justify-center font-black italic"
          style={{
            minWidth: px(150 * s * k),
            height: px(rowH * 0.7),
            padding: `0 ${px(14 * s * k)}`,
            background: result ? RED : tint(WHITE, 10),
            fontSize: px((result ? 54 : 38) * s * k),
            lineHeight: 1,
            gap: px(12 * s * k),
          }}
        >
          <span style={{ transform: "skewX(6deg)", display: "flex", gap: px(12 * s * k) }}>
            {result ? (
              <>
                <span>{g.hs}</span>
                <span style={{ opacity: 0.6 }}>–</span>
                <span>{g.as}</span>
              </>
            ) : g.day && g.ko ? (
              <span className="flex flex-col items-center" style={{ gap: px(4 * s * k) }}>
                <span
                  className="font-body font-bold"
                  style={{ fontSize: px(17 * s * k), letterSpacing: "0.14em", color: LIGHT }}
                >
                  {g.day}
                </span>
                <span>{g.ko}</span>
              </span>
            ) : (
              (g.ko ?? "VS")
            )}
          </span>
        </span>
        <span
          className="min-w-0 flex-1 truncate font-black italic uppercase"
          style={{ fontSize: px(nameSize), transform: "skewX(6deg)", opacity: hw ? 0.72 : 1 }}
        >
          {g.away}
        </span>
      </div>
    );
  };
  return (
    <Canvas
      ratio={ratio}
      label={`${f.title}: ${games
        .map((g) =>
          g.hs !== undefined ? `${g.home} ${g.hs}, ${g.away} ${g.as}` : `${g.home} v ${g.away} ${g.ko ?? ""}`,
        )
        .join("; ")}`}
      className="flex flex-col"
      style={{ padding: px(pad), color: WHITE, gap: px((landscape ? 14 : 26) * s) }}
    >
      <Stadium w={w} h={h} s={s} />
      <CornerSweeps w={w} h={h} s={s} />

      <div className="relative flex items-center justify-between" style={{ gap: px(24 * s) }}>
        <Brand size={36 * s} />
        {f.date && <Meta size={22 * s}>{f.date}</Meta>}
      </div>

      <div className="relative flex flex-col items-center" style={{ gap: px(10 * s) }}>
        <span
          className="whitespace-nowrap font-black italic"
          style={{
            fontSize: px(
              (landscape ? 70 : 96) *
                s *
                stepDown(f.title, [
                  [12, 0.88],
                  [15, 0.76],
                  [19, 0.66],
                ]),
            ),
            lineHeight: 0.9,
            letterSpacing: "-0.03em",
          }}
        >
          {first} <span style={{ color: RED }}>{last}</span>
        </span>
        <Underline width={(landscape ? 320 : 420) * s} s={s} />
        {f.competition && <Meta size={(landscape ? 18 : 22) * s}>{f.competition}</Meta>}
      </div>

      <div
        className="relative grid flex-1 content-center"
        style={{
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gridAutoFlow: cols === 2 ? "column" : "row",
          gridTemplateRows: `repeat(${perCol}, ${px(rowH)})`,
          gap: `${px(gap)} ${px(28 * s)}`,
          marginBottom: px((landscape ? 0 : 50) * s),
        }}
      >
        {games.length ? (
          games.map(row)
        ) : (
          <span
            className="text-center font-body font-semibold"
            style={{ fontSize: px(28 * s), color: LIGHT }}
          >
            Add games as “Home 2-1 Away” or “Home v Away 15:30”.
          </span>
        )}
      </div>
    </Canvas>
  );
}
