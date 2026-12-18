// Usage & Cost, Integration Health, Pull Schedule, Analytics and Activity Log on the backend's /usage,
// /health/integrations, /ingest/schedule, /analytics (+ /analytics/refresh) and /audit-events endpoints.
import type { Platform } from "@/types/domain";
import { bget, bpost } from "../backend";
import { ctx, nameOf } from "../ref";
import { route } from "../router";
import type { BAudit, BHealth } from "../types";
import { auditLabel } from "./monitor";

// ─── Usage & Cost ─────────────────────────────────────────────────────────
export interface UsageMonth {
  month: string;
  ai_runs: number;
  ai_failed: number;
  input_tokens: number;
  output_tokens: number;
  ai_cost: number;
  renders: number;
}
export interface Budget {
  limit: number;
  used: number;
  used_percent: number;
  projected: number;
  projected_percent: number;
}
export interface Usage {
  generated_at: string;
  currency: string;
  model: { provider: string; name: string; input_cost_per_mtok: number; output_cost_per_mtok: number };
  this_month: UsageMonth & {
    projected_ai_cost: number;
    days_elapsed: number;
    days_in_month: number;
    posts_published: Partial<Record<Platform, number>>;
  };
  budgets: { ai_cost: Budget | null; renders: Budget | null };
  monthly: UsageMonth[];
  daily: Array<{ day: number; cost: number; runs: number; renders: number }>;
  by_purpose: Array<{
    purpose: string;
    runs: number;
    failed: number;
    input_tokens: number;
    output_tokens: number;
    cost: number;
  }>;
  by_model: Array<{ model: string; runs: number; cost: number }>;
  media_host: {
    configured: boolean;
    ok?: boolean;
    plan?: string;
    problem?: string;
    credits?: { used: number | null; limit: number | null; used_percent: number | null } | null;
  };
}

// ─── Integration Health ───────────────────────────────────────────────────
export interface HealthRates {
  window_days: number;
  platforms: Array<{
    platform: Platform;
    published: number;
    failed: number;
    unknown: number;
    pending: number;
  }>;
  jobs: Array<{
    kind: string;
    succeeded: number;
    failed: number;
    last_error: string | null;
    last_failed_at: string | null;
  }>;
  ai: { succeeded: number; failed: number; last_error: string | null; provider: string };
  media_host: { cloudinary_configured: boolean };
}
export type Health = BHealth & {
  checked_at: string;
  publish_mode: string;
  live_platforms: Platform[];
  queue: { oldest_unsent_event_at: string | null; unknown_deliveries: number; failed_last_24h: number };
  rates: HealthRates;
  accounts: Array<BHealth["accounts"][number] & { expires_at: string | null }>;
};

// ─── Analytics ────────────────────────────────────────────────────────────
export interface AnalyticsPost {
  job_id: string;
  platform: Platform;
  account_id: string;
  account: string;
  remote_url: string | null;
  published_at: string;
  metrics: Record<string, number | null>;
  measured_at: string | null;
  headline: string | null;
  template: string;
}
export interface Analytics {
  range: { from: string; to: string };
  posts: AnalyticsPost[];
  totals: Record<string, number>;
  unavailable_metrics: string[];
  freshness: { latest_measured_at: string | null };
}

// ─── Activity Log ─────────────────────────────────────────────────────────
export interface ActivityRow {
  id: string;
  at: string;
  actor: string;
  actorId: string | null;
  action: string;
  rawAction: string;
  entityType: string;
  entityId: string | null;
  summary: Record<string, unknown>;
}

const SECRETISH = /token|secret|password|key|hash/i;
/** Audit summaries never hold secrets, but don't display anything that looks like one. */
const safeSummary = (s: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(s ?? {}).filter(([k]) => !SECRETISH.test(k) || k === "content_hash"));

// ─── Pull Schedule ────────────────────────────────────────────────────────
export type PullStatus = "on_time" | "overdue" | "failing" | "waiting" | "off";
export interface PullRun {
  state: string;
  started_at: string;
  ended_at: string | null;
  items_new: number;
  items_duplicate: number;
  error: string | null;
}
export interface PullFeed {
  id: string;
  name: string;
  kind: string;
  enabled: boolean;
  poll_minutes: number;
  last_synced_at: string | null;
  next_due_at: string | null;
  overdue_minutes: number;
  status: PullStatus;
  last_error: string | null;
  expected_24h: number;
  ran_24h: number;
  succeeded_24h: number;
  failed_24h: number;
  missed_24h: number;
  new_items_24h: number;
  last_run: PullRun | null;
}
export interface PullSchedule {
  checked_at: string;
  scheduler: { last_tick_at: string | null; tick_seconds: number; running: boolean };
  totals: {
    expected_24h: number;
    ran_24h: number;
    succeeded_24h: number;
    failed_24h: number;
    missed_24h: number;
    new_items_24h: number;
    on_schedule_percent: number | null;
  };
  next_pull: { source_id: string; name: string; at: string } | null;
  sources: PullFeed[];
  hourly: { hour: string; ran: number; failed: number; expected: number }[];
  recent_runs: (PullRun & {
    id: string;
    source_id: string;
    source_name: string;
    duration_ms: number | null;
  })[];
  x: {
    monitoring_enabled: boolean;
    interval_minutes: number;
    last_run_at: string | null;
    next_run_at: string | null;
    paused_until: string | null;
    pause_reason: string | null;
    token_configured: boolean;
    accounts: { total: number; enabled: number; verified: number; pending: number; failing: number };
    spent_today_usd: number;
    daily_budget_usd: number;
    posts_today: number;
  };
}

export const insightRoutes = [
  route("get", "/insights/pulls", async () => bget<PullSchedule>("/ingest/schedule")),
  route("get", "/insights/usage", async ({ query }) =>
    bget<Usage>("/usage", { months: query.get("months") ?? 6 }),
  ),
  route("get", "/insights/health", async () => bget<Health>("/health/integrations")),
  route("get", "/insights/analytics", async ({ query }) => {
    const days = Number(query.get("days") ?? 30);
    const from = new Date(Date.now() - days * 86_400_000).toISOString();
    const [a, c] = await Promise.all([bget<Analytics>("/analytics", { from }), ctx()]);
    const names = new Map(c.accounts.map((x) => [x.id, x.display_name]));
    return {
      ...a,
      posts: a.posts.map((p) => ({ ...p, account: names.get(p.account_id) ?? p.platform })),
    } satisfies Analytics;
  }),
  route("post", "/insights/analytics/refresh", async () =>
    bpost<{ collected: number; measured_at: string }>("/analytics/refresh"),
  ),
  route("get", "/insights/activity", async ({ query }) => {
    const params: Record<string, unknown> = { limit: 50 };
    for (const k of ["cursor", "entity_type", "actor_id", "action"])
      if (query.get(k)) params[k] = query.get(k);
    const days = Number(query.get("days") ?? 0);
    if (days) params.from = new Date(Date.now() - days * 86_400_000).toISOString();
    const [page, c] = await Promise.all([
      bget<{ items: BAudit[]; next_cursor: string | null }>("/audit-events", params),
      ctx(),
    ]);
    const people = [...c.users.values()].map((u) => ({ id: u.id, name: u.name }));
    if (!people.some((p) => p.id === c.me.id)) people.unshift({ id: c.me.id, name: c.me.name });
    return {
      next: page.next_cursor,
      people,
      rows: page.items.map((a): ActivityRow => ({
        id: a.id,
        at: a.created_at,
        actor: a.actor_id ? nameOf(c, a.actor_id) : "System",
        actorId: a.actor_id,
        action: auditLabel(a),
        rawAction: a.action,
        entityType: a.entity_type,
        entityId: a.entity_id,
        summary: safeSummary(a.summary),
      })),
    };
  }),
];
