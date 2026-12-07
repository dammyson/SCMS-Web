// Shared clock. In mock mode "now" starts at the fixtures' moment (Sun 6 Dec 2026, 10:31 CST)
// and advances in real time, so ages, "Today" groupings and the calendar match the designs.
// Tests and the e2e suite can jump it with `advanceClock(ms)` (exposed as window.__mock.advance).
export const MOCK_EPOCH = Date.parse("2026-12-06T16:31:00Z");

let startedAt = Date.now();
let offsetMs = 0;
let frozen = false;

export function now(): Date {
  const elapsed = frozen ? 0 : Date.now() - startedAt;
  return new Date(MOCK_EPOCH + elapsed + offsetMs);
}

export function nowIso(): string {
  return now().toISOString();
}

export function advanceClock(ms: number): void {
  offsetMs += ms;
}

/** Freeze the clock at the epoch (+ offset). Used by unit tests and visual snapshots. */
export function freezeClock(value = true): void {
  frozen = value;
  startedAt = Date.now();
}

export function resetClock(): void {
  offsetMs = 0;
  startedAt = Date.now();
}
