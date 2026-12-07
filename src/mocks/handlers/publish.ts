import { getDb, accountById, draftByRevision, logActivity, platformName, postStatus, publishJob, storyById, nextId } from "../db";
import { backgroundTotals } from "../fixtures.extra";
import { route, json, fail, body, requireUser, requireCan, isResponse, invalid, notFound } from "../util";
import { nameOf } from "../logic";
import { now, nowIso } from "../../lib/clock";
import type { DeliveryJob, Platform, SocialAccount } from "../../types/domain";

const D = getDb;

const jobView = (j: DeliveryJob) => {
  const acc = accountById(j.accountId);
  return { ...j, accountHandle: acc?.handle ?? "Disconnected account", accountName: acc?.displayName ?? platformName(j.platform), accountTokenHealth: acc?.tokenHealth, accountPaused: acc?.paused ?? false };
};

function partials() {
  const byPost = new Map<string, DeliveryJob[]>();
  for (const j of D().jobs) if (j.status !== "cancelled") byPost.set(j.postId, [...(byPost.get(j.postId) ?? []), j]);
  const out = [];
  for (const [postId, jobs] of byPost) {
    const published = jobs.filter((j) => j.status === "published");
    const failed = jobs.filter((j) => j.status === "failed");
    if (published.length && failed.length) {
      const rev = draftByRevision(postId)?.revisions.find((r) => r.id === postId);
      out.push({
        postId,
        title: rev?.headline ?? jobs[0]!.postTitle,
        total: jobs.length,
        published: published.map((j) => j.platform),
        failed: failed.map((j) => ({ jobId: j.id, platform: j.platform, accountId: j.accountId, error: j.lastError, retryEligible: j.retryEligible, tokenHealth: accountById(j.accountId)?.tokenHealth })),
      });
    }
  }
  return out;
}

function retry(j: DeliveryJob): string | undefined {
  const acc = accountById(j.accountId);
  if (!acc || acc.disconnected) return `${platformName(j.platform)} is disconnected. Reconnect it first.`;
  if (acc.tokenHealth === "rejected" || acc.tokenHealth === "expired") return `Reconnect ${platformName(j.platform)} before retrying — its token was ${acc.tokenHealth}.`;
  if (j.status !== "failed" && j.status !== "retry_wait") return `Only failed deliveries can be retried (this one is ${j.status.replace("_", " ")}).`;
  j.status = "queued";
  j.plannedAt = nowIso();
  j.lastError = undefined;
  j.retryEligible = false;
  return undefined;
}

const accountView = (a: SocialAccount) => {
  const jobs = D().jobs.filter((j) => j.accountId === a.id);
  return {
    ...a,
    scheduledCount: jobs.filter((j) => j.status === "scheduled" || j.status === "queued").length + (a.id === "acc-x" ? 11 : a.id === "acc-fb" ? 9 : 3),
    failedCount: jobs.filter((j) => j.status === "failed").length,
    waitingCount: jobs.filter((j) => j.status === "failed" || j.status === "retry_wait").length,
  };
};

export const publishHandlers = [
  // ─── Calendar ─────────────────────────────────────────────────────────
  route("get", "/schedule", ({ request }) => {
    const u = requireUser();
    if (isResponse(u)) return u;
    const p = new URL(request.url).searchParams;
    const from = p.get("from") ? Date.parse(p.get("from")!) : -Infinity;
    const to = p.get("to") ? Date.parse(p.get("to")!) : Infinity;
    const account = p.get("account");
    const items = D()
      .scheduled.filter((s) => Date.parse(s.at) >= from && Date.parse(s.at) < to)
      .filter((s) => !account || s.targets.includes(account as Platform))
      .map((s) => {
        const d = draftByRevision(s.revisionId);
        const rev = d?.revisions.find((r) => r.id === s.revisionId);
        const story = d ? storyById(d.storyId) : undefined;
        const jobs = D().jobs.filter((j) => j.postId === s.revisionId);
        const failedTargets = jobs.filter((j) => j.status === "failed").map((j) => j.platform);
        const warnings = s.targets
          .map((t) => D().accounts.find((a) => a.platform === t && !a.disconnected))
          .filter((a): a is SocialAccount => !!a && a.tokenHealth !== "valid")
          .map((a) => ({ accountId: a.id, platform: a.platform, tokenHealth: a.tokenHealth, tokenExpiresAt: a.tokenExpiresAt }));
        return { ...s, status: postStatus(s), revisionNumber: rev?.number, revisionStatus: rev?.status, league: story?.league ?? "Continental League", draftId: d?.id, failedTargets, warnings, jobs: jobs.map(jobView) };
      })
      .sort((a, b) => a.at.localeCompare(b.at));
    return json({ items, nextCursor: null });
  }),
  route<{ id: string }>("patch", "/schedule/:id", async ({ params, request }) => {
    const u = requireCan("publish.manage", "Only Approvers and Owners can reschedule posts.");
    if (isResponse(u)) return u;
    const post = D().scheduled.find((s) => s.id === params.id);
    if (!post) return notFound("That scheduled post");
    const { at, targets } = await body<{ at?: string; targets?: Platform[] }>(request);
    if (at && Date.parse(at) < now().getTime()) return invalid("That time has passed. Pick a time in the future.");
    if (targets && targets.length === 0) return invalid("Keep at least one target, or cancel the post.");
    const status = postStatus(post);
    if (status === "published" || status === "cancelled") return fail(409, "not_editable", `This post is ${status} and can't be rescheduled.`);
    if (at) post.at = at;
    if (targets) post.targets = targets;
    for (const j of D().jobs.filter((x) => x.postId === post.revisionId)) {
      if (j.status !== "scheduled" && j.status !== "queued") continue;
      if (!post.targets.includes(j.platform)) {
        j.status = "cancelled";
        j.lastError = `Removed from the schedule by ${u.displayName}`;
      } else if (at) j.plannedAt = at;
    }
    for (const t of post.targets) {
      if (!D().jobs.some((j) => j.postId === post.revisionId && j.platform === t && j.status !== "cancelled")) {
        const acc = D().accounts.find((a) => a.platform === t && !a.disconnected);
        if (acc) D().jobs.unshift({ id: nextId("job", "j"), postId: post.revisionId, postTitle: post.title, accountId: acc.id, platform: t, plannedAt: post.at, attempts: 0, status: "scheduled", retryEligible: false });
      }
    }
    logActivity(u, `rescheduled “${post.title}”`, { type: "schedule", id: post.id, label: post.title });
    return json({ ...post, status: postStatus(post) });
  }),
  route<{ id: string }>("delete", "/schedule/:id", () => fail(405, "use_cancel", "Use POST /schedule/:id/cancel")),
  route<{ id: string }>("post", "/schedule/:id/cancel", ({ params }) => {
    const u = requireCan("publish.manage", "Only Approvers and Owners can cancel posts.");
    if (isResponse(u)) return u;
    const post = D().scheduled.find((s) => s.id === params.id);
    if (!post) return notFound("That scheduled post");
    let n = 0;
    for (const j of D().jobs) if (j.postId === post.revisionId && (j.status === "scheduled" || j.status === "queued")) {
      j.status = "cancelled";
      j.lastError = `Cancelled by ${u.displayName}`;
      n += 1;
    }
    post.status = "cancelled";
    logActivity(u, `cancelled “${post.title}” (${n} ${n === 1 ? "job" : "jobs"})`, { type: "schedule", id: post.id, label: post.title });
    return json({ cancelled: n, post: { ...post, status: postStatus(post) } });
  }),

  // ─── Deliveries ───────────────────────────────────────────────────────
  route("get", "/deliveries", () => {
    const u = requireUser();
    if (isResponse(u)) return u;
    const jobs = D().jobs;
    const count = (s: DeliveryJob["status"][]) => jobs.filter((j) => s.includes(j.status)).length;
    return json({
      items: jobs.map(jobView),
      tiles: { scheduled: count(["scheduled", "queued"]) + backgroundTotals.scheduled, publishing: count(["publishing", "retry_wait"]), publishedToday: count(["published"]) + backgroundTotals.publishedToday, failed: count(["failed"]), unknown: count(["unknown"]) },
      partials: partials(),
      unknown: jobs.filter((j) => j.status === "unknown").map(jobView),
      publishing: D().publishing,
      nextCursor: null,
    });
  }),
  route<{ id: string; op: string }>("post", "/deliveries/:id/:op", async ({ params, request }) => {
    const u = requireCan("publish.manage", "Only Approvers and Owners can change deliveries.");
    if (isResponse(u)) return u;
    const j = D().jobs.find((x) => x.id === params.id);
    if (!j) return notFound("That delivery");
    const b = await body<{ posted?: boolean; externalUrl?: string; issue?: string; action?: "delete_repost" | "reply" | "edit"; text?: string }>(request);
    switch (params.op) {
      case "retry": {
        const problem = retry(j);
        if (problem) return fail(409, "not_retryable", problem);
        logActivity(u, `retried ${platformName(j.platform)} for “${j.postTitle}”`, { type: "delivery", id: j.id, label: j.postTitle });
        break;
      }
      case "reconcile": {
        if (j.status !== "unknown") return fail(409, "not_unknown", "Only deliveries with an unknown result need reconciling.");
        j.reconciled = { by: u.id, at: nowIso(), posted: !!b.posted };
        if (b.posted) {
          if (!b.externalUrl?.trim()) return invalid("Paste the post URL or ID so we can link it.");
          publishJob(j);
          const raw = b.externalUrl.trim();
          j.externalUrl = /^https?:/.test(raw) ? raw : undefined;
          j.externalPostId = raw.split("/").filter(Boolean).pop()!.slice(0, 24);
          j.lastError = `Reconciled by ${u.displayName} · linked existing post`;
          logActivity(u, `reconciled ${platformName(j.platform)} for “${j.postTitle}” as posted`, { type: "delivery", id: j.id, label: j.postTitle });
        } else {
          j.status = "failed";
          const problem = retry(j);
          if (problem) return fail(409, "not_retryable", problem);
          logActivity(u, `reconciled ${platformName(j.platform)} for “${j.postTitle}” as not posted · retrying`, { type: "delivery", id: j.id, label: j.postTitle });
        }
        break;
      }
      case "correction": {
        if (j.status !== "published") return fail(409, "not_published", "Only published posts can be corrected.");
        if (!b.issue?.trim()) return invalid("Describe what's wrong.");
        if (!b.action) return invalid("Pick how to correct it.");
        if (b.action === "edit" && j.platform === "x") return invalid("X doesn't allow editing this post. Delete & repost, or reply with a correction.");
        if (b.action !== "delete_repost" && !b.text?.trim()) return invalid("Write the corrected text.");
        const outcome = {
          delete_repost: `Original deleted at ${now().toISOString()} and corrected post queued`,
          reply: "Correction posted as a reply",
          edit: "Post edited in place",
        }[b.action];
        j.correction = { flaggedBy: u.id, at: nowIso(), issue: b.issue.trim(), action: b.action, outcome: outcome.replace(/ at .*? and/, " and") };
        if (b.action === "delete_repost") {
          D().jobs.unshift({ ...j, id: nextId("job", "j"), status: "queued", attempts: 0, plannedAt: nowIso(), externalPostId: undefined, externalUrl: undefined, correction: undefined, lastError: "Corrected repost" });
        }
        logActivity(u, `recorded a correction on ${platformName(j.platform)} for “${j.postTitle}”: ${j.correction.outcome}`, { type: "delivery", id: j.id, label: j.postTitle });
        break;
      }
      case "cancel": {
        if (j.status !== "scheduled" && j.status !== "queued") return fail(409, "not_cancellable", "Only deliveries that haven't started can be cancelled.");
        j.status = "cancelled";
        j.lastError = `Cancelled by ${u.displayName}`;
        logActivity(u, `cancelled ${platformName(j.platform)} for “${j.postTitle}”`, { type: "delivery", id: j.id, label: j.postTitle });
        break;
      }
      default:
        return notFound("That action");
    }
    return json(jobView(j));
  }),
  route<{ postId: string }>("post", "/posts/:postId/retry-failed", ({ params }) => {
    const u = requireCan("publish.manage");
    if (isResponse(u)) return u;
    const failed = D().jobs.filter((j) => j.postId === params.postId && j.status === "failed");
    if (!failed.length) return invalid("No failed targets to retry.");
    const problems = failed.map(retry).filter(Boolean);
    if (problems.length) return fail(409, "not_retryable", problems[0]!);
    logActivity(u, `retried ${failed.length} failed ${failed.length === 1 ? "target" : "targets"} for “${failed[0]!.postTitle}”`, { type: "delivery", id: failed[0]!.id, label: failed[0]!.postTitle });
    return json({ retried: failed.map((j) => j.id) });
  }),
  route("post", "/deliveries/cancel-unsent", async ({ request }) => {
    const u = requireCan("publish.manage", "Only Approvers and Owners can cancel jobs.");
    if (isResponse(u)) return u;
    const { accountId } = await body<{ accountId?: string }>(request);
    let n = 0;
    for (const j of D().jobs) if ((j.status === "scheduled" || j.status === "queued") && (!accountId || j.accountId === accountId)) {
      j.status = "cancelled";
      j.lastError = `Cancelled by ${u.displayName} · unsent jobs cleared`;
      n += 1;
    }
    logActivity(u, `cancelled ${n} unsent ${n === 1 ? "job" : "jobs"}${accountId ? ` for ${accountById(accountId)?.displayName}` : ""}`, { type: "delivery", id: "bulk", label: "Unsent jobs" });
    return json({ cancelled: n });
  }),

  // ─── Accounts ─────────────────────────────────────────────────────────
  route("get", "/accounts", () => {
    const u = requireUser();
    if (isResponse(u)) return u;
    return json({ items: D().accounts.filter((a) => !a.disconnected).map(accountView), nextCursor: null });
  }),
  route("post", "/accounts/connect", async ({ request }) => {
    const u = requireCan("admin.accounts", "Only Owners can connect accounts.");
    if (isResponse(u)) return u;
    const { platform } = await body<{ platform?: Platform }>(request);
    if (!platform) return invalid("Pick a platform.");
    const existing = D().accounts.find((a) => a.platform === platform);
    if (existing && !existing.disconnected) return fail(409, "already_connected", `${platformName(platform)} is already connected.`);
    const exp = new Date(now().getTime() + 60 * 86_400_000).toISOString();
    if (existing) Object.assign(existing, { disconnected: false, tokenHealth: "valid", tokenExpiresAt: exp, lastTestAt: nowIso(), lastTestResult: "passed", lastTestError: undefined, paused: false });
    logActivity(u, `connected ${platformName(platform)}`, { type: "account", id: existing?.id ?? platform, label: platformName(platform) });
    return json(existing ? accountView(existing) : null, 201);
  }),
  route<{ id: string; op: string }>("post", "/accounts/:id/:op", ({ params }) => {
    const acc = accountById(params.id);
    if (!acc || acc.disconnected) return notFound("That account");
    const op = params.op;
    const u = op === "pause" || op === "resume" ? requireCan("publish.pause", "Only Approvers and Owners can pause accounts.") : op === "test" ? requireCan("publish.manage", "Only Approvers and Owners can test connections.") : requireCan("admin.accounts", "Only Owners can reconnect accounts.");
    if (isResponse(u)) return u;
    if (op === "test") {
      acc.lastTestAt = nowIso();
      const bad = acc.tokenHealth === "rejected" || acc.tokenHealth === "expired";
      acc.lastTestResult = bad ? "failed" : "passed";
      acc.lastTestError = bad ? "code 190" : undefined;
      return json({ ok: !bad, account: accountView(acc), message: bad ? `${acc.displayName}: access token rejected (code 190). Reconnect to fix.` : `${acc.displayName}: connection works.` });
    }
    if (op === "reconnect") {
      acc.tokenHealth = "valid";
      acc.tokenExpiresAt = new Date(now().getTime() + 60 * 86_400_000).toISOString();
      acc.lastTestAt = nowIso();
      acc.lastTestResult = "passed";
      acc.lastTestError = undefined;
      for (const j of D().jobs) if (j.accountId === acc.id && j.status === "failed") {
        j.retryEligible = true;
        j.lastError = "Token renewed · ready to retry";
      }
      logActivity(u, `reconnected ${acc.displayName}`, { type: "account", id: acc.id, label: acc.displayName });
      return json({ ok: true, account: accountView(acc), message: `${acc.displayName} reconnected. Failed targets can be retried.` });
    }
    if (op === "pause" || op === "resume") {
      acc.paused = op === "pause";
      logActivity(u, `${op === "pause" ? "paused" : "resumed"} ${acc.displayName}`, { type: "account", id: acc.id, label: acc.displayName });
      return json({ ok: true, account: accountView(acc), message: `${acc.displayName} ${acc.paused ? "paused. Its jobs are held." : "resumed."}` });
    }
    return notFound("That action");
  }),
  route<{ id: string }>("delete", "/accounts/:id", ({ params }) => {
    const u = requireCan("admin.accounts", "Only Owners can disconnect accounts.");
    if (isResponse(u)) return u;
    const acc = accountById(params.id);
    if (!acc || acc.disconnected) return notFound("That account");
    let cancelled = 0;
    for (const j of D().jobs) if (j.accountId === acc.id && (j.status === "scheduled" || j.status === "queued" || j.status === "retry_wait")) {
      j.status = "cancelled";
      j.lastError = `Cancelled · ${acc.displayName} disconnected`;
      cancelled += 1;
    }
    const total = accountView(acc).scheduledCount;
    acc.disconnected = true;
    logActivity(u, `disconnected ${acc.displayName} (${total} scheduled posts cancelled)`, { type: "account", id: acc.id, label: acc.displayName });
    return json({ cancelled: Math.max(cancelled, total) });
  }),

  // ─── Global publishing state ──────────────────────────────────────────
  route("get", "/publishing-state", () => {
    const db = D();
    const held = db.jobs.filter((j) => j.status === "scheduled" || j.status === "queued").length + backgroundTotals.scheduled;
    return json({ ...db.publishing, heldJobs: held, inFlightJobs: db.jobs.filter((j) => j.status === "publishing").length, pausedByName: db.publishing.pausedBy ? nameOf(db.publishing.pausedBy) : undefined, accounts: db.accounts.filter((a) => !a.disconnected).map((a) => ({ id: a.id, platform: a.platform, paused: a.paused })) });
  }),
  route("post", "/publishing/pause", async ({ request }) => {
    const u = requireCan("publish.pause", "Only Owners and Approvers can pause publishing.");
    if (isResponse(u)) return u;
    const { reason, confirm } = await body<{ reason?: string; confirm?: string }>(request);
    if (confirm?.trim().toUpperCase() !== "PAUSE") return invalid("Type PAUSE to confirm.");
    if (!reason) return invalid("Choose a reason. It's logged in Activity.");
    Object.assign(D().publishing, { globalPaused: true, pausedBy: u.id, pausedAt: nowIso(), reason });
    logActivity(u, `paused all publishing: ${reason}`, { type: "publishing", id: "global", label: "All accounts" });
    return json(D().publishing);
  }),
  route("post", "/publishing/resume", () => {
    const u = requireCan("publish.pause", "Only Owners and Approvers can resume publishing.");
    if (isResponse(u)) return u;
    Object.assign(D().publishing, { globalPaused: false, pausedBy: undefined, pausedAt: undefined, reason: undefined });
    logActivity(u, "resumed publishing", { type: "publishing", id: "global", label: "All accounts" });
    return json(D().publishing);
  }),

  // ─── Notifications ────────────────────────────────────────────────────
  route("get", "/notifications", ({ request }) => {
    const u = requireUser();
    if (isResponse(u)) return u;
    const kind = new URL(request.url).searchParams.get("kind");
    const all = D().notifications[u.id] ?? [];
    const counts = { all: all.length, approvals: 0, mentions: 0, failures: 0, system: 0 } as Record<string, number>;
    for (const n of all) counts[n.kind] = (counts[n.kind] ?? 0) + 1;
    return json({ items: (kind && kind !== "all" ? all.filter((n) => n.kind === kind) : all).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), counts, unread: all.filter((n) => !n.read).length, nextCursor: null });
  }),
  route("post", "/notifications/read-all", () => {
    const u = requireUser();
    if (isResponse(u)) return u;
    for (const n of D().notifications[u.id] ?? []) n.read = true;
    return json({ ok: true });
  }),
  route<{ id: string }>("patch", "/notifications/:id", async ({ params, request }) => {
    const u = requireUser();
    if (isResponse(u)) return u;
    const n = (D().notifications[u.id] ?? []).find((x) => x.id === params.id);
    if (!n) return notFound("That notification");
    const { read } = await body<{ read?: boolean }>(request);
    n.read = read ?? true;
    return json(n);
  }),

  // ─── Search (command palette) ─────────────────────────────────────────
  route("get", "/search", ({ request }) => {
    const u = requireUser();
    if (isResponse(u)) return u;
    const q = (new URL(request.url).searchParams.get("q") ?? "").trim().toLowerCase();
    if (!q) return json({ stories: [], posts: [], people: [] });
    const stories = D().stories.filter((s) => s.title.toLowerCase().includes(q) && s.status !== "rejected").slice(0, 5).map((s) => ({ id: s.id, title: s.title, status: s.status, category: s.category, assignee: s.assigneeId ? nameOf(s.assigneeId) : undefined }));
    const posts = D().approvals.filter((a) => a.title.toLowerCase().includes(q)).slice(0, 5).map((a) => ({ id: a.id, title: a.title, status: a.status, targets: a.targets, draftId: a.draftId }));
    const people = D().users.filter((x) => `${x.fullName} ${x.displayName}`.toLowerCase().includes(q)).slice(0, 5).map((x) => ({ id: x.id, name: x.displayName, role: x.role, desk: x.desk }));
    return json({ stories, posts, people });
  }),

  route("get", "/users", () => json({ items: D().users.map((x) => ({ id: x.id, name: x.displayName, role: x.role })), nextCursor: null })),
];

