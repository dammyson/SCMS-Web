import "@testing-library/jest-dom/vitest";
import { afterAll, afterEach, beforeAll } from "vitest";
import { cleanup } from "@testing-library/react";
import { server } from "../mocks/server";
import { resetDb } from "../mocks/db";
import { freezeClock, resetClock } from "../lib/clock";

// jsdom gaps used by Radix / cmdk
class RO {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as unknown as { ResizeObserver: typeof RO }).ResizeObserver ??= RO;
Element.prototype.scrollIntoView ??= function () {};
window.scrollTo = () => {};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => {};
// Evaluates (min-width)/(max-width) against jsdom's window width (1024 px = the tablet layout).
const mediaMatches = (q: string) => {
  const w = window.innerWidth;
  const min = /min-width:\s*(\d+)px/.exec(q);
  const max = /max-width:\s*(\d+)px/.exec(q);
  return (!min || w >= Number(min[1])) && (!max || w <= Number(max[1]));
};
window.matchMedia = ((q: string) => ({
  matches: mediaMatches(q),
  media: q,
  onchange: null,
  addListener() {},
  removeListener() {},
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia;

beforeAll(() => {
  freezeClock(true);
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  resetDb();
  resetClock();
});
afterAll(() => server.close());
