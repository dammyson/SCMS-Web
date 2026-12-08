// Raw access to the real newsroom backend (FastAPI, /api/v1, bearer tokens).
// Only the live adapter (src/lib/live/) talks to this; screens keep calling src/lib/api.ts.
import { ApiError } from "@/lib/api";

/** Where the backend lives. Empty = same origin (the Vite dev server proxies /api/v1). */
export const BACKEND_ORIGIN =
  (import.meta.env.VITE_BACKEND_URL as string | undefined)?.replace(/\/$/, "") ?? "";
export const BACKEND_PREFIX = "/api/v1";

// ─── Access token ──────────────────────────────────────────────────────────
// "Keep me signed in" keeps the token in localStorage; otherwise it lives for the tab only.
const TOKEN_KEY = "sm-live-token";

export interface StoredToken {
  token: string;
  expiresAt: number;
}

export function getToken(): string | null {
  for (const store of [sessionStorage, localStorage]) {
    try {
      const raw = store.getItem(TOKEN_KEY);
      if (!raw) continue;
      const t = JSON.parse(raw) as StoredToken;
      if (t.expiresAt > Date.now()) return t.token;
      store.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  }
  return null;
}

export function setToken(token: string, expiresInSec: number, remember: boolean): void {
  clearToken();
  const value: StoredToken = { token, expiresAt: Date.now() + expiresInSec * 1000 - 30_000 };
  (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, JSON.stringify(value));
}

export function clearToken(): void {
  sessionStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(TOKEN_KEY);
}

// ─── Requests ─────────────────────────────────────────────────────────────
type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

interface BackendErrorBody {
  error?: { code?: string; message?: string; request_id?: string; details?: unknown[] };
}

/** Backend error codes the UI branches on, translated to the UI's own codes. */
const CODE_MAP: Record<string, string> = {
  FORBIDDEN: "forbidden",
  SELF_APPROVAL: "forbidden",
  UNAUTHENTICATED: "unauthenticated",
  NOT_FOUND: "not_found",
  VALIDATION_FAILED: "invalid",
  VERSION_CONFLICT: "conflict",
  RATE_LIMITED: "rate_limited",
};

export async function bk<T>(
  method: Method,
  path: string,
  opts: {
    body?: unknown;
    headers?: Record<string, string>;
    auth?: boolean;
    query?: Record<string, unknown>;
  } = {},
): Promise<T> {
  const { body, headers = {}, auth = true, query } = opts;
  const url = new URL(
    `${BACKEND_ORIGIN}${BACKEND_PREFIX}${path}`,
    globalThis.location?.origin ?? "http://localhost",
  );
  for (const [k, v] of Object.entries(query ?? {}))
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  const token = auth ? getToken() : null;
  if (auth && !token) throw new ApiError(401, "unauthenticated", "Your session has ended. Sign in again.");
  let res: Response;
  try {
    res = await fetch(url.toString(), {
      method,
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "network", "You're offline or the newsroom server can't be reached.");
  }
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const e = (data as BackendErrorBody | undefined)?.error;
    if (res.status === 401 && auth) clearToken();
    const code = e?.code ?? `HTTP_${res.status}`;
    throw new ApiError(res.status, CODE_MAP[code] ?? code.toLowerCase(), describe(res.status, e), {
      ...e,
      backendCode: code,
    });
  }
  return data as T;
}

function describe(status: number, e: BackendErrorBody["error"]): string {
  const base =
    e?.message ?? (status >= 500 ? "The newsroom server had a problem. Try again." : "Request failed.");
  const details = (e?.details ?? [])
    .map((d) => {
      if (!d || typeof d !== "object") return "";
      const o = d as { message?: string; msg?: string; loc?: unknown[]; missing?: string[]; field?: unknown };
      if (o.message) return o.message;
      if (o.msg && o.field)
        return `${Array.isArray(o.field) ? o.field.join(", ") : String(o.field)}: ${o.msg}`;
      if (o.msg) return `${(o.loc ?? []).filter((x) => x !== "body").join(".")}: ${o.msg}`;
      if (o.missing) return `Missing permission: ${o.missing.join(", ")}`;
      return "";
    })
    .filter(Boolean);
  return details.length ? `${base} ${details.join("; ")}` : base;
}

export const bget = <T>(path: string, query?: Record<string, unknown>) => bk<T>("GET", path, { query });
export const bpost = <T>(path: string, body: unknown = {}, headers?: Record<string, string>) =>
  bk<T>("POST", path, { body, headers });
export const bpatch = <T>(path: string, body: unknown) => bk<T>("PATCH", path, { body });

/** Reads every page of a cursor-paginated list (the backend caps a page at 100). */
export async function ball<T>(path: string, query: Record<string, unknown> = {}, max = 500): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | null | undefined;
  do {
    const page = await bget<{ items: T[]; next_cursor?: string | null }>(path, {
      ...query,
      limit: 100,
      cursor,
    });
    out.push(...page.items);
    cursor = page.next_cursor;
  } while (cursor && out.length < max);
  return out;
}

// ─── Background jobs ──────────────────────────────────────────────────────
export interface BackendJob {
  id: string;
  kind: string;
  state: "queued" | "running" | "succeeded" | "failed";
  result: Record<string, unknown>;
  safe_error: string | null;
}

/** Waits for a background job (ingest, verify, generate, render) to finish. */
export async function waitForJob(jobId: string, timeoutMs = 60_000): Promise<BackendJob> {
  const started = Date.now();
  let delay = 250;
  for (;;) {
    const job = await bget<BackendJob>(`/jobs/${jobId}`);
    if (job.state === "succeeded" || job.state === "failed") return job;
    if (Date.now() - started > timeoutMs) return job;
    await new Promise((r) => setTimeout(r, delay));
    delay = Math.min(delay * 1.6, 2000);
  }
}

export const newKey = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
