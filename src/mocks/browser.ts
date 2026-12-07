import { setupWorker } from "msw/browser";
import { handlers } from "./handlers";
import { installMockTools } from "./devtools";
import { resetDb } from "./db";
import { freezeClock, resetClock } from "../lib/clock";

const MOCK_PARAMS = ["mockReset", "mockFreeze"];

export async function startMockApi(): Promise<void> {
  const url = new URL(location.href);
  const p = url.searchParams;
  if (p.has("mockReset")) {
    resetDb();
    resetClock();
  }
  if (p.has("mockFreeze")) freezeClock(true);
  else if (p.has("mockReset")) freezeClock(false);
  // Mock-only switches are consumed once so they never leak into redirects (?next=…).
  if (MOCK_PARAMS.some((k) => p.has(k))) {
    MOCK_PARAMS.forEach((k) => p.delete(k));
    history.replaceState(history.state, "", url.pathname + (p.size ? `?${p}` : "") + url.hash);
  }
  installMockTools();
  await setupWorker(...handlers).start({
    onUnhandledRequest: (req, print) => {
      if (new URL(req.url).pathname.startsWith("/api")) print.warning();
    },
    quiet: true,
  });
}
