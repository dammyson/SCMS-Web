// Overview, Live News, Sources and Stories.
import { ApiError } from "@/lib/api";
import { hhmm } from "@/lib/time";
import { PLATFORM_LABEL } from "@/lib/format";
import type { ActivityEntry, Claim, Source, Story } from "@/types/domain";
import { ball, bget, bpatch, bpost, waitForJob } from "../backend";
import { getNewsSeenAt, setNewsSeenAt } from "../local";
import { mapAccount, mapItem, mapSource, mapStory, tokenHealth } from "../map";
import { ctx, invalidateRef, nameOf, refMe, refSources, type Ctx } from "../ref";
import { invalid, notAvailable, route, type LiveReq } from "../router";
import type {
  BAudit,
  BDashboard,
  BDraft,
  BItem,
  BJob,
  BReviewItem,
  BSource,
  BStory,
  BStoryDetail,
} from "../types";
import { notificationsFor } from "./notifications";

// ─── Shared helpers ──────────────────────────────────────────────────────
export async function storyDetail(id: string, c?: Ctx) {
  const [s, cx] = await Promise.all([bget<BStoryDetail>(`/stories/${id}`), c ?? ctx()]);
  return { raw: s, story: mapStory(s, cx), c: cx };
}

async function storyPayload(id: string) {
  const { raw, story, c } = await storyDetail(id);
  const drafts = await Promise.all(raw.drafts.map((d) => bget<BDraft>(`/drafts/${d}`).catch(() => null)));
  return {
    ...story,
    drafts: drafts
      .filter((d): d is BDraft => !!d && d.revisions.length > 0)
      .map((d) => {
        const r = d.revisions[d.revisions.length - 1]!;
        return {
          id: d.id,
          revision: r.number,
          status: r.state === "rejected" ? ("changes_requested" as const) : r.state,
        };
      }),
    sourceCount: new Set(raw.items.map((i) => i.source_id)).size,
    itemCount: raw.items.length,
    assigneeName: raw.assignee_id ? nameOf(c, raw.assignee_id) : undefined,
  };
}

const q = (v: unknown) => (v ? ` “${String(v)}”` : "");
const PHRASES: Record<string, (s: Record<string, unknown>) => string> = {
  "user.login": () => "signed in",
  "user.invited": (s) => `invited ${String(s.email ?? "a new teammate")}`,
  "user.activated": () => "joined the newsroom",
  "user.updated": () => "updated a teammate's access",
  "source.created": (s) => `added source${q(s.name)}`,
  "source.updated": () => "updated a source",
  "source.tested": (s) => `tested a source${s.ok === false ? " (failed)" : ""}`,
  "story.created": () => "created a story",
  "story.updated": (s) => `updated a story${s.reason ? `: ${String(s.reason)}` : ""}`,
  "story.merged": () => "merged two stories",
  "story.split": () => "split a story",
  "claim.decided": (s) =>
    `marked a fact ${String((s.after as { status?: string } | undefined)?.status ?? "reviewed")}`,
  "draft.created": () => "started a draft",
  "revision.submitted": () => "submitted a revision for review",
  "revision.approve": () => "approved a revision",
  "revision.reject": (s) => `rejected a revision${s.reason ? `: ${String(s.reason)}` : ""}`,
  "revision.request_changes": () => "requested changes on a revision",
  "publish_job.created": () => "scheduled a post",
  "publish_job.published": () => "published a post",
  "publish_job.failed": () => "couldn't publish a post",
  "publish_job.cancelled": () => "cancelled a scheduled post",
  "publish_job.retried": () => "retried a delivery",
  "publish_job.reconciled": () => "reconciled a delivery",
  "publishing.paused": (s) => `paused all publishing${s.reason ? `: ${String(s.reason)}` : ""}`,
  "publishing.resumed": () => "resumed publishing",
  "social_account.connected": (s) => `connected${q(s.display_name)}`,
  "social_account.disconnected": () => "disconnected an account",
  "social_account.paused": () => "paused an account",
  "social_account.resumed": () => "resumed an account",
};

export const auditLabel = (a: BAudit): string =>
  PHRASES[a.action]?.(a.summary ?? {}) ??
  `${a.action.split(".").pop()!.replace(/_/g, " ")} ${a.entity_type.replace(/_/g, " ")}`;

async function activity(limit: number): Promise<ActivityEntry[]> {
  const c = await ctx();
  let events: BAudit[] = [];
  if (!c.me.permissions.includes("audit:read")) return [];
  try {
    events = (await bget<{ items: BAudit[] }>("/audit-events", { limit })).items;
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 403)) throw e;
  }
  return events.map((a) => ({
    id: a.id,
    actorId: a.actor_id ?? "system",
    actorLabel: a.actor_id ? nameOf(c, a.actor_id) : "System",
    action: auditLabel(a),
    subject: {
      type: a.entity_type,
      id: a.entity_id ?? "",
      label: ((a.summary?.title ?? a.summary?.name ?? a.entity_type) as string) || a.entity_type,
    },
    at: a.created_at,
    correlationId: a.correlation_id ?? a.id,
  }));
}

// ─── Live News ───────────────────────────────────────────────────────────
const FRESHNESS_MS: Record<string, number> = {
  "1h": 3_600_000,
  "2h": 7_200_000,
  "6h": 21_600_000,
  "24h": 86_400_000,
};

async function items(r: LiveReq) {
  const p = r.query;
  const list = (k: string) => (p.get(k) ? p.get(k)!.split(",") : []);
  const q = (p.get("q") ?? "").trim();
  const [raw, c] = await Promise.all([
    ball<BItem & { story_id?: string | null }>("/source-items", q ? { q } : {}, 300),
    ctx(),
  ]);
  const storyOf = new Map(raw.filter((i) => i.story_id).map((i) => [i.id, i.story_id!]));
  const rows = raw.map((i) => mapItem(i, c, storyOf));
  const asOf = p.get("asOf") ? Date.parse(p.get("asOf")!) : Infinity;
  const leagues = list("league");
  const tiers = list("tier").map(Number);
  const statuses = list("status");
  const assignee = list("assignee");
  const freshness = p.get("freshness");
  const now = Date.now();
  const matches = (it: (typeof rows)[number]) => {
    if (leagues.length && !leagues.includes(it.league ?? "")) return false;
    if (tiers.length && !tiers.includes(it.tier)) return false;
    if (statuses.length && !statuses.includes(it.status)) return false;
    if (assignee.length && !assignee.includes("unassigned")) return false;
    if (freshness && FRESHNESS_MS[freshness] && now - Date.parse(it.receivedAt) > FRESHNESS_MS[freshness])
      return false;
    return true;
  };
  const all = rows.filter(matches);
  const visible = all.filter((it) => Date.parse(it.receivedAt) <= asOf);
  const [field, dir] = (p.get("sort") ?? "received:desc").split(":");
  const key = field === "published" ? "publishedAt" : "receivedAt";
  visible.sort((a, b) => (dir === "asc" ? a[key].localeCompare(b[key]) : b[key].localeCompare(a[key])));
  const pageSize = Number(p.get("pageSize") ?? 25);
  const page = Math.max(1, Number(p.get("page") ?? 1));
  const failing = [...c.sources.values()].filter((s) => s.enabled && s.last_error);
  return {
    items: visible.slice((page - 1) * pageSize, page * pageSize),
    total: visible.length,
    totalItems: visible.length,
    page,
    pageSize,
    newCount: all.length - visible.length,
    sourceCount: c.sources.size,
    nextCursor: page * pageSize < visible.length ? String(page + 1) : null,
    failingSources: failing.map((s) => ({
      id: s.id,
      name: s.name,
      lastSuccessAt: s.last_synced_at ?? undefined,
      lastError: s.last_error ?? undefined,
    })),
    facets: {
      leagues: [...new Set(rows.map((i) => i.league).filter((x): x is string => !!x))],
      languages: ["en"],
      assignees: [],
    },
  };
}

// ─── Sources ─────────────────────────────────────────────────────────────
function sourceBody(b: Partial<Source>, existing?: BSource) {
  const rights = b.rights ?? (existing ? undefined : "reference_only");
  const policy = rights
    ? {
        ...(existing?.rights_policy ?? {}),
        store_excerpt: rights === "facts_and_data" || rights === "link_and_headline",
        allow_model_input:
          rights === "facts_and_data" || rights === "link_only" || rights === "link_and_headline",
        commercial_use: rights === "facts_and_data",
      }
    : undefined;
  const ref = b.credentialRef?.trim();
  return {
    ...(b.name !== undefined ? { name: b.name.trim() } : {}),
    ...(b.enabled !== undefined ? { enabled: b.enabled } : {}),
    ...(b.tier !== undefined ? { tier: b.tier } : {}),
    ...(b.pollIntervalSec !== undefined ? { poll_seconds: Math.max(60, b.pollIntervalSec) } : {}),
    ...(policy ? { rights_policy: policy } : {}),
    ...(ref && ref !== "Stored reference (hidden)" ? { secret_ref: ref } : {}),
  };
}

async function sourceOp(r: LiveReq) {
  const { id, op } = r.params as { id: string; op: string };
  const s = await bget<BSource>(`/sources/${id}`);
  if (op === "test") {
    const res = await bpost<{ ok: boolean; error?: string; items?: number }>(`/sources/${id}/test`);
    invalidateRef("sources");
    const fresh = mapSource(await bget<BSource>(`/sources/${id}`));
    return {
      ok: res.ok,
      source: fresh,
      message: res.ok
        ? "Connection works. Credentials and feed format look right."
        : `${res.error ?? "The feed host didn't respond"}.`,
    };
  }
  if (op === "sync") {
    const job = await waitForJob((await bpost<{ job_id: string }>(`/sources/${id}/sync`)).job_id);
    invalidateRef("sources");
    const fresh = mapSource(await bget<BSource>(`/sources/${id}`));
    if (job.state === "failed")
      return { ok: false, source: fresh, message: `Sync failed: ${job.safe_error ?? "unknown error"}.` };
    const n = (job.result?.items_new ?? job.result?.new_items ?? job.result?.created) as number | undefined;
    return {
      ok: true,
      source: fresh,
      message:
        job.state === "succeeded"
          ? `Sync finished${typeof n === "number" ? ` · ${n} new items` : ""}. New items appear in Live News.`
          : "Sync started. New items appear in Live News.",
    };
  }
  if (op === "pause") {
    const out = await bpatch<BSource>(`/sources/${id}`, { expected_version: s.version, enabled: !s.enabled });
    invalidateRef("sources");
    return {
      ok: true,
      source: mapSource(out),
      message: out.enabled ? "Source resumed." : "Source paused. It won't be polled until resumed.",
    };
  }
  return invalid("Unknown action.");
}

// ─── Stories ─────────────────────────────────────────────────────────────
async function setClaim(r: LiveReq) {
  const { id, cid } = r.params as { id: string; cid: string };
  const state = r.body?.state as Claim["state"] | undefined;
  if (!state) return invalid("Pick a state.");
  const story = await bget<BStoryDetail>(`/stories/${id}`);
  const claim = story.claims.find((c) => c.id === cid);
  if (!claim) throw new ApiError(404, "not_found", "That claim doesn't exist or was removed.");
  const me = await refMe();
  const supporting = claim.evidence.filter((e) => !e.contradicts).map((e) => e.id);
  const body =
    state === "verified"
      ? {
          status: "verified",
          evidence_ids: supporting.length ? supporting : claim.evidence.map((e) => e.id),
          reason: `Checked by ${me.name} against the linked evidence`,
        }
      : state === "disputed"
        ? { status: "disputed", reason: `Disputed by ${me.name} · kept out of copy` }
        : { status: "pending", reason: `Reopened by ${me.name} · needs another source` };
  await bpatch(`/claims/${cid}`, { expected_version: claim.version, ...body });
  return (await storyDetail(id)).story;
}

async function patchStory(r: LiveReq) {
  const id = r.params.id!;
  const b = r.body ?? {};
  let s = await bget<BStoryDetail>(`/stories/${id}`);
  if (b.isRumor !== undefined) {
    // Rumour is a decision on each unverified claim (it then runs only with a rumour label).
    const me = await refMe();
    for (const cl of s.claims.filter((c) => c.status !== "verified" && c.status !== "rejected")) {
      await bpatch(
        `/claims/${cl.id}`,
        b.isRumor
          ? {
              expected_version: cl.version,
              status: "rumor",
              label: "rumor",
              reason: `Marked as rumour by ${me.name}`,
            }
          : { expected_version: cl.version, status: "pending", reason: `Rumour label removed by ${me.name}` },
      );
    }
    s = await bget<BStoryDetail>(`/stories/${id}`);
  }
  const patch: Record<string, unknown> = {};
  if (b.status === "verified") {
    if (!s.claims.some((c) => c.status === "verified"))
      return invalid("Verify at least one claim with evidence before marking the story verified.");
    await bpost(`/stories/${id}/verify`);
  } else if (b.status === "disputed") {
    return invalid("A story becomes disputed when one of its claims is disputed. Mark the claim instead.");
  } else if (b.status === "new") {
    patch.state = "researching";
  } else if (b.status) {
    patch.state = b.status;
  }
  if (b.assigneeId !== undefined) patch.assignee_id = b.assigneeId || null;
  if (Object.keys(patch).length)
    await bpatch(`/stories/${id}`, {
      expected_version: s.version,
      reason: b.reason ?? "Changed in the newsroom UI",
      ...patch,
    });
  return (await storyDetail(id)).story;
}

async function createStory(r: LiveReq): Promise<Story> {
  const ids: string[] = r.body?.itemIds ?? [];
  if (!ids.length) return invalid("Select at least one item.");
  const its = await Promise.all(
    ids.map((i) => bget<BItem & { story_id?: string | null }>(`/source-items/${i}`)),
  );
  if (its.length === 1 && its[0]!.story_id) return (await storyDetail(its[0]!.story_id)).story;
  const first = its[0]!;
  const category =
    first.item_type === "match_result"
      ? "match_result"
      : first.item_type === "fixture"
        ? "preview"
        : first.item_type === "transfer"
          ? "transfer"
          : "news";
  const created = await bpost<BStoryDetail>("/stories", {
    title: first.headline.slice(0, 300),
    source_item_ids: ids,
    category,
    sport_id: first.sport_id ?? undefined,
  });
  // Extract and check the facts right away so the story opens with its claims.
  const job = await bpost<{ job_id: string }>(`/stories/${created.id}/verify`).catch(() => null);
  if (job) await waitForJob(job.job_id, 30_000);
  return (await storyDetail(created.id)).story;
}

async function mergeStories(r: LiveReq) {
  const [target, ...others]: string[] = r.body?.storyIds ?? [];
  if (!target || !others.length) return invalid("Pick a story to merge in.");
  let out: BStoryDetail | undefined;
  for (const o of others)
    out = await bpost<BStoryDetail>(`/stories/${o}/merge`, {
      target_story_id: target,
      reason: r.body?.reason,
    });
  return mapStory(out!, await ctx());
}

async function splitStory(r: LiveReq) {
  const id = r.params.id!;
  const claimIds: string[] = r.body?.claimIds ?? [];
  const s = await bget<BStoryDetail>(`/stories/${id}`);
  const moving = new Set(
    s.claims.filter((c) => claimIds.includes(c.id)).flatMap((c) => c.evidence.map((e) => e.item_id)),
  );
  if (!moving.size) return invalid("Pick facts that have evidence to move.");
  if (moving.size >= s.items.length)
    return invalid("Leave at least one source item in this story. Those facts share all of its evidence.");
  const out = await bpost<BStoryDetail>(`/stories/${id}/split`, {
    item_ids: [...moving],
    title: r.body?.title?.trim() || undefined,
  });
  return mapStory(out, await ctx());
}

// ─── Nav counts & overview ───────────────────────────────────────────────
async function navCounts() {
  const me = await refMe();
  const seen = getNewsSeenAt(me.id);
  const [newItems, approvals, failed, unknown, notes] = await Promise.all([
    bget<{ items: BItem[] }>("/source-items", { limit: 100, ...(seen ? { since: seen } : {}) })
      .then((x) => x.items.length)
      .catch(() => 0),
    me.permissions.includes("approvals:read")
      ? ball<BReviewItem>("/approvals", {}, 200).then((x) => x.length)
      : Promise.resolve(0),
    bget<{ items: BJob[] }>("/publish-jobs", { status: "failed", limit: 100 })
      .then((x) => x.items.length)
      .catch(() => 0),
    bget<{ items: BJob[] }>("/publish-jobs", { status: "unknown", limit: 100 })
      .then((x) => x.items.length)
      .catch(() => 0),
    notificationsFor(me).then((n) => n.filter((x) => !x.read).length),
  ]);
  return { news: newItems, approvals, queue: failed + unknown, notifications: notes };
}

async function overview(r: LiveReq) {
  const range = r.query.get("range") ?? "today";
  const hours = range === "7d" ? 168 : 24;
  const since = new Date(Date.now() - hours * 3_600_000).toISOString();
  const [dash, c, stories, jobs, reviews, act] = await Promise.all([
    bget<BDashboard>("/dashboard", { hours }),
    ctx(),
    bget<{ items: BStory[] }>("/stories", { limit: 30 }).then((x) => x.items),
    ball<BJob>("/publish-jobs", { from: since }, 300).catch(() => [] as BJob[]),
    ball<BReviewItem>("/approvals", {}, 200).catch(() => [] as BReviewItem[]),
    activity(5),
  ]);
  const upcoming = (
    await ball<BJob>("/publish-jobs", { from: new Date().toISOString() }, 200).catch(() => [] as BJob[])
  )
    .filter((j) => j.state === "scheduled" || j.state === "queued")
    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  const failed = jobs.filter((j) => j.state === "failed" || j.state === "unknown");
  const next = upcoming[0];
  const nextTitle = next
    ? (
        await bget<{ headline: string }>(`/revisions/${next.revision_id}`).catch(() => ({
          headline: "Scheduled post",
        }))
      ).headline
    : "";
  const published = jobs.filter((j) => j.state === "published");
  const storyCount = Object.entries(dash.stories_by_state)
    .filter(([k]) => k !== "merged")
    .reduce((n, [, v]) => n + v, 0);
  const urgent = stories
    .filter((s) => s.state !== "rejected" && s.state !== "merged")
    .slice(0, 4)
    .map((s) => {
      const st = mapStory(s, c);
      return {
        id: s.id,
        title: s.title,
        status: st.status,
        createdAt: s.created_at,
        meta: `${st.league}${s.assignee_id ? ` · Assigned to ${nameOf(c, s.assignee_id).split(" ")[0]}` : ""}${s.is_developing ? " · developing" : ""}`,
        isRumor: false,
      };
    });
  const channels = c.accounts.map((a) => {
    const v = mapAccount(a, jobs);
    const last = published
      .filter((j) => j.account_id === a.id)
      .sort((x, y) => (y.published_at ?? "").localeCompare(x.published_at ?? ""))[0];
    const th = tokenHealth(a);
    const bad = th === "rejected" || th === "expired" || v.failedCount > 0;
    return {
      id: a.id,
      platform: a.platform,
      handle: v.handle,
      displayName: v.displayName,
      paused: v.paused,
      state: v.paused ? "paused" : bad ? "action" : th === "expiring" ? "expiring" : "healthy",
      detail: bad
        ? `${a.last_error ?? `Token ${th}`}${v.failedCount ? ` · ${v.failedCount} failed` : ""}`
        : last?.published_at
          ? `Last post ${hhmm(last.published_at)}`
          : "No posts in this period",
      lastPostAt: last?.published_at ?? undefined,
    };
  });
  const pausedFlag = !!dash.publishing.paused;
  return {
    range,
    refreshedAt: new Date().toISOString(),
    kpis: {
      ingestedItems: dash.items_ingested,
      sourceCount: c.sources.size,
      uniqueStories: storyCount,
      duplicatesGrouped: Math.max(0, dash.items_ingested - storyCount),
      pendingApprovals: dash.pending_approvals,
      highPriority: reviews.filter((x) => (stories.find((s) => s.id === x.story_id)?.priority ?? 0) > 0)
        .length,
      scheduledPosts: upcoming.length,
      nextScheduledAt: next?.scheduled_at,
      published: published.length,
      accountsPublished: new Set(published.map((j) => j.account_id)).size,
      failedDeliveries: failed.length,
      failedSummary: failed.length
        ? [...new Set(failed.map((j) => PLATFORM_LABEL[j.platform]))].join(", ")
        : "All targets delivered",
    },
    urgent,
    channels,
    activity: act,
    quick: {
      approvalsWaiting: reviews.length,
      oldestApprovalAt: reviews.map((x) => x.revision.submitted_at ?? x.revision.created_at).sort()[0],
      failed: failed.length,
      next: next
        ? {
            at: next.scheduled_at,
            title: nextTitle,
            targets: upcoming.filter((j) => j.revision_id === next.revision_id).map((j) => j.platform),
          }
        : null,
    },
    publishing: {
      globalPaused: pausedFlag,
      pausedBy: dash.publishing.by,
      pausedAt: dash.publishing.at,
      reason: dash.publishing.reason,
      heldJobs: upcoming.length,
      inFlightJobs: jobs.filter((j) => j.state === "publishing").length,
    },
  };
}

export const monitorRoutes = [
  route("get", "/nav-counts", navCounts),
  route("get", "/overview", overview),
  route("get", "/activity", async () => ({ items: await activity(50), nextCursor: null })),

  route("get", "/sources", async () => {
    invalidateRef("sources");
    const [raw, c] = await Promise.all([refSources(), ctx()]);
    const items = raw.map((s) => mapSource(s, c));
    return {
      items,
      nextCursor: null,
      totals: {
        authorized: items.length,
        enabled: items.filter((s) => s.enabled).length,
        unreachable: items.filter((s) => s.health === "failing").length,
      },
    };
  }),
  route("post", "/sources", async ({ body }) => {
    const b = body as Partial<Source>;
    if (!b.name?.trim()) return invalid("Give the source a name.");
    const c = await ctx();
    const football = [...c.sports.entries()].find(([, slug]) => slug === (b.sport ?? "football"))?.[0];
    const out = await bpost<BSource>("/sources", {
      ...sourceBody(b),
      kind: b.type === "api" ? "licensed_api" : (b.type ?? "rss"),
      endpoint: b.url || undefined,
      tier: b.tier ?? 2,
      sport_id: football,
    });
    invalidateRef("sources");
    return mapSource(out, c);
  }),
  route("patch", "/sources/:id", async ({ params, body }) => {
    const s = await bget<BSource>(`/sources/${params.id}`);
    const out = await bpatch<BSource>(`/sources/${params.id}`, {
      expected_version: s.version,
      ...sourceBody(body as Partial<Source>, s),
    });
    invalidateRef("sources");
    return mapSource(out);
  }),
  route("post", "/sources/:id/:op", sourceOp),

  route("get", "/items", items),
  route("post", "/items/seen", async () => {
    setNewsSeenAt((await refMe()).id, new Date().toISOString());
    return { ok: true };
  }),
  route("post", "/items/merge", async () =>
    notAvailable("Merging inbox items (create a story from them instead)"),
  ),
  route("post", "/items/:id/:op", async ({ params }) =>
    notAvailable(params.op === "assign" ? "Assigning inbox items" : "Dismissing inbox items"),
  ),

  route("get", "/stories", async () => {
    const [raw, c, drafts] = await Promise.all([
      ball<BStory>("/stories", {}, 300),
      ctx(),
      ball<{ id: string; story_id: string }>("/drafts", {}, 300).catch(() => []),
    ]);
    const draftOf = new Map<string, string>();
    for (const d of drafts) if (!draftOf.has(d.story_id)) draftOf.set(d.story_id, d.id);
    return {
      items: raw
        .filter((s) => s.state !== "merged")
        .map((s) => ({ ...mapStory(s, c), draftId: draftOf.get(s.id) })),
      nextCursor: null,
    };
  }),
  route("post", "/stories", createStory),
  route("post", "/stories/merge", mergeStories),
  // Several games → one roundup story (copies of their verified scores/fixtures; originals untouched).
  route("post", "/stories/roundup", async ({ body }) => {
    const b = (body ?? {}) as { storyIds?: string[]; title?: string };
    const s = await bpost<{ id: string; title: string; claims: unknown[] }>("/stories/roundup", {
      story_ids: b.storyIds ?? [],
      title: b.title?.trim() || undefined,
    });
    return { id: s.id, title: s.title, games: s.claims.length };
  }),
  route("post", "/stories/:id/split", splitStory),
  route("get", "/stories/:id", async ({ params }) => storyPayload(params.id!)),
  route("patch", "/stories/:id", patchStory),
  route("patch", "/stories/:id/claims/:cid", setClaim),
  route("post", "/stories/:id/claims", async () =>
    notAvailable("Adding a fact by hand (submit the link as a manual source item instead)"),
  ),
  route("post", "/stories/:id/research-request", async ({ params }) => {
    const s = await bget<BStoryDetail>(`/stories/${params.id}`);
    if (s.state === "new")
      await bpatch(`/stories/${params.id}`, {
        expected_version: s.version,
        state: "researching",
        reason: "Research requested",
      });
    const job = await bpost<{ job_id: string }>(`/stories/${params.id}/verify`);
    await waitForJob(job.job_id, 30_000);
    return (await storyDetail(params.id!)).story;
  }),
];
