// window.__mock — demo and e2e hooks for driving the mock backend from the console or Playwright.
import { advanceClock, freezeClock, resetClock } from "../lib/clock";
import { getDb, persist, resetDb, tick } from "./db";
import { clearFailRules, failNext, setOffline } from "./util";

export interface MockTools {
  advance(ms: number): void;
  reset(keepSession?: boolean): void;
  failNext: typeof failNext;
  clearFailures(): void;
  offline(v: boolean): void;
  freeze(v?: boolean): void;
  /** Simulate another editor saving the current revision (drives the 409 edit-conflict banner). */
  conflict(draftId: string, by?: string): void;
  db(): ReturnType<typeof getDb>;
}

export function installMockTools(): MockTools {
  const tools: MockTools = {
    advance: (ms) => {
      advanceClock(ms);
      tick();
    },
    reset: (keep = false) => {
      resetClock();
      clearFailRules();
      resetDb(keep);
    },
    failNext,
    clearFailures: clearFailRules,
    offline: setOffline,
    freeze: (v = true) => freezeClock(v),
    conflict: (draftId, by = "u-dana") => {
      const d = getDb().drafts.find((x) => x.id === draftId);
      const r = d?.revisions.find((x) => x.id === d.currentRevisionId);
      if (!r) return;
      r.version = (r.version ?? 1) + 1;
      r.updatedBy = by;
      r.updatedAt = new Date().toISOString();
      persist();
    },
    db: getDb,
  };
  (window as unknown as { __mock: MockTools }).__mock = tools;
  return tools;
}
