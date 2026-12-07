import { http, HttpResponse, delay, type DefaultBodyType, type HttpResponseResolver, type PathParams } from "msw";
import { can, type Action } from "../lib/permissions";
import { currentUser, getDb, persist, tick } from "./db";
import type { User } from "../types/domain";

const isTest = typeof process !== "undefined" && !!process.env?.VITEST;

// ─── Test / demo hooks: force failures from the browser console or e2e ────
interface FailRule {
  method?: string;
  pattern: string;
  status: number;
  times: number;
  message?: string;
}
const failRules: FailRule[] = [];
export function failNext(pattern: string, status = 500, opts: { method?: string; times?: number; message?: string } = {}) {
  failRules.push({ pattern, status, times: opts.times ?? 1, method: opts.method?.toUpperCase(), message: opts.message });
}
export const clearFailRules = () => failRules.splice(0);

let offline = false;
export const setOffline = (v: boolean) => {
  offline = v;
  if (typeof window !== "undefined") {
    (window as unknown as { __mockOffline?: boolean }).__mockOffline = v;
    window.dispatchEvent(new Event("sm-mock-offline"));
  }
};

export const json = <T extends DefaultBodyType>(data: T, status = 200) => HttpResponse.json(data, { status });
export const fail = (status: number, code: string, message: string, extra: Record<string, unknown> = {}) =>
  HttpResponse.json({ code, message, ...extra }, { status });
export const forbidden = (message = "Ask an Owner to change your role.") => fail(403, "forbidden", message);
export const notFound = (what = "That item") => fail(404, "not_found", `${what} doesn't exist or was removed.`);
export const invalid = (message: string, extra: Record<string, unknown> = {}) => fail(422, "invalid", message, extra);

/** Returns the signed-in user or a 401 response. */
export function requireUser(): User | Response {
  const u = currentUser();
  return u ?? fail(401, "unauthenticated", "Your session has ended. Sign in again.");
}

/** Returns the signed-in user if their role allows `action`, else a 401/403 response. */
export function requireCan(action: Action, message?: string): User | Response {
  const u = requireUser();
  if (u instanceof Response) return u;
  return can(u.role, action) ? u : forbidden(message);
}

export const isResponse = (x: unknown): x is Response => x instanceof Response;

type Method = "get" | "post" | "patch" | "put" | "delete";

/**
 * Registers a handler under /api with latency, forced-failure rules, the delivery scheduler
 * tick, and persistence after every write.
 */
export function route<P extends PathParams = PathParams>(
  method: Method,
  path: string,
  resolver: HttpResponseResolver<P, DefaultBodyType, DefaultBodyType>,
) {
  return http[method]<P>(`/api${path}`, async (info) => {
    if (!isTest) await delay(method === "get" ? 90 : 160);
    if (offline) return HttpResponse.error();
    const url = new URL(info.request.url);
    const rule = failRules.find(
      (r) => url.pathname.includes(r.pattern) && (!r.method || r.method === info.request.method),
    );
    if (rule) {
      rule.times -= 1;
      if (rule.times <= 0) failRules.splice(failRules.indexOf(rule), 1);
      if (rule.status === 0) return HttpResponse.error();
      return fail(
        rule.status,
        rule.status === 403 ? "forbidden" : "forced",
        rule.message ??
          (rule.status === 403 ? "The server refused (403). Ask an Owner to change your role." : "The server had a problem. Try again."),
      );
    }
    tick();
    const res = await resolver(info);
    if (method !== "get") persist();
    return res;
  });
}

export const body = async <T>(request: Request): Promise<T> => {
  try {
    return (await request.json()) as T;
  } catch {
    return {} as T;
  }
};

export const db = getDb;
