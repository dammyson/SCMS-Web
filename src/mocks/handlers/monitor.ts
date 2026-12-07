import { getDb, logActivity, nextId, persist, sourceById, storyById, userById, notify } from "../db";
import { backgroundTotals } from "../fixtures.extra";
import { route, json, body, requireUser, requireCan, isResponse, invalid, notFound } from "../util";
import { nameOf } from "../logic";
import { now, nowIso } from "../../lib/clock";
import { hhmm, daysUntil } from "../../lib/time";
import type { Claim, Evidence, NewsItem, Source, Story, Category } from "../../types/domain";

const D = getDb;

/** Move arrivals whose time has come into the main item list. */
function releaseArrivals() {
  const t = now().getTime();
  const due = D().arrivals.filter((a) => Date.parse(a.receivedAt) <= t);
  if (due.length) {
    D().arrivals = D().arrivals.filter((a) => !due.includes(a));
    D().items.push(...due);
    D().newsUnseen += due.length;
    persist();
  }
}

const FRESHNESS_MS: Record<string, number> = { "1h": 3_600_000, "2h": 7_200_000, "6h": 21_600_000, "24h": 86_400_000 };

export function clusterLabel(it: NewsItem): string {
  if (it.conflicting) return "1 conflicting";
  if (it.clusterSize && it.clusterSize > 1) return `+${it.clusterSize - 1} ${it.status === "in_story" ? "merged" : "similar"}`;
  return "Unique";
}

export function evidenceLabel(it: NewsItem, src?: Source): string {
  if (it.conflicting) return `${it.evidenceCount} · disagree`;
  if (it.evidenceCount > 1) return `${it.evidenceCount} independent`;
  return src?.type === "api" && src.rights === "facts_and_data" ? "1 structured" : "1 source";
}

function decorate(it: NewsItem) {
  const src = sourceById(it.sourceId);
  return {
    ...it,
    sourceName: src?.name ?? "Unknown source",
    tier: src?.tier ?? 3,
    sourceHealth: src?.health ?? "ok",
    clusterLabel: clusterLabel(it),
    evidenceLabel: evidenceLabel(it, src),
    assigneeName: it.assigneeId ? nameOf(it.assigneeId) : undefined,
  };
}

function guessCategory(headline: string): Category {
  if (/full time|\d+\s*,\s*.+\d+|result/i.test(headline)) return "result";
  if (/loan|sign|transfer|move/i.test(headline)) return "transfer";
  if (/preview|kickoff|v\s/i.test(headline)) return "preview";
  if (/table|stats|standings/i.test(headline)) return "stats";
  return "news";
}

function storyFromItems(items: NewsItem[], userId: string): Story {
  const id = nextId("story", "ST-");
  const evidence: Evidence[] = items.map((it, i) => {
    const src = sourceById(it.sourceId);
    return {
      id: `e-${id}-${i + 1}`,
      sourceId: it.sourceId,
      sourceName: src?.name ?? "Source",
      tier: src?.tier ?? 3,
      url: it.url,
      note: it.restricted ? `${it.restricted.reason}. Metadata only — text reuse blocked.` : "Linked from the live inbox.",
      publishedAt: it.publishedAt,
      fetchedAt: it.receivedAt,
      rights: it.restricted ? "metadata_only" : (src?.rights ?? "reference_only"),
    };
  });
  const claims: Claim[] = items.map((it, i) => ({
    id: `c-${id}-${i + 1}`,
    text: it.headline,
    state: "single_source",
    evidenceIds: [evidence[i]!.id],
    note: `${evidence[i]!.sourceName} only · confirm before using`,
    excludedFromDrafts: true,
  }));
  const first = items[0]!;
  const story: Story = {
    id,
    title: first.headline,
    sport: "football",
    league: first.league ?? "Continental League",
    category: guessCategory(first.headline),
    status: "new",
    confidence: Math.min(0.95, 0.35 + 0.15 * items.length),
    assigneeId: userId,
    createdAt: nowIso(),
    itemIds: items.map((i) => i.id),
    claims,
    evidence,
  };
  for (const it of items) {
    it.storyId = id;
    it.status = "in_story";
  }
  D().stories.unshift(story);
  return story;
}

export const monitorHandlers = [
  route("get", "/nav-counts", () => {
    const u = requireUser();
    if (isResponse(u)) return u;
    releaseArrivals();
    const db = D();
    return json({
      news: db.newsUnseen,
      approvals: db.approvals.filter((a) => a.status === "pending" || a.status === "changes_requested").length,
      queue: db.jobs.filter((j) => j.status === "failed" || j.status === "unknown").length,
      notifications: (db.notifications[u.id] ?? []).filter((n) => !n.read).length,
    });
  }),

  route("get", "/overview", ({ request }) => {
    const u = requireUser();
    if (isResponse(u)) return u;
    const range = new URL(request.url).searchParams.get("range") ?? "today";
    const db = D();
    const factor = range === "7d" ? 6.2 : range === "24h" ? 1.3 : 1;
    const pending = db.approvals.filter((a) => a.status === "pending");
    const failed = db.jobs.filter((j) => j.status === "failed" || j.status === "unknown");
    const upcoming = db.jobs.filter((j) => j.status === "scheduled" || j.status === "queued").sort((a, b) => a.plannedAt.localeCompare(b.plannedAt));
    const published = db.jobs.filter((j) => j.status === "published").length + backgroundTotals.publishedToday;
    const next = upcoming[0];
    const failedPlatforms = [...new Set(failed.map((j) => ({ x: "X", instagram: "Instagram", facebook: "Facebook" })[j.platform]))];
    const urgent = db.stories
      .filter((s) => s.status !== "rejected")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 4)
      .map((s) => {
        const note = s.claims.find((c) => c.state !== "verified")?.note;
        const sources = new Set(s.evidence.map((e) => e.sourceId)).size;
        const meta =
          s.status === "verified"
            ? `${s.league} · ${sources} ${sources === 1 ? "source" : "sources"}${s.assigneeId ? ` · Assigned to ${userById(s.assigneeId)?.fullName.split(" ")[0]}` : ""}`
            : (note ?? `${s.league} · ${sources} source`);
        return { id: s.id, title: s.title, status: s.status, createdAt: s.createdAt, meta, isRumor: !!s.isRumor };
      });
    const channels = db.accounts
      .filter((a) => !a.disconnected)
      .map((a) => {
        const lastPub = db.jobs.filter((j) => j.accountId === a.id && j.status === "published").sort((x, y) => y.plannedAt.localeCompare(x.plannedAt))[0];
        const nFailed = db.jobs.filter((j) => j.accountId === a.id && j.status === "failed").length;
        const days = a.tokenExpiresAt ? daysUntil(a.tokenExpiresAt) : undefined;
        const bad = a.tokenHealth === "rejected" || a.tokenHealth === "expired" || nFailed > 0;
        const detail = bad
          ? `Token ${a.tokenHealth === "rejected" ? "rejected" : `expires in ${days} days`}${nFailed ? ` · ${nFailed} failed` : ""}`
          : `${lastPub ? `Last post ${hhmm(lastPub.plannedAt)}` : "No posts yet today"} · Token valid ${days} days`;
        return { id: a.id, platform: a.platform, handle: a.handle, displayName: a.displayName, paused: a.paused, state: a.paused ? "paused" : bad ? "action" : a.tokenHealth === "expiring" ? "expiring" : "healthy", detail, lastPostAt: lastPub?.plannedAt };
      });
    const oldest = pending.map((a) => a.submittedAt).sort()[0];
    return json({
      range,
      refreshedAt: nowIso(),
      kpis: {
        ingestedItems: Math.round(backgroundTotals.ingestedItems * factor),
        sourceCount: db.sources.length + 8,
        uniqueStories: Math.round(backgroundTotals.uniqueStories * factor),
        duplicatesGrouped: Math.round(backgroundTotals.duplicatesGrouped * factor),
        pendingApprovals: pending.length + db.approvals.filter((a) => a.status === "changes_requested").length,
        highPriority: pending.filter((a) => a.priority === "high").length,
        scheduledPosts: upcoming.length + backgroundTotals.scheduled,
        nextScheduledAt: next?.plannedAt,
        published: Math.round(published * factor),
        accountsPublished: new Set(db.jobs.filter((j) => j.status === "published").map((j) => j.accountId)).size,
        failedDeliveries: failed.length,
        failedSummary: failed.length ? `${failedPlatforms.join(", ")} · ${failed.some((j) => j.status === "unknown") && failed.some((j) => j.status === "failed") ? "token issue, 1 unknown" : failed[0]!.status === "unknown" ? "result unknown" : "token issue"}` : "All targets delivered",
      },
      urgent,
      channels,
      activity: db.activity.slice(0, 5),
      quick: {
        approvalsWaiting: pending.length + db.approvals.filter((a) => a.status === "changes_requested").length,
        oldestApprovalAt: oldest,
        failed: failed.length,
        next: next ? { at: next.plannedAt, title: next.postTitle, targets: upcoming.filter((j) => j.postId === next.postId).map((j) => j.platform) } : null,
      },
      publishing: db.publishing,
    });
  }),

  route("get", "/activity", () => json({ items: D().activity.slice(0, 50), nextCursor: null })),

  // ─── Sources ────────────────────────────────────────────────────────────
  route("get", "/sources", () => {
    const u = requireUser();
    if (isResponse(u)) return u;
    const s = D().sources;
    return json({ items: s, nextCursor: null, totals: { authorized: s.length + 8, enabled: s.filter((x) => x.enabled).length + 7, unreachable: s.filter((x) => x.health === "failing").length } });
  }),
  route("post", "/sources", async ({ request }) => {
    const u = requireCan("admin.sources", "Only Owners can add sources.");
    if (isResponse(u)) return u;
    const b = await body<Partial<Source>>(request);
    if (!b.name?.trim()) return invalid("Give the source a name.");
    if (b.credentialRef && !/^vault:/.test(b.credentialRef)) return invalid("Credential reference must point to the secret store (vault:…). Never paste a secret.");
    const src: Source = {
      id: nextId("misc", "src-"),
      name: b.name.trim(),
      type: b.type ?? "rss",
      url: b.url,
      sport: "football",
      language: b.language ?? "en",
      tier: b.tier ?? 2,
      rights: b.rights ?? "reference_only",
      allowedFields: b.allowedFields ?? ["headline", "link", "timestamps"],
      pollIntervalSec: b.pollIntervalSec ?? 300,
      credentialRef: b.credentialRef,
      retentionNotes: b.retentionNotes,
      enabled: true,
      nextRunAt: new Date(now().getTime() + 300_000).toISOString(),
      health: "ok",
    };
    D().sources.push(src);
    logActivity(u, `added source “${src.name}”`, { type: "source", id: src.id, label: src.name });
    return json(src, 201);
  }),
  route<{ id: string }>("patch", "/sources/:id", async ({ params, request }) => {
    const u = requireCan("admin.sources", "Only Owners can change sources.");
    if (isResponse(u)) return u;
    const src = sourceById(params.id);
    if (!src) return notFound("That source");
    const b = await body<Partial<Source>>(request);
    if (b.credentialRef && !/^vault:/.test(b.credentialRef)) return invalid("Credential reference must point to the secret store (vault:…). Never paste a secret.");
    Object.assign(src, b);
    if (b.enabled === false) src.health = "disabled";
    if (b.enabled === true && src.health === "disabled") src.health = src.lastError ? "failing" : "ok";
    logActivity(u, `updated source “${src.name}”`, { type: "source", id: src.id, label: src.name });
    return json(src);
  }),
  route<{ id: string; op: string }>("post", "/sources/:id/:op", ({ params }) => {
    const u = requireCan("admin.sources", "Only Owners can test, sync or pause sources.");
    if (isResponse(u)) return u;
    const src = sourceById(params.id);
    if (!src) return notFound("That source");
    const t = nowIso();
    if (params.op === "test" || params.op === "sync") {
      if (src.health === "failing") {
        src.lastErrorAt = t;
        return json({ ok: false, source: src, message: `${src.lastError ?? "The feed host didn't respond"}. Last success ${src.lastSuccessAt ? hhmm(src.lastSuccessAt) : "never"}.` });
      }
      if (params.op === "sync") src.lastSuccessAt = t;
      return json({ ok: true, source: src, message: params.op === "test" ? "Connection works. Credentials and feed format look right." : "Sync started. New items appear in Live News." });
    }
    if (params.op === "pause") {
      src.enabled = !src.enabled;
      src.health = src.enabled ? (src.lastError ? "failing" : "ok") : "paused";
      return json({ ok: true, source: src, message: src.enabled ? "Source resumed." : "Source paused. It won't be polled until resumed." });
    }
    return notFound("That action");
  }),

  // ─── Live News items ──────────────────────────────────────────────────
  route("get", "/items", ({ request }) => {
    const u = requireUser();
    if (isResponse(u)) return u;
    releaseArrivals();
    const p = new URL(request.url).searchParams;
    const list = (k: string) => (p.get(k) ? p.get(k)!.split(",") : []);
    const asOf = p.get("asOf") ? Date.parse(p.get("asOf")!) : Infinity;
    const leagues = list("league");
    const tiers = list("tier").map(Number);
    const langs = list("lang");
    const statuses = list("status");
    const assignee = list("assignee");
    const q = (p.get("q") ?? "").trim().toLowerCase();
    const freshness = p.get("freshness");
    const nowMs = now().getTime();
    const matches = (it: NewsItem) => {
      const src = sourceById(it.sourceId);
      if (leagues.length && !leagues.includes(it.league ?? "")) return false;
      if (tiers.length && !tiers.includes(src?.tier ?? 3)) return false;
      if (langs.length && !langs.includes(it.language)) return false;
      if (statuses.length && !statuses.includes(it.status)) return false;
      if (assignee.length && !assignee.some((a) => (a === "unassigned" ? !it.assigneeId : a === "me" ? it.assigneeId === u.id : it.assigneeId === a))) return false;
      if (freshness && FRESHNESS_MS[freshness] && nowMs - Date.parse(it.receivedAt) > FRESHNESS_MS[freshness]) return false;
      if (q && !`${it.headline} ${src?.name}`.toLowerCase().includes(q)) return false;
      return true;
    };
    const all = D().items.filter(matches);
    const visible = all.filter((it) => Date.parse(it.receivedAt) <= asOf);
    const newCount = all.length - visible.length;
    const sort = p.get("sort") ?? "received:desc";
    const [field, dir] = sort.split(":");
    const key = field === "published" ? "publishedAt" : "receivedAt";
    visible.sort((a, b) => (dir === "asc" ? a[key].localeCompare(b[key]) : b[key].localeCompare(a[key])));
    const pageSize = Number(p.get("pageSize") ?? 25);
    const page = Math.max(1, Number(p.get("page") ?? 1));
    const items = visible.slice((page - 1) * pageSize, page * pageSize).map(decorate);
    const failing = D().sources.filter((s) => s.health === "failing" && s.enabled);
    return json({
      items,
      total: visible.length,
      totalItems: visible.reduce((n, it) => n + (it.clusterSize ?? 1), 0),
      page,
      pageSize,
      newCount,
      nextCursor: page * pageSize < visible.length ? String(page + 1) : null,
      failingSources: failing.map((s) => ({ id: s.id, name: s.name, lastSuccessAt: s.lastSuccessAt, lastError: s.lastError })),
      facets: {
        leagues: [...new Set(D().items.map((i) => i.league).filter(Boolean))],
        languages: [...new Set(D().items.map((i) => i.language))],
        assignees: D().users.filter((x) => x.role !== "analyst").map((x) => ({ id: x.id, name: x.displayName })),
      },
    });
  }),
  route("post", "/items/seen", () => {
    D().newsUnseen = 0;
    return json({ ok: true });
  }),
  route<{ id: string; op: string }>("post", "/items/:id/:op", async ({ params, request }) => {
    const u = requireCan("content.edit", "Analysts can't change items.");
    if (isResponse(u)) return u;
    const it = D().items.find((i) => i.id === params.id);
    if (!it) return notFound("That item");
    const meta = it as NewsItem & { prevStatus?: NewsItem["status"] };
    if (params.op === "dismiss") {
      meta.prevStatus = it.status;
      it.status = "dismissed";
    } else if (params.op === "restore") {
      it.status = meta.prevStatus && meta.prevStatus !== "dismissed" ? meta.prevStatus : "new";
    } else if (params.op === "assign") {
      const { userId } = await body<{ userId?: string | null }>(request);
      it.assigneeId = userId ?? undefined;
      if (userId && userId !== u.id) notify([userId], { kind: "approvals", title: `${u.displayName} assigned you`, body: `“${it.headline}”.`, action: { label: "Open Live News", href: "/news" } });
    } else return notFound("That action");
    return json(decorate(it));
  }),
  route("post", "/items/merge", async ({ request }) => {
    const u = requireCan("content.edit");
    if (isResponse(u)) return u;
    const { itemIds = [] } = await body<{ itemIds?: string[] }>(request);
    const items = D().items.filter((i) => itemIds.includes(i.id));
    if (items.length < 2) return invalid("Select at least two items to merge.");
    const clusterId = items[0]!.clusterId ?? nextId("misc", "cl-");
    const size = items.reduce((n, i) => n + (i.clusterSize ?? 1), 0);
    const [lead, ...rest] = items.sort((a, b) => b.evidenceCount - a.evidenceCount);
    lead!.clusterId = clusterId;
    lead!.clusterSize = size;
    lead!.evidenceCount = items.reduce((n, i) => n + i.evidenceCount, 0);
    D().items = D().items.filter((i) => !rest.includes(i));
    logActivity(u, `merged ${items.length} items into “${lead!.headline}”`, { type: "item", id: lead!.id, label: lead!.headline });
    return json(decorate(lead!));
  }),

  // ─── Stories ─────────────────────────────────────────────────────────
  route("get", "/stories", () => {
    const u = requireUser();
    if (isResponse(u)) return u;
    return json({
      items: D().stories.map((s) => ({ ...s, assigneeName: s.assigneeId ? nameOf(s.assigneeId) : undefined, draftId: D().drafts.find((d) => d.storyId === s.id)?.id })),
      nextCursor: null,
    });
  }),
  route("post", "/stories", async ({ request }) => {
    const u = requireCan("content.edit", "Analysts can't create stories.");
    if (isResponse(u)) return u;
    const { itemIds = [] } = await body<{ itemIds?: string[] }>(request);
    const items = D().items.filter((i) => itemIds.includes(i.id));
    if (!items.length) return invalid("Select at least one item.");
    const existing = items.find((i) => i.storyId && storyById(i.storyId));
    if (existing && items.length === 1) return json(storyById(existing.storyId!)!);
    const story = storyFromItems(items, u.id);
    logActivity(u, `created story “${story.title}” from ${items.length} ${items.length === 1 ? "item" : "items"}`, { type: "story", id: story.id, label: story.title });
    return json(story, 201);
  }),
  route("post", "/stories/merge", async ({ request }) => {
    const u = requireCan("content.edit");
    if (isResponse(u)) return u;
    const { storyIds = [] } = await body<{ storyIds?: string[] }>(request);
    const [target, ...others] = storyIds.map((id) => storyById(id)).filter((s): s is Story => !!s);
    if (!target || !others.length) return invalid("Pick a story to merge in.");
    for (const o of others) {
      target.claims.push(...o.claims.filter((c) => !target.claims.some((t) => t.text === c.text)));
      target.evidence.push(...o.evidence.filter((e) => !target.evidence.some((t) => t.id === e.id)));
      target.itemIds.push(...o.itemIds);
      o.status = "rejected";
      o.title = `${o.title} (merged into ${target.id})`;
    }
    logActivity(u, `merged ${others.map((o) => o.id).join(", ")} into “${target.title}”`, { type: "story", id: target.id, label: target.title });
    return json(target);
  }),
  route<{ id: string }>("post", "/stories/:id/split", async ({ params, request }) => {
    const u = requireCan("content.edit");
    if (isResponse(u)) return u;
    const s = storyById(params.id);
    if (!s) return notFound("That story");
    const { claimIds = [], title } = await body<{ claimIds?: string[]; title?: string }>(request);
    const moving = s.claims.filter((c) => claimIds.includes(c.id));
    if (!moving.length || moving.length === s.claims.length) return invalid("Pick some, but not all, claims to move.");
    const id = nextId("story", "ST-");
    const evIds = new Set(moving.flatMap((c) => c.evidenceIds));
    const ns: Story = { ...s, id, title: title?.trim() || `${moving[0]!.text.slice(0, 60)}`, status: "new", createdAt: nowIso(), itemIds: [], claims: moving, evidence: s.evidence.filter((e) => evIds.has(e.id)) };
    s.claims = s.claims.filter((c) => !claimIds.includes(c.id));
    D().stories.unshift(ns);
    logActivity(u, `split ${moving.length} claims from ${s.id} into ${id}`, { type: "story", id, label: ns.title });
    return json(ns, 201);
  }),
  route<{ id: string }>("get", "/stories/:id", ({ params }) => {
    const u = requireUser();
    if (isResponse(u)) return u;
    const s = storyById(params.id);
    if (!s) return notFound("That story");
    const drafts = D().drafts.filter((d) => d.storyId === s.id);
    return json({ ...s, assigneeName: s.assigneeId ? nameOf(s.assigneeId) : undefined, drafts: drafts.map((d) => ({ id: d.id, revision: d.revisions.find((r) => r.id === d.currentRevisionId)!.number, status: d.revisions.find((r) => r.id === d.currentRevisionId)!.status })), sourceCount: new Set(s.evidence.map((e) => e.sourceId)).size, itemCount: Math.max(s.itemIds.length, s.evidence.length + (s.id === "ST-2041" ? 2 : 0)) });
  }),
  route<{ id: string }>("patch", "/stories/:id", async ({ params, request }) => {
    const u = requireCan("content.edit", "Analysts can't change stories.");
    if (isResponse(u)) return u;
    const s = storyById(params.id);
    if (!s) return notFound("That story");
    const b = await body<{ status?: Story["status"]; isRumor?: boolean; assigneeId?: string }>(request);
    if (b.status === "verified" && !s.claims.some((c) => c.state === "verified")) return invalid("Verify at least one claim with evidence before marking the story verified.");
    if (b.status) s.status = b.status;
    if (b.isRumor !== undefined) {
      s.isRumor = b.isRumor;
      if (b.isRumor) for (const c of s.claims) if (c.state !== "verified") c.excludedFromDrafts = true;
    }
    if (b.assigneeId !== undefined) s.assigneeId = b.assigneeId || undefined;
    logActivity(u, b.status ? `marked “${s.title}” ${b.status}` : b.isRumor ? `marked “${s.title}” as rumor` : `updated “${s.title}”`, { type: "story", id: s.id, label: s.title });
    return json(s);
  }),
  route<{ id: string }>("post", "/stories/:id/claims", async ({ params, request }) => {
    const u = requireCan("content.edit");
    if (isResponse(u)) return u;
    const s = storyById(params.id);
    if (!s) return notFound("That story");
    const b = await body<{ text?: string; evidenceUrl?: string; sourceName?: string; publishedAt?: string }>(request);
    if (!b.text?.trim() || !b.evidenceUrl?.trim() || !b.sourceName?.trim()) return invalid("A fact needs text, an evidence link and a source.");
    const eid = nextId("misc", "e-");
    s.evidence.push({ id: eid, sourceId: "manual", sourceName: b.sourceName.trim(), tier: 3, url: b.evidenceUrl.trim(), note: `Added by ${u.displayName}.`, publishedAt: b.publishedAt ?? nowIso(), fetchedAt: nowIso(), rights: "link_only" });
    const claim: Claim = { id: nextId("misc", "c-"), text: b.text.trim(), state: "single_source", evidenceIds: [eid], note: `${b.sourceName.trim()} only · added manually`, excludedFromDrafts: true };
    s.claims.push(claim);
    logActivity(u, `added a fact to “${s.title}”`, { type: "story", id: s.id, label: s.title });
    return json(claim, 201);
  }),
  route<{ id: string; cid: string }>("patch", "/stories/:id/claims/:cid", async ({ params, request }) => {
    const u = requireCan("content.edit");
    if (isResponse(u)) return u;
    const s = storyById(params.id);
    const c = s?.claims.find((x) => x.id === params.cid);
    if (!s || !c) return notFound("That claim");
    const { state } = await body<{ state?: Claim["state"] }>(request);
    if (!state) return invalid("Pick a state.");
    c.state = state;
    c.excludedFromDrafts = state !== "verified" || !!(s.isRumor && state !== "verified");
    c.note = state === "verified" ? `Checked by ${u.displayName}` : state === "disputed" ? `Disputed by ${u.displayName} · kept out of copy` : c.note;
    if (state === "disputed" && s.status === "verified") s.status = "disputed";
    logActivity(u, `marked a claim ${state.replace("_", " ")} on “${s.title}”`, { type: "story", id: s.id, label: s.title });
    return json(s);
  }),
  route<{ id: string }>("post", "/stories/:id/research-request", async ({ params, request }) => {
    const u = requireCan("content.edit");
    if (isResponse(u)) return u;
    const s = storyById(params.id);
    if (!s) return notFound("That story");
    const { note } = await body<{ note?: string }>(request);
    if (s.status === "new") s.status = "researching";
    logActivity(u, `requested research on “${s.title}”${note ? `: ${note}` : ""}`, { type: "story", id: s.id, label: s.title });
    return json(s);
  }),
];
