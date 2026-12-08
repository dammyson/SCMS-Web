import { cx } from "@/lib/format";
import { useTz } from "@/lib/session";
import { hhmm, zoneAbbr } from "@/lib/time";

/** "10:24 CST" — the zone label is always present (smaller, muted). */
export function Time({
  at,
  className,
  zoneClassName,
}: {
  at: string;
  className?: string;
  zoneClassName?: string;
}) {
  const tz = useTz();
  return (
    <time dateTime={at} className={cx("tabular whitespace-nowrap", className)}>
      {hhmm(at, tz)}
      <span className={cx("ml-1 text-[0.85em] font-medium", zoneClassName)}>{zoneAbbr(tz, at)}</span>
    </time>
  );
}
