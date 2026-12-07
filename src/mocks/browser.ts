import { setupWorker } from "msw/browser";
import { handlers } from "./handlers";
import { installMockTools } from "./devtools";
import { resetDb } from "./db";
import { freezeClock } from "../lib/clock";

export async function startMockApi(): Promise<void> {
  const params = new URLSearchParams(location.search);
  if (params.has("mockReset")) resetDb();
  if (params.has("mockFreeze")) freezeClock(true);
  installMockTools();
  await setupWorker(...handlers).start({
    onUnhandledRequest: (req, print) => {
      if (new URL(req.url).pathname.startsWith("/api")) print.warning();
    },
    quiet: true,
  });
}
