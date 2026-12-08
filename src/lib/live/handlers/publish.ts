// Calendar, Publish Queue, Social Accounts and the global publishing pause.
// A "post" in the UI is one approved revision; each of its targets is a backend publish job.
import { ApiError } from "@/lib/api";
import { PLATFORM_LABEL } from "@/lib/format";
import type { Platform, PublishingState } from "@/types/domain";
import { ball, bget, bpatch, bpost, newKey } from "../backend";
import { mapAccount, mapJob, postStatusOf, tokenHealth } from "../map";
import { ctx, invalidateRef, nameOf, refAccounts, type Ctx } from "../ref";
import { invalid, route, type LiveReq } from "../router";
import type { BAccount, BAccountVerify, BDashboard, BJob, BRevision } from "../types";
import { titlesFor } from "./create";

const UNSENT = new Set<BJob["state"]>(["scheduled", "queued", "retry_wait"]);
const CANCELLABLE = new Set<BJob["state"]>(["scheduled", "queued", "retry_wait"]);

async function allJobs(query: Record<string, unknown> = {}) {
  return ball<BJob>("/publish-jobs", query, 500);
}

async function jobViews(jobs: BJob[], c?: Ctx) {
  const [cx, titles] = await Promise.all([c ?? ctx(), titlesFor(jobs.map((j) => j.revision_id))]);
  return jobs.map((j) => mapJob(j, cx, titles));
}

export async function publishingState(): Promise<
  PublishingState & {
    pausedByName?: string;
    accounts: Array<{ id: string; platform: string; paused: boolean }>;
  }
> {
  const [dash, c, upcoming] = await Promise.all([
    bget<BDashboard>("/dashboard", { hours: 1 }),
    ctx(),
    allJobs({ from: new Date(Date.now() - 86_400_000).toISOString() }).catch(() => [] as BJob[]),
  ]);
  const p = dash.publishing;
  return {
    globalPaused: !!p.paused,
    pausedBy: p.paused ? p.by : undefined,
    pausedAt: p.paused ? p.at : undefined,
    reason: p.paused ? p.reason : undefined,
    pausedByName: p.paused && p.by ? nameOf(c, p.by) : undefined,
    heldJobs: upcoming.filter((j) => UNSENT.has(j.state)).length,
    inFlightJobs: upcoming.filter((j) => j.state === "publishing").length,
    accounts: c.accounts.map((a) => ({ id: a.id, platform: a.platform, paused: a.status === "paused" })),
  };
}

// ─── Calendar ────────────────────────────────────────────────────────────
async function schedule(r: LiveReq) {
  const from = r.query.get("from") ?? undefined;
  const to = r.query.get("to") ?? undefined;
  const account = r.query.get("account") as Platform | null;
  const [jobs, c] = await Promise.all([allJobs({ from, to }), ctx()]);
  const byRev = new Map<string, BJob[]>();
  for (const j of jobs) byRev.set(j.revision_id, [...(byRev.get(j.revision_id) ?? []), j]);
  const revs = new Map<string, BRevision>();
  await Promise.all(
    [...byRev.keys()].map((id) =>
      bget<BRevision>(`/revisions/${id}`)
        .then((x) => revs.set(id, x))
        .catch(() => undefined),
    ),
  );
  const views = await jobViews(jobs, c);
  const items = [...byRev.entries()]
    .map(([revId, js]) => {
      const live = js.filter((j) => j.state !== "cancelled");
      const shown = live.length ? live : js;
      const targets = [...new Set(shown.map((j) => j.platform))];
      const rev = revs.get(revId);
      return {
        id: revId,
        title: rev?.headline ?? "Post",
        at: shown.map((j) => j.scheduled_at).sort()[0]!,
        targets,
        status: postStatusOf(js.map((j) => ({ status: j.state }))),
        revisionId: revId,
        revisionNumber: rev?.number,
        revisionStatus: rev
          ? rev.state === "rejected"
            ? ("changes_requested" as const)
            : rev.state
          : undefined,
        league: "—",
        draftId: rev?.draft_id,
        failedTargets: js.filter((j) => j.state === "failed").map((j) => j.platform),
        warnings: c.accounts
          .filter((a) => targets.includes(a.platform) && tokenHealth(a) !== "valid")
          .map((a) => ({
            accountId: a.id,
            platform: a.platform,
            tokenHealth: tokenHealth(a),
            tokenExpiresAt: a.expires_at ?? undefined,
          })),
        jobs: views.filter((v) => v.postId === revId),
      };
    })
    .filter((s) => !account || s.targets.includes(account))
    .sort((a, b) => a.at.localeCompare(b.at));
  return { items, nextCursor: null };
}

async function reschedule(r: LiveReq) {
  const revId = r.params.id!;
  const { at, targets } = (r.body ?? {}) as { at?: string; targets?: Platform[] };
  if (at && Date.parse(at) < Date.now()) return invalid("That time has passed. Pick a time in the future.");
  if (targets && targets.length === 0) return invalid("Keep at least one target, or cancel the post.");
  const [jobs, c] = await Promise.all([allJobs({ revision_id: revId }), ctx()]);
  const live = jobs.filter((j) => j.state !== "cancelled");
  const status = postStatusOf(jobs.map((j) => ({ status: j.state })));
  if (status === "published" || status === "cancelled")
    throw new ApiError(409, "not_editable", `This post is ${status} and can't be rescheduled.`);
  for (const j of live) {
    if (!UNSENT.has(j.state)) continue;
    if (targets && !targets.includes(j.platform))
      await bpost(`/publish-jobs/${j.id}/cancel`, { reason: "Removed from the schedule" });
    else if (at) await bpatch(`/publish-jobs/${j.id}`, { expected_version: j.version, scheduled_at: at });
  }
  const add = (targets ?? []).filter((t) => !live.some((j) => j.platform === t));
  if (add.length) {
    const ids = add
      .map((p) => c.accounts.find((a) => a.platform === p && a.status === "active")?.id)
      .filter((x): x is string => !!x);
    if (ids.length < add.length)
      throw new ApiError(
        409,
        "no_account",
        `No active account for ${add
          .filter((p) => !c.accounts.some((a) => a.platform === p && a.status === "active"))
          .map((p) => PLATFORM_LABEL[p])
          .join(", ")}.`,
      );
    await bpost(
      "/publish-jobs",
      { revision_id: revId, account_ids: ids, scheduled_at: at ?? live.map((j) => j.scheduled_at).sort()[0] },
      { "Idempotency-Key": newKey() },
    );
  }
  const after = await allJobs({ revision_id: revId });
  const shown = after.filter((j) => j.state !== "cancelled");
  return {
    id: revId,
    title: (await titlesFor([revId])).get(revId) ?? "Post",
    at: (shown[0] ?? after[0])!.scheduled_at,
    targets: [...new Set(shown.map((j) => j.platform))],
    status: postStatusOf(after.map((j) => ({ status: j.state }))),
    revisionId: revId,
  };
}

async function cancelPost(r: LiveReq) {
  const revId = r.params.id!;
  const jobs = await allJobs({ revision_id: revId });
  let n = 0;
  for (const j of jobs.filter((x) => CANCELLABLE.has(x.state))) {
    await bpost(`/publish-jobs/${j.id}/cancel`, { reason: "Cancelled from the calendar" });
    n += 1;
  }
  const after = await allJobs({ revision_id: revId });
  return {
    cancelled: n,
    post: {
      id: revId,
      title: (await titlesFor([revId])).get(revId) ?? "Post",
      at: after[0]?.scheduled_at,
      targets: [...new Set(after.map((j) => j.platform))],
      status: postStatusOf(after.map((j) => ({ status: j.state }))),
      revisionId: revId,
    },
  };
}

// ─── Queue ───────────────────────────────────────────────────────────────
async function deliveries() {
  const [jobs, c, state] = await Promise.all([allJobs(), ctx(), publishingState()]);
  const views = await jobViews(jobs, c);
  const count = (s: BJob["state"][]) => jobs.filter((j) => s.includes(j.state)).length;
  const today = new Date().toDateString();
  const byPost = new Map<string, typeof views>();
  for (const v of views)
    if (v.status !== "cancelled") byPost.set(v.postId, [...(byPost.get(v.postId) ?? []), v]);
  const partials = [...byPost.entries()]
    .filter(([, js]) => js.some((j) => j.status === "published") && js.some((j) => j.status === "failed"))
    .map(([postId, js]) => ({
      postId,
      title: js[0]!.postTitle,
      total: js.length,
      published: js.filter((j) => j.status === "published").map((j) => j.platform),
      failed: js
        .filter((j) => j.status === "failed")
        .map((j) => ({
          jobId: j.id,
          platform: j.platform,
          accountId: j.accountId,
          error: j.lastError,
          retryEligible: j.retryEligible,
          tokenHealth: j.accountTokenHealth,
        })),
    }));
  return {
    items: views.sort((a, b) => b.plannedAt.localeCompare(a.plannedAt)),
    tiles: {
      scheduled: count(["scheduled", "queued"]),
      publishing: count(["publishing", "retry_wait"]),
      publishedToday: jobs.filter(
        (j) => j.state === "published" && j.published_at && new Date(j.published_at).toDateString() === today,
      ).length,
      failed: count(["failed"]),
      unknown: count(["unknown"]),
    },
    partials,
    unknown: views.filter((v) => v.status === "unknown"),
    publishing: state,
    nextCursor: null,
  };
}

async function oneJobView(id: string) {
  const [j] = await jobViews([await bget<BJob>(`/publish-jobs/${id}`)]);
  return j!;
}

async function deliveryOp(r: LiveReq) {
  const { id, op } = r.params as { id: string; op: string };
  const b = r.body ?? {};
  const j = await bget<BJob>(`/publish-jobs/${id}`);
  switch (op) {
    case "retry":
      await bpost(`/publish-jobs/${id}/retry`);
      break;
    case "cancel":
      if (!CANCELLABLE.has(j.state))
        throw new ApiError(409, "not_cancellable", "Only deliveries that haven't started can be cancelled.");
      await bpost(`/publish-jobs/${id}/cancel`, { reason: "Cancelled from the Publish Queue" });
      break;
    case "reconcile": {
      if (j.state !== "unknown")
        throw new ApiError(409, "not_unknown", "Only deliveries with an unknown result need reconciling.");
      if (b.posted) {
        const raw = String(b.externalUrl ?? "").trim();
        if (!raw) return invalid("Paste the post URL or ID so we can link it.");
        const isUrl = /^https?:\/\//.test(raw);
        await bpost(`/publish-jobs/${id}/reconcile`, {
          outcome: "published",
          remote_url: isUrl ? raw : undefined,
          remote_post_id: (isUrl ? raw.split("/").filter(Boolean).pop() : raw)?.slice(0, 128),
          note: "Linked to the existing post",
        });
      } else {
        await bpost(`/publish-jobs/${id}/reconcile`, {
          outcome: "failed",
          note: "Checked the platform: not posted",
        });
        await bpost(`/publish-jobs/${id}/retry`);
      }
      break;
    }
    case "correction":
      throw new ApiError(
        501,
        "not_available",
        "Corrections need a corrected, re-approved revision. Edit the draft, get it approved, then publish it as a new post.",
      );
    default:
      return invalid("Unknown action.");
  }
  return oneJobView(id);
}

// ─── Accounts ────────────────────────────────────────────────────────────
/** Platform sign-in happens in a separate window; we wait for it to close, then reload accounts. */
async function oauth(platform: Platform): Promise<void> {
  const { authorize_url } = await bpost<{ authorize_url: string }>(`/social-accounts/connect/${platform}`);
  const w = window.open(authorize_url, "sm-connect", "width=560,height=720");
  if (!w)
    throw new ApiError(
      400,
      "popup_blocked",
      `Allow pop-ups for this site to sign in to ${PLATFORM_LABEL[platform]}, then try again.`,
    );
  const started = Date.now();
  while (!w.closed && Date.now() - started < 5 * 60_000) await new Promise((res) => setTimeout(res, 500));
  invalidateRef("accounts");
}

async function accountOp(r: LiveReq) {
  const { id, op } = r.params as { id: string; op: string };
  const accounts = await refAccounts();
  const a = accounts.find((x) => x.id === id && x.status !== "disconnected");
  if (!a) throw new ApiError(404, "not_found", "That account doesn't exist or was removed.");
  const name = a.display_name || PLATFORM_LABEL[a.platform];
  const view = async () => {
    invalidateRef("accounts");
    const fresh = (await refAccounts()).find((x) => x.id === id) ?? a;
    return mapAccount(fresh, await allJobs({ account_id: id }).catch(() => []));
  };
  if (op === "test") {
    // Read-only check with the platform (the server refreshes the token first if due). Never posts.
    const v = await bpost<BAccountVerify>(`/social-accounts/${id}/verify`, {});
    const who = v.identity ?? name;
    const ok = v.ok && a.status !== "paused";
    return {
      ok,
      account: await view(),
      message: !v.ok
        ? `${who}: ${v.message ?? v.error_code ?? "the platform refused the token"}. Reconnect to fix.`
        : a.status === "paused"
          ? `${who}: connected, but paused.`
          : `${who}: connected${v.checked ? ", token accepted by the platform" : ""}${v.refreshed ? " (token renewed)" : ""}.`,
    };
  }
  if (op === "reconnect") {
    await oauth(a.platform);
    const v = await view();
    const ok = v.tokenHealth === "valid" || v.tokenHealth === "expiring";
    return {
      ok,
      account: v,
      message: ok
        ? `${name} reconnected. Failed targets can be retried.`
        : `${name} wasn't reconnected. Try again.`,
    };
  }
  if (op === "pause" || op === "resume") {
    await bpost(`/social-accounts/${id}/${op}`, {
      reason: op === "pause" ? "Paused from the newsroom UI" : "Resumed from the newsroom UI",
    });
    const v = await view();
    return {
      ok: true,
      account: v,
      message: `${name} ${op === "pause" ? "paused. Its jobs are held." : "resumed."}`,
    };
  }
  return invalid("Unknown action.");
}

export const publishRoutes = [
  route("get", "/schedule", schedule),
  route("patch", "/schedule/:id", reschedule),
  route("post", "/schedule/:id/cancel", cancelPost),
  route("delete", "/schedule/:id", async () => {
    throw new ApiError(405, "use_cancel", "Use Cancel post.");
  }),

  route("get", "/deliveries", deliveries),
  route("post", "/deliveries/cancel-unsent", async ({ body }) => {
    const jobs = (await allJobs(body?.accountId ? { account_id: body.accountId } : {})).filter((j) =>
      CANCELLABLE.has(j.state),
    );
    for (const j of jobs) await bpost(`/publish-jobs/${j.id}/cancel`, { reason: "Unsent jobs cleared" });
    return { cancelled: jobs.length };
  }),
  route("post", "/deliveries/:id/:op", deliveryOp),
  route("post", "/posts/:postId/retry-failed", async ({ params }) => {
    const failed = (await allJobs({ revision_id: params.postId, status: "failed" })).filter(
      (j) => j.state === "failed",
    );
    if (!failed.length) return invalid("No failed targets to retry.");
    for (const j of failed) await bpost(`/publish-jobs/${j.id}/retry`);
    return { retried: failed.map((j) => j.id) };
  }),

  route("get", "/accounts", async () => {
    invalidateRef("accounts");
    const [accounts, jobs] = await Promise.all([refAccounts(), allJobs().catch(() => [] as BJob[])]);
    return {
      items: accounts.filter((a: BAccount) => a.status !== "disconnected").map((a) => mapAccount(a, jobs)),
      nextCursor: null,
    };
  }),
  route("post", "/accounts/connect", async ({ body }) => {
    const platform = body?.platform as Platform | undefined;
    if (!platform) return invalid("Pick a platform.");
    await oauth(platform);
    const a = (await refAccounts()).find((x) => x.platform === platform && x.status === "active");
    if (!a)
      throw new ApiError(
        409,
        "not_connected",
        `${PLATFORM_LABEL[platform]} wasn't connected. Finish signing in in the pop-up window, then try again.`,
      );
    return mapAccount(a);
  }),
  route("post", "/accounts/:id/:op", accountOp),
  route("delete", "/accounts/:id", async ({ params }) => {
    const res = await bpost<{ cancelled_jobs: number }>(`/social-accounts/${params.id}/disconnect`);
    invalidateRef("accounts");
    return { cancelled: res.cancelled_jobs };
  }),

  route("get", "/publishing-state", publishingState),
  route("post", "/publishing/pause", async ({ body }) => {
    if (
      String(body?.confirm ?? "")
        .trim()
        .toUpperCase() !== "PAUSE"
    )
      return invalid("Type PAUSE to confirm.");
    if (!body?.reason) return invalid("Choose a reason. It's logged in Activity.");
    await bpost("/publishing/pause", { reason: String(body.reason).padEnd(3, ".") });
    return publishingState();
  }),
  route("post", "/publishing/resume", async () => {
    await bpost("/publishing/resume", { reason: "Resumed from the newsroom UI" });
    return publishingState();
  }),
];
