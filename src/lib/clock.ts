// Shared clock for the screens: ages, "Today" groupings, the calendar and schedule pickers.
export function now(): Date {
  return new Date();
}

export function nowIso(): string {
  return now().toISOString();
}
