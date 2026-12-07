import { formatInTimeZone } from "date-fns-tz";
import { now } from "./clock";

export const DEFAULT_TZ = "America/Chicago";

type DateLike = string | number | Date;
const toDate = (d: DateLike) => (d instanceof Date ? d : new Date(d));

/** Short zone label, e.g. "CST", "GMT". Falls back to the UTC offset. */
export function zoneAbbr(tz: string = DEFAULT_TZ, at: DateLike = now()): string {
  const abbr = formatInTimeZone(toDate(at), tz, "zzz");
  return abbr;
}

/** "UTC−6" style offset with a real minus sign. */
export function zoneOffset(tz: string = DEFAULT_TZ, at: DateLike = now()): string {
  const x = formatInTimeZone(toDate(at), tz, "xxx"); // -06:00
  const sign = x.startsWith("-") ? "−" : "+";
  const [h, m] = x.slice(1).split(":");
  const hours = String(Number(h));
  return `UTC${sign}${hours}${m && m !== "00" ? `:${m}` : ""}`;
}

export const fmt = (d: DateLike, pattern: string, tz: string = DEFAULT_TZ) =>
  formatInTimeZone(toDate(d), tz, pattern);

/** "10:45" — always pair with a zone label on screen (see <TimeText>). */
export const hhmm = (d: DateLike, tz: string = DEFAULT_TZ) => fmt(d, "HH:mm", tz);

/** "10:45 CST" */
export const timeWithZone = (d: DateLike, tz: string = DEFAULT_TZ) => `${hhmm(d, tz)} ${zoneAbbr(tz, d)}`;

/** Day key in the user's zone, e.g. "2026-12-06". */
export const dayKey = (d: DateLike, tz: string = DEFAULT_TZ) => fmt(d, "yyyy-MM-dd", tz);

export function isSameDay(a: DateLike, b: DateLike, tz: string = DEFAULT_TZ): boolean {
  return dayKey(a, tz) === dayKey(b, tz);
}

/** "Today", "Yesterday", or "Sat 5 Dec". */
export function dayLabel(d: DateLike, tz: string = DEFAULT_TZ): string {
  const today = dayKey(now(), tz);
  const key = dayKey(d, tz);
  if (key === today) return "Today";
  const y = new Date(now().getTime() - 86_400_000);
  if (key === dayKey(y, tz)) return "Yesterday";
  return fmt(d, "EEE d MMM", tz);
}

/** "2 min", "1 h 05", "3 d" — compact ages used in inboxes. */
export function age(from: DateLike, to: DateLike = now()): string {
  const mins = Math.max(0, Math.round((toDate(to).getTime() - toDate(from).getTime()) / 60_000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h} h ${String(mins % 60).padStart(2, "0")}`;
  return `${Math.floor(h / 24)} d`;
}

/** Whole days until a moment (negative if past). */
export const daysUntil = (d: DateLike, from: DateLike = now()) =>
  Math.round((toDate(d).getTime() - toDate(from).getTime()) / 86_400_000);

/** Convert a wall-clock date + time in `tz` to a UTC ISO string. */
export function zonedToUtcIso(date: string, time: string, tz: string = DEFAULT_TZ): string {
  // Iterate once to resolve the zone offset at that wall time.
  const guess = new Date(`${date}T${time}:00Z`);
  const offset = (d: Date) => {
    const x = formatInTimeZone(d, tz, "xxx");
    const sign = x.startsWith("-") ? -1 : 1;
    const [h, m] = x.slice(1).split(":").map(Number);
    return sign * (h * 60 + m);
  };
  const first = new Date(guess.getTime() - offset(guess) * 60_000);
  return new Date(guess.getTime() - offset(first) * 60_000).toISOString();
}
