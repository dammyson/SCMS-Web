// The backend has no notification feed yet, so the bell is built from live server state:
// reviews waiting, your drafts sent back, failed or unknown deliveries, and integration alerts.
// "Read" marks are kept in this browser.
import { ApiError } from "@/lib/api";
import { PLATFORM_LABEL } from "@/lib/format";
import type { AppNotification } from "@/types/domain";
import { ball, bget } from "../backend";
import { getReadIds, markRead } from "../local";
import { refMe } from "../ref";
import { route } from "../router";
import type { BHealth, BJob, BMe, BReviewItem } from "../types";

const soft = <T>(p: Promise<T>, fallback: T) =>
  p.catch((e: unknown) => {
    if (e instanceof ApiError && e.status !== 0 && e.status < 500) return fallback;
    throw e;
  });

export async function notificationsFor(me: BMe): Promise<AppNotification[]> {
  const can = (p: string) => me.permissions.includes(p);
  const [waiting, changes, rejected, failed, unknown, health] = await Promise.all([
    can("approvals:decide") ? soft(ball<BReviewItem>("/approvals", {}, 100), []) : Promise.resolve([]),
    soft(ball<BReviewItem>("/approvals", { state: "changes_requested" }, 100), []),
    soft(ball<BReviewItem>("/approvals", { state: "rejected" }, 100), []),
    soft(
      bget<{ items: BJob[] }>("/publish-jobs", { status: "failed", limit: 50 }).then((x) => x.items),
      [],
    ),
    soft(
      bget<{ items: BJob[] }>("/publish-jobs", { status: "unknown", limit: 50 }).then((x) => x.items),
      [],
    ),
    can("dashboard:read") ? soft(bget<BHealth>("/health/integrations"), null) : Promise.resolve(null),
  ]);
  const read = getReadIds(me.id);
  const out: AppNotification[] = [];
  for (const x of waiting.filter((x) => x.revision.author_id !== me.id))
    out.push({
      id: `review:${x.revision.id}`,
      kind: "approvals",
      title: "Waiting for your review:",
      body: `“${x.revision.headline}”.`,
      createdAt: x.revision.submitted_at ?? x.revision.created_at,
      read: false,
      action: { label: "Review", href: `/approvals/${x.revision.id}` },
    });
  for (const x of [...changes, ...rejected].filter((x) => x.revision.author_id === me.id)) {
    const last = x.approvals[x.approvals.length - 1];
    out.push({
      id: `decision:${last?.id ?? x.revision.id}`,
      kind: "approvals",
      title: x.revision.state === "rejected" ? "Rejected:" : "Changes requested:",
      body: `“${x.revision.headline}”${last?.reason ? ` · ${last.reason}` : ""}`,
      createdAt: last?.reviewed_at ?? x.revision.created_at,
      read: false,
      action: { label: "Open draft", href: `/studio/${x.revision.draft_id}` },
    });
  }
  for (const j of [...failed, ...unknown])
    out.push({
      id: `job:${j.id}:${j.state}`,
      kind: "failures",
      title:
        j.state === "unknown"
          ? `${PLATFORM_LABEL[j.platform]} result unknown`
          : `${PLATFORM_LABEL[j.platform]} delivery failed`,
      body:
        j.safe_error ??
        (j.state === "unknown" ? "Check the platform, then reconcile." : "Open the queue to retry."),
      createdAt: j.created_at,
      read: false,
      action: { label: "Open queue", href: "/queue" },
    });
  for (const a of health?.alerts ?? []) {
    if (a.code === "SOURCE_STALE") {
      const s = health!.sources.find((x) => x.id === a.source_id);
      out.push({
        id: `alert:${a.code}:${a.source_id}`,
        kind: "system",
        title: `${s?.name ?? "A source"} isn't updating`,
        body: s?.last_error ?? "No successful sync recently. No items ≠ no news.",
        createdAt: s?.last_synced_at ?? new Date().toISOString(),
        read: false,
        action: { label: "Open sources", href: `/sources?id=${a.source_id}` },
      });
    } else if (a.code === "TOKEN_EXPIRING" || a.code === "ACCOUNT_UNHEALTHY") {
      const acc = health!.accounts.find((x) => x.id === a.account_id);
      out.push({
        id: `alert:${a.code}:${a.account_id}`,
        kind: "system",
        title: `${acc?.display_name ?? "An account"} ${a.code === "TOKEN_EXPIRING" ? "token expires soon" : "needs reconnecting"}`,
        body: acc?.last_error ?? "Reconnect it before its scheduled posts are due.",
        createdAt: new Date().toISOString(),
        read: false,
        action: { label: "Open accounts", href: `/accounts?reconnect=${a.account_id}` },
      });
    }
  }
  return out
    .map((n) => ({ ...n, read: read.has(n.id) }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export const notificationRoutes = [
  route("get", "/notifications", async ({ query }) => {
    const all = await notificationsFor(await refMe());
    const kind = query.get("kind");
    const counts: Record<string, number> = {
      all: all.length,
      approvals: 0,
      mentions: 0,
      failures: 0,
      system: 0,
    };
    for (const n of all) counts[n.kind] = (counts[n.kind] ?? 0) + 1;
    return {
      items: kind && kind !== "all" ? all.filter((n) => n.kind === kind) : all,
      counts,
      unread: all.filter((n) => !n.read).length,
      nextCursor: null,
    };
  }),
  route("post", "/notifications/read-all", async () => {
    const me = await refMe();
    markRead(
      me.id,
      (await notificationsFor(me)).map((n) => n.id),
    );
    return { ok: true };
  }),
  route("patch", "/notifications/:id", async ({ params }) => {
    const me = await refMe();
    const id = decodeURIComponent(params.id!);
    markRead(me.id, [id]);
    const n = (await notificationsFor(me)).find((x) => x.id === id);
    if (!n) throw new ApiError(404, "not_found", "That notification is no longer current.");
    return n;
  }),
];
