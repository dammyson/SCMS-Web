import { STATUS_META, type DotShape, type StatusMeta, type Tone } from "@/types/domain";
import { cx } from "@/lib/format";

// The one status component. Always text + a dot whose SHAPE carries meaning
// (circle = ok/neutral · rounded square = in progress/needs a look · square = failure/dispute).

export const TONE_CLASS: Record<Tone, { bg: string; fg: string; dot: string }> = {
  ok: { bg: "bg-ok-bg", fg: "text-ok-fg", dot: "bg-ok-fg" },
  warn: { bg: "bg-warn-bg", fg: "text-warn-fg", dot: "bg-warn-fg" },
  danger: { bg: "bg-danger-bg", fg: "text-danger-fg", dot: "bg-danger-fg" },
  info: { bg: "bg-info-bg", fg: "text-info-fg", dot: "bg-info-fg" },
  active: { bg: "bg-active-bg", fg: "text-active-fg", dot: "bg-active-fg" },
  neutral: { bg: "bg-neutral-bg", fg: "text-neutral-fg", dot: "bg-neutral-fg" },
};

const SHAPE: Record<DotShape, string> = {
  circle: "rounded-full",
  rsquare: "rounded-[2px]",
  square: "rounded-none",
};

export function Dot({
  tone,
  shape,
  size = 7,
  className,
}: {
  tone: Tone;
  shape: DotShape;
  size?: 6 | 7 | 8;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-shape={shape}
      className={cx(
        "inline-block shrink-0",
        SHAPE[shape],
        TONE_CLASS[tone].dot,
        size === 6 ? "h-1.5 w-1.5" : size === 8 ? "h-2 w-2" : "h-[7px] w-[7px]",
        className,
      )}
    />
  );
}

type Domain = keyof typeof STATUS_META;
type StatusOf<D extends Domain> = keyof (typeof STATUS_META)[D];

export type StatusBadgeProps =
  | { domain: "story"; status: StatusOf<"story">; label?: string; size?: "sm" | "md"; className?: string }
  | { domain: "draft"; status: StatusOf<"draft">; label?: string; size?: "sm" | "md"; className?: string }
  | {
      domain: "delivery";
      status: StatusOf<"delivery">;
      label?: string;
      size?: "sm" | "md";
      className?: string;
    }
  | { domain: "item"; status: StatusOf<"item">; label?: string; size?: "sm" | "md"; className?: string }
  | { meta: StatusMeta; size?: "sm" | "md"; className?: string };

export function statusMeta(domain: Domain, status: string): StatusMeta {
  const m = (STATUS_META[domain] as Record<string, StatusMeta>)[status];
  return m ?? { label: status, tone: "neutral", dot: "circle" };
}

/**
 * <StatusBadge domain="delivery" status="failed" />  → ■ Failed (red)
 * <StatusBadge meta={{ label: "Healthy", tone: "ok", dot: "circle" }} /> for non-enum states
 * (account health) — still label + shape.
 */
export function StatusBadge(props: StatusBadgeProps) {
  const meta =
    "meta" in props
      ? props.meta
      : {
          ...statusMeta(props.domain, props.status as string),
          ...(props.label ? { label: props.label } : {}),
        };
  const t = TONE_CLASS[meta.tone];
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-semibold",
        props.size === "md" ? "px-2.5 py-[3px] text-sm" : "px-[9px] py-[2px] text-sm",
        t.bg,
        t.fg,
        props.className,
      )}
    >
      <Dot tone={meta.tone} shape={meta.dot} />
      {meta.label}
    </span>
  );
}

/** Account / channel health in the same visual language. */
export const HEALTH_META = {
  healthy: { label: "Healthy", tone: "ok", dot: "circle" },
  action: { label: "Action needed", tone: "danger", dot: "square" },
  expiring: { label: "Token expiring", tone: "warn", dot: "rsquare" },
  paused: { label: "Paused", tone: "warn", dot: "rsquare" },
} as const satisfies Record<string, StatusMeta>;

/** Post-level roll-up on the calendar: "partial" is never shown as published. */
export const POST_META: Record<string, StatusMeta> = {
  ...STATUS_META.delivery,
  partial: { label: "Partial", tone: "danger", dot: "square" },
};
