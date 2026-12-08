import { useId } from "react";
import { Checkbox } from "@/components/ui/Checkbox";
import { Field, Input } from "@/components/ui/Field";
import { now } from "@/lib/clock";
import { PLATFORM_LABEL } from "@/lib/format";
import { fmt, zoneAbbr, zonedToUtcIso } from "@/lib/time";
import type { Platform } from "@/types/domain";

export interface ScheduleValue {
  date: string; // yyyy-MM-dd in the user's zone
  time: string; // HH:mm in the user's zone
  targets: Platform[];
}

/** Next 5-minute slot at least `leadMin` minutes away. */
export function defaultSlot(leadMin = 15): Date {
  const t = now().getTime() + leadMin * 60_000;
  return new Date(Math.ceil(t / 300_000) * 300_000);
}

export const scheduleFromIso = (iso: string, tz: string, targets: Platform[]): ScheduleValue => ({
  date: fmt(iso, "yyyy-MM-dd", tz),
  time: fmt(iso, "HH:mm", tz),
  targets,
});

export const scheduleToIso = (v: ScheduleValue, tz: string) => zonedToUtcIso(v.date, v.time, tz);

export function scheduleError(v: ScheduleValue, tz: string): string | undefined {
  if (!v.date || !v.time) return "Pick a date and time.";
  if (v.targets.length === 0) return "Pick at least one platform.";
  if (Date.parse(scheduleToIso(v, tz)) < now().getTime() - 60_000)
    return "That time has passed. Pick a time in the future.";
  return undefined;
}

/**
 * Date + time inputs (keyboard-friendly native controls) with the zone stated, and target
 * checkboxes. This is the no-drag path for scheduling and rescheduling.
 */
export function ScheduleFields({
  value,
  onChange,
  tz,
  available,
  targetNote,
  error,
}: {
  value: ScheduleValue;
  onChange: (v: ScheduleValue) => void;
  tz: string;
  available: Platform[];
  targetNote?: (p: Platform) => string | undefined;
  error?: string;
}) {
  const legendId = useId();
  const zone = zoneAbbr(
    tz,
    value.date ? scheduleToIso({ ...value, time: value.time || "12:00" }, tz) : now(),
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2.5">
        <Field label="Date">
          {(c) => (
            <Input
              {...c}
              type="date"
              value={value.date}
              onChange={(e) => onChange({ ...value, date: e.target.value })}
            />
          )}
        </Field>
        <Field label={`Time (${zone})`}>
          {(c) => (
            <Input
              {...c}
              type="time"
              step={300}
              value={value.time}
              onChange={(e) => onChange({ ...value, time: e.target.value })}
            />
          )}
        </Field>
      </div>
      <div role="group" aria-labelledby={legendId} className="flex flex-col gap-2">
        <span id={legendId} className="text-md font-semibold">
          Publish to
        </span>
        {available.map((p) => (
          <Checkbox
            key={p}
            checked={value.targets.includes(p)}
            onCheckedChange={(on) =>
              onChange({
                ...value,
                targets: on ? [...value.targets, p] : value.targets.filter((t) => t !== p),
              })
            }
            label={PLATFORM_LABEL[p]}
            description={targetNote?.(p)}
          />
        ))}
      </div>
      {error && (
        <p role="alert" className="m-0 text-md font-semibold text-danger-fg">
          {error}
        </p>
      )}
    </div>
  );
}
