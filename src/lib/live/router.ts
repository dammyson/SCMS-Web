import { ApiError } from "@/lib/api";

export interface LiveReq {
  method: string;
  path: string;
  query: URLSearchParams;
  params: Record<string, string>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- request bodies are the screens' own shapes
  body: any;
  headers: Record<string, string>;
}

export type Handler = (r: LiveReq) => Promise<unknown>;
export interface Route {
  method: string;
  re: RegExp;
  keys: string[];
  handler: Handler;
}

export function route(method: string, pattern: string, handler: Handler): Route {
  const keys: string[] = [];
  const re = new RegExp(
    `^${pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/:(\w+)/g, (_m, k: string) => {
      keys.push(k);
      return "([^/]+)";
    })}$`,
  );
  return { method: method.toUpperCase(), re, keys, handler };
}

/** For screens whose server side doesn't exist yet: a clear message instead of a silent fake. */
export function notAvailable(what: string): never {
  throw new ApiError(501, "not_available", `${what} isn't available on the newsroom server yet.`);
}

export const invalid = (message: string): never => {
  throw new ApiError(422, "invalid", message);
};
