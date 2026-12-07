// Shared clock. In mock mode "now" starts at the fixtures' moment (Sun 6 Dec 2026, 10:31 CST)
// and advances in real time, so ages, "Today" groupings and the calendar match the designs.
// Tests and the e2e suite can jump it with `advanceClock(ms)` (exposed as window.__mock.advance).
// State is kept in sessionStorage so reloads continue the same mock timeline.
export const MOCK_EPOCH = Date.parse("2026-12-06T16:31:00Z");
const KEY = "sm-mock-clock-v1";

interface ClockState {
  startedAt: number; // wall-clock ms when mock time was at EPOCH + offset
  offsetMs: number;
  frozen: boolean;
}

const store = typeof sessionStorage !== "undefined" ? sessionStorage : undefined;
let state: ClockState = load() ?? { startedAt: Date.now(), offsetMs: 0, frozen: false };

function load(): ClockState | null {
  try {
    const raw = store?.getItem(KEY);
    return raw ? (JSON.parse(raw) as ClockState) : null;
  } catch {
    return null;
  }
}
function save() {
  try {
    store?.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export function now(): Date {
  const elapsed = state.frozen ? 0 : Date.now() - state.startedAt;
  return new Date(MOCK_EPOCH + elapsed + state.offsetMs);
}

export function nowIso(): string {
  return now().toISOString();
}

export function advanceClock(ms: number): void {
  state.offsetMs += ms;
  save();
}

/** Freeze the clock where it is (or unfreeze and keep going from there). */
export function freezeClock(value = true): void {
  const current = now().getTime() - MOCK_EPOCH;
  state = { startedAt: Date.now(), offsetMs: current, frozen: value };
  save();
}

export function resetClock(): void {
  state = { startedAt: Date.now(), offsetMs: 0, frozen: state.frozen };
  save();
}
