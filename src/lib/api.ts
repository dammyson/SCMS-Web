// The single fetch wrapper. All server access goes through here (and the per-feature query hooks),
// so remapping to the real API brief is a one-file change. Base path is /api; MSW serves it in dev.
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public body: unknown = undefined,
  ) {
    super(message);
    this.name = "ApiError";
  }
  get isForbidden() {
    return this.status === 403;
  }
  get isConflict() {
    return this.status === 409;
  }
  get isNetwork() {
    return this.status === 0;
  }
}

type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

export interface RequestOptions {
  method?: Method;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

/** Every screen request goes to the newsroom backend (/api/v1) through src/lib/live. */
export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, headers = {}, signal } = opts;
  const { liveRequest } = await import("./live");
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  return liveRequest<T>(method, path, body, headers);
}

export const get = <T>(path: string, signal?: AbortSignal) => api<T>(path, { signal });
export const post = <T>(path: string, body?: unknown, headers?: Record<string, string>) =>
  api<T>(path, { method: "POST", body: body ?? {}, headers });
export const patch = <T>(path: string, body?: unknown, headers?: Record<string, string>) =>
  api<T>(path, { method: "PATCH", body, headers });
export const put = <T>(path: string, body?: unknown) => api<T>(path, { method: "PUT", body });
export const del = <T>(path: string) => api<T>(path, { method: "DELETE" });

export function qs(params: Record<string, string | number | boolean | string[] | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0)) continue;
    sp.set(k, Array.isArray(v) ? v.join(",") : String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.isForbidden) return `You don't have permission to do that. ${err.message}`;
    return err.message;
  }
  return err instanceof Error ? err.message : "Something went wrong.";
}
