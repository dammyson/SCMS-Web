// The screens' API calls translated onto the newsroom backend's /api/v1 endpoints.
// See README → "Connecting to the backend".
import { ApiError } from "@/lib/api";
import { adminRoutes } from "./handlers/admin";
import { authRoutes } from "./handlers/auth";
import { createRoutes } from "./handlers/create";
import { insightRoutes } from "./handlers/insights";
import { monitorRoutes } from "./handlers/monitor";
import { notificationRoutes } from "./handlers/notifications";
import { peopleRoutes } from "./handlers/people";
import { publishRoutes } from "./handlers/publish";
import { invalidateRef } from "./ref";

// Order matters: fixed paths (/stories/merge) before parameterised ones (/stories/:id).
const routes = [
  ...authRoutes,
  ...notificationRoutes,
  ...peopleRoutes,
  ...adminRoutes,
  ...insightRoutes,
  ...publishRoutes,
  ...createRoutes,
  ...monitorRoutes,
];

export async function liveRequest<T>(
  method: string,
  path: string,
  body: unknown,
  headers: Record<string, string>,
): Promise<T> {
  const url = new URL(path, "http://x");
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = r.re.exec(url.pathname);
    if (!m) continue;
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1]!)]));
    const out = await r.handler({
      method,
      path: url.pathname,
      query: url.searchParams,
      params,
      body,
      headers,
    });
    if (method !== "GET") invalidateRef();
    return out as T;
  }
  throw new ApiError(
    404,
    "not_found",
    `The newsroom server has no equivalent for ${method} ${url.pathname} yet.`,
  );
}
