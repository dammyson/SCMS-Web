// Small, dependency-free chart pieces for the reporting screens.
// Single-series marks in the brand teal; values always in text ink; every chart has a hover
// tooltip and a screen-reader table, so nothing is read from colour alone.
import { useState, type ReactNode } from "react";
import { Card, CardHeader } from "@/components/ui/Card";
import { Dot } from "@/components/ui/StatusBadge";
import { cx } from "@/lib/format";
import type { Tone } from "@/types/domain";

export const money = (n: number, digits?: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits ?? (n !== 0 && Math.abs(n) < 1 ? 3 : 2),
    maximumFractionDigits: digits ?? (n !== 0 && Math.abs(n) < 1 ? 3 : 2),
  }).format(n);

export const compact = (n: number) =>
  new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);

export const pct = (n: number) => `${n >= 10 || n === 0 ? Math.round(n) : n.toFixed(1)}%`;

/** A headline number. */
export function StatTile({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: Tone;
}) {
  return (
    <Card radius="card" padding="p-4" as="div" className="min-w-0 gap-1.5">
      <span className="flex items-center gap-2 text-sm font-semibold text-ink-2">
        {tone && (
          <Dot tone={tone} shape={tone === "ok" ? "circle" : tone === "danger" ? "square" : "rsquare"} />
        )}
        {label}
      </span>
      <span className="tabular font-display text-[28px] font-extrabold leading-none text-ink">{value}</span>
      {sub && <span className="text-sm text-muted">{sub}</span>}
    </Card>
  );
}

export function Panel({
  title,
  action,
  children,
  className,
  note,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  note?: ReactNode;
}) {
  return (
    <Card className={cx("min-w-0 gap-4", className)}>
      <CardHeader title={title} size="h3" action={action} />
      {children}
      {note && <p className="m-0 text-sm text-muted">{note}</p>}
    </Card>
  );
}

export interface BarRow {
  key: string;
  label: ReactNode;
  value: number;
  valueLabel: string;
  hint?: string;
}

/** Ranked horizontal bars: label, bar, value. Reads as a list, so it is its own table. */
export function BarList({ rows, caption, empty }: { rows: BarRow[]; caption: string; empty?: string }) {
  const max = Math.max(0, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="m-0 text-md text-muted">{empty ?? "Nothing yet."}</p>;
  return (
    <ul aria-label={caption} className="m-0 flex list-none flex-col gap-3 p-0">
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-3">
          <span
            className="truncate text-md font-semibold text-ink"
            title={typeof r.label === "string" ? r.label : undefined}
          >
            {r.label}
          </span>
          <span className="h-3 rounded-[4px] bg-surface-2" title={r.hint ?? r.valueLabel}>
            <span
              className="block h-full rounded-[4px] bg-teal-brand"
              style={{ width: `${max ? Math.max(2, (r.value / max) * 100) : 0}%` }}
            />
          </span>
          <span className="tabular text-right text-md font-semibold text-ink">
            {r.valueLabel}
            {r.hint && <span className="ml-1.5 font-normal text-muted">{r.hint}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

export interface Column {
  key: string;
  label: string;
  value: number;
  valueLabel: string;
  detail?: string;
  /** Shorter text for the axis tick (defaults to the label). */
  axisLabel?: string;
  /** Show this column's label on the axis (keeps the axis uncluttered). */
  tick?: boolean;
  muted?: boolean;
}

/** Vertical bars over time or hour of day, with a hover tooltip and a hidden data table. */
export function Columns({
  data,
  caption,
  height = 160,
  maxLabel,
}: {
  data: Column[];
  caption: string;
  height?: number;
  maxLabel?: (max: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(0, ...data.map((d) => d.value));
  const h = hover === null ? null : data[hover];
  return (
    <figure className="m-0 flex flex-col gap-2">
      <div className="relative" style={{ height }} onMouseLeave={() => setHover(null)}>
        {max > 0 && (
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-2">
            <span className="tabular text-xs text-muted">{maxLabel ? maxLabel(max) : compact(max)}</span>
            <span className="h-px flex-1 bg-line-soft" />
          </div>
        )}
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 top-5 flex items-end gap-[2px]">
          {data.map((d, i) => (
            <div
              key={d.key}
              className="flex h-full flex-1 items-end"
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
            >
              <div
                className={cx(
                  "w-full rounded-t-[4px]",
                  d.muted ? "bg-line-strong" : "bg-teal-brand",
                  hover === i && "opacity-80",
                )}
                style={{ height: max ? `${Math.max(d.value ? 3 : 0, (d.value / max) * 100)}%` : 0 }}
              />
            </div>
          ))}
        </div>
        <div className="absolute inset-x-0 bottom-0 h-px bg-line-strong" />
        {h && hover !== null && (
          <div
            role="presentation"
            className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-card bg-graphite-900 px-2.5 py-1.5 text-sm text-white shadow-dialog"
            style={{ left: `${((hover + 0.5) / data.length) * 100}%`, top: 0 }}
          >
            <div className="font-semibold">{h.label}</div>
            <div className="tabular">{h.valueLabel}</div>
            {h.detail && <div className="text-muted-dark">{h.detail}</div>}
          </div>
        )}
      </div>
      <div aria-hidden="true" className="flex gap-[2px]">
        {data.map((d) => (
          <span key={d.key} className="tabular flex-1 text-center text-xs text-muted">
            {d.tick ? (d.axisLabel ?? d.label) : ""}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{caption}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <th scope="row">{d.label}</th>
              <td>{d.valueLabel}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Budget meter: used so far, plus a marker for the month-end projection. */
export function Meter({
  label,
  usedPercent,
  projectedPercent,
  usedLabel,
  projectedLabel,
}: {
  label: string;
  usedPercent: number;
  projectedPercent: number;
  usedLabel: string;
  projectedLabel: string;
}) {
  const tone: Tone = projectedPercent > 100 ? "danger" : projectedPercent > 80 ? "warn" : "ok";
  const status = tone === "danger" ? "On track to go over" : tone === "warn" ? "Getting close" : "On track";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-md font-semibold text-ink">{label}</span>
        <span className="flex items-center gap-1.5 text-sm font-semibold text-ink-2">
          <Dot tone={tone} shape={tone === "ok" ? "circle" : tone === "danger" ? "square" : "rsquare"} />
          {status}
        </span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(Math.min(usedPercent, 100))}
        aria-valuetext={`${usedLabel}; ${projectedLabel}`}
        className="relative h-3 rounded-[4px] bg-surface-2"
      >
        <span
          className={cx(
            "absolute inset-y-0 left-0 rounded-[4px]",
            tone === "danger" ? "bg-danger-fg" : tone === "warn" ? "bg-warn-fg" : "bg-teal-brand",
          )}
          style={{ width: `${Math.min(100, usedPercent)}%` }}
        />
        <span
          className="absolute -inset-y-1 w-[2px] bg-ink"
          style={{ left: `calc(${Math.min(100, projectedPercent)}% - 1px)` }}
          title={projectedLabel}
        />
      </div>
      <div className="flex flex-wrap justify-between gap-2 text-sm text-ink-2">
        <span className="tabular">{usedLabel}</span>
        <span className="tabular">{projectedLabel}</span>
      </div>
    </div>
  );
}
