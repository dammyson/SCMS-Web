// Small reference lists the mappers need (names for ids). Cached briefly so one screen load
// doesn't fetch the same list several times; any write through the adapter clears the cache.
import { ApiError } from "@/lib/api";
import { ball, bget } from "./backend";
import type { BAccount, BMe, BSource, BTemplate, BUser } from "./types";

const TTL_MS = 10_000;
const cache = new Map<string, { at: number; value: Promise<unknown> }>();

function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value as Promise<T>;
  const value = load();
  cache.set(key, { at: Date.now(), value });
  value.catch(() => cache.delete(key));
  return value;
}

export const invalidateRef = (key?: string) => (key ? cache.delete(key) : cache.clear());

/** Lists that need a permission the user may not have come back empty instead of failing the screen. */
async function orEmpty<T>(p: Promise<T[]>): Promise<T[]> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof ApiError && (e.status === 403 || e.status === 404)) return [];
    throw e;
  }
}

export const refMe = () => cached("me", () => bget<BMe>("/me"));
export const refSources = () => cached("sources", () => orEmpty(ball<BSource>("/sources")));
export const refAccounts = () => cached("accounts", () => orEmpty(bget<BAccount[]>("/social-accounts")));
// Only Owners can list people; everyone else sees "A teammate" for other authors.
export const refUsers = () =>
  cached("users", async () =>
    (await refMe()).permissions.includes("users:manage") ? orEmpty(ball<BUser>("/users")) : [],
  );
export const refLeagues = () =>
  cached("leagues", () => orEmpty(bget<Array<{ id: string; name: string; slug: string }>>("/leagues")));
export const refSports = () =>
  cached("sports", () => orEmpty(bget<Array<{ id: string; name: string; slug: string }>>("/sports")));
export const refTemplates = () => cached("templates", () => orEmpty(bget<BTemplate[]>("/templates")));

export interface Ctx {
  me: BMe;
  sources: Map<string, BSource>;
  accounts: BAccount[];
  users: Map<string, BUser>;
  leagues: Map<string, string>;
  sports: Map<string, string>;
}

export async function ctx(): Promise<Ctx> {
  const [me, sources, accounts, users, leagues, sports] = await Promise.all([
    refMe(),
    refSources(),
    refAccounts(),
    refUsers(),
    refLeagues(),
    refSports(),
  ]);
  return {
    me,
    sources: new Map(sources.map((s) => [s.id, s])),
    accounts: accounts.filter((a) => a.status !== "disconnected"),
    users: new Map(users.map((u) => [u.id, u])),
    leagues: new Map(leagues.map((l) => [l.id, l.name])),
    sports: new Map(sports.map((s) => [s.id, s.slug])),
  };
}

/** A person's name, or a neutral label when the user list isn't visible to this role. */
export function nameOf(c: Ctx, id: string | null | undefined, fallback = "A teammate"): string {
  if (!id) return "AI draft";
  if (id === c.me.id) return c.me.name;
  return c.users.get(id)?.name ?? fallback;
}
