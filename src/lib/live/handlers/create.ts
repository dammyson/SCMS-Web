// Content Studio (drafts, revisions, renders), media, approvals and search.
//
// The backend's revisions are immutable: every saved change is a new revision, versioned on the
// draft. So the studio's autosave becomes "save a new revision" (If-Match = draft version), and
// actions on "this revision" always act on the draft's latest one.
import { ApiError } from "@/lib/api";
import type {
  ApprovalRequest,
  MediaAsset,
  Platform,
  Ratio,
  Revision,
  ScheduledPost,
  TemplateId,
} from "@/types/domain";
import { ball, bget, bpost, newKey, waitForJob } from "../backend";
import { setDraftExtras } from "../local";
import {
  claimUsable,
  mapAccount,
  mapRevision,
  mapStory,
  postStatusOf,
  readinessOf,
  roleFromRoles,
  SLUG_FOR_TEMPLATE,
  templateSeeds,
  toCategory,
} from "../map";
import { ctx, invalidateRef, nameOf, refMe, refTemplates, type Ctx } from "../ref";
import { invalid, notAvailable, route, type LiveReq } from "../router";
import type {
  BApproval,
  BAsset,
  BDraft,
  BDraftSummary,
  BJob,
  BReviewItem,
  BRevision,
  BStory,
  BStoryDetail,
} from "../types";

const latest = (d: BDraft) => d.revisions[d.revisions.length - 1];

// Revisions never change once written, so their headlines can be cached for the session.
const headlineCache = new Map<string, string>();
export async function titlesFor(revisionIds: string[]): Promise<Map<string, string>> {
  const missing = [...new Set(revisionIds)].filter((id) => !headlineCache.has(id));
  await Promise.all(
    missing.map((id) =>
      bget<BRevision>(`/revisions/${id}`)
        .then((r) => headlineCache.set(id, r.headline))
        .catch(() => undefined),
    ),
  );
  return headlineCache;
}

async function previewUrls(ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  await Promise.all(
    [...new Set(ids)].map((id) =>
      bget<{ preview_url: string | null }>(`/assets/${id}`)
        .then((a) => a.preview_url && out.set(id, a.preview_url))
        .catch(() => undefined),
    ),
  );
  return out;
}

async function approvalsFor(rev: BRevision): Promise<BApproval[]> {
  if (rev.state === "draft" || rev.state === "superseded") return [];
  const rows = await ball<BReviewItem>("/approvals", { state: rev.state }, 300).catch(
    () => [] as BReviewItem[],
  );
  return rows.find((x) => x.revision.id === rev.id)?.approvals ?? [];
}

const APPROVAL_STATUS: Record<string, ApprovalRequest["status"]> = {
  in_review: "pending",
  approved: "approved",
  rejected: "rejected",
  changes_requested: "changes_requested",
};

function approvalOf(rev: BRevision, d: BDraft, approvals: BApproval[], c: Ctx, story?: BStory) {
  const last = approvals[approvals.length - 1];
  const checks = readinessOf(rev, story);
  const a: ApprovalRequest & { assigneeName?: string; decidedByName?: string } = {
    id: rev.id,
    revisionNumber: rev.number,
    draftId: d.id,
    revisionId: rev.id,
    title: rev.headline,
    category: toCategory(d.category),
    priority: (story?.priority ?? 0) > 0 ? "high" : (story?.priority ?? 0) < 0 ? "low" : "normal",
    submittedBy: rev.author_id ?? "ai",
    submittedAt: rev.submitted_at ?? rev.created_at,
    targets: rev.variants.map((v) => v.platform),
    checks,
    status: APPROVAL_STATUS[rev.state] ?? "pending",
    decision:
      last && rev.state !== "in_review"
        ? {
            by: last.approver_id,
            at: last.reviewed_at,
            reason: last.decision === "reject" ? (last.reason ?? undefined) : undefined,
            note: last.decision !== "reject" ? (last.reason ?? undefined) : undefined,
          }
        : undefined,
  };
  return { ...a, decidedByName: a.decision ? nameOf(c, a.decision.by) : undefined };
}

/** Someone who could approve this (the backend has no review assignment yet). */
function approverFor(c: Ctx, authorId: string | null) {
  const u = [...c.users.values()].find(
    (x) =>
      x.id !== authorId &&
      x.status === "active" &&
      (x.roles.includes("reviewer") || x.roles.includes("admin")),
  );
  if (u) return { id: u.id, name: u.name };
  if (c.me.id !== authorId && c.me.permissions.includes("approvals:decide"))
    return { id: c.me.id, name: c.me.name };
  return undefined;
}

export async function draftPayload(draftId: string) {
  const [d, c] = await Promise.all([bget<BDraft>(`/drafts/${draftId}`), ctx()]);
  const cur = latest(d);
  if (!cur)
    throw new ApiError(409, "generating", "The AI draft is still being written. Try again in a moment.");
  const [story, urls, approvals] = await Promise.all([
    bget<BStoryDetail>(`/stories/${d.story_id}`),
    previewUrls(cur.variants.flatMap((v) => v.media_asset_ids)),
    approvalsFor(cur),
  ]);
  const revisions = d.revisions.map((r) =>
    mapRevision(r, d, c, {
      story,
      renderUrls: r.id === cur.id ? urls : undefined,
      isCurrent: r.id === cur.id,
    }),
  );
  const revision = revisions[revisions.length - 1]!;
  const mappedStory = mapStory(story, c);
  return {
    draft: {
      id: d.id,
      storyId: d.story_id,
      currentRevisionId: cur.id,
      revisions,
      serverSavedAt: cur.created_at,
    },
    revision,
    story: mappedStory,
    excluded: mappedStory.claims.filter((cl) => cl.excludedFromDrafts),
    readiness: readinessOf(cur, story, revision.platforms),
    approval:
      cur.state !== "draft" && cur.state !== "superseded"
        ? approvalOf(cur, d, approvals, c, story)
        : undefined,
    approver: approverFor(c, cur.author_id),
    accounts: c.accounts.map((a) => mapAccount(a)),
    templateSeeds: templateSeeds(story, cur.headline),
  };
}

// ─── Studio writes ───────────────────────────────────────────────────────
function lockedError(r: BRevision): ApiError {
  return r.state === "in_review"
    ? new ApiError(
        409,
        "in_review",
        `Revision ${r.number} is with an approver. Ask them to request changes before editing.`,
      )
    : new ApiError(
        409,
        "locked",
        `Revision ${r.number} is locked (${r.state.replace("_", " ")}). Start a new revision to edit.`,
      );
}

function revisionBody(d: BDraft, from: BRevision, edit?: Partial<Revision>) {
  const platforms = edit?.platforms ?? null;
  const variants = (
    platforms ??
    from.variants.map((v) => ({ platform: v.platform, caption: v.caption, altText: v.alt_text ?? undefined }))
  )
    .filter((p) => d.platforms.includes(p.platform))
    .map((p) => {
      const prev = from.variants.find((v) => v.platform === p.platform);
      return {
        platform: p.platform,
        caption: p.caption,
        alt_text: p.altText || null,
        attribution: (edit?.attribution ?? prev?.attribution ?? "") || null,
        media_asset_ids: prev?.media_asset_ids ?? [],
      };
    });
  return {
    expected_version: d.version,
    headline: edit?.headline ?? from.headline,
    body: edit?.summary !== undefined ? edit.summary || null : from.body,
    labels: from.labels,
    claim_refs: from.claim_refs,
    variants,
  };
}

function sameContent(from: BRevision, body: ReturnType<typeof revisionBody>): boolean {
  if (body.headline.trim() !== from.headline || (body.body ?? null) !== (from.body ?? null)) return false;
  if (body.variants.length !== from.variants.length) return false;
  return body.variants.every((v) => {
    const o = from.variants.find((x) => x.platform === v.platform);
    return (
      !!o &&
      o.caption === v.caption.trim() &&
      (o.alt_text ?? null) === v.alt_text &&
      (o.attribution ?? null) === v.attribution
    );
  });
}

async function autosave(r: LiveReq) {
  const draftId = r.params.id!;
  const d = await bget<BDraft>(`/drafts/${draftId}`);
  const cur = latest(d);
  if (!cur) throw new ApiError(404, "not_found", "That draft has no revision yet.");
  const ifMatch = Number(r.headers["If-Match"] ?? d.version);
  const c = await ctx();
  if (ifMatch !== d.version) {
    throw new ApiError(409, "conflict", `${nameOf(c, cur.author_id, "Someone")} saved a newer version`, {
      by: nameOf(c, cur.author_id, "Someone"),
      at: cur.created_at,
      serverVersion: d.version,
    });
  }
  if (cur.state !== "draft") throw lockedError(cur);
  const edit = r.body as Partial<Revision>;
  setDraftExtras(draftId, { tone: edit.tone, hashtags: edit.hashtags, creative: edit.creative });
  const body = revisionBody(d, cur, edit);
  let saved = cur;
  let version = d.version;
  if (!sameContent(cur, body)) {
    try {
      saved = await bpost<BRevision>(`/drafts/${draftId}/revisions`, body);
    } catch (e) {
      if (e instanceof ApiError && e.code === "conflict")
        throw new ApiError(409, "conflict", "Someone saved a newer version", {
          by: "Someone",
          at: new Date().toISOString(),
        });
      throw e;
    }
    version = d.version + 1;
  }
  const story = await bget<BStoryDetail>(`/stories/${d.story_id}`);
  const fresh = { ...d, version, revisions: [...d.revisions.filter((x) => x.id !== saved.id), saved] };
  const revision = mapRevision(saved, fresh, c, {
    story,
    isCurrent: true,
    renderUrls: await previewUrls(saved.variants.flatMap((v) => v.media_asset_ids)),
  });
  return {
    version,
    savedAt: saved.created_at,
    revision,
    readiness: readinessOf(saved, story, revision.platforms),
  };
}

/** UI template fields → the backend template's field names. */
function templateFields(t: TemplateId, f: Record<string, string>): Record<string, string | number> {
  const clean = (o: Record<string, string | number | undefined>) =>
    Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "")) as Record<
      string,
      string | number
    >;
  const num = (v?: string) => (v && /^-?\d+$/.test(v.trim()) ? Number(v.trim()) : v);
  // SportFlux designs share their classic counterpart's server fields.
  const base: Partial<Record<TemplateId, TemplateId>> = {
    sf_result: "full_time",
    sf_breaking: "breaking",
    sf_transfer: "transfer",
    sf_matchday: "preview",
  };
  switch (base[t] ?? t) {
    case "full_time":
      return clean({
        home: f.home,
        away: f.away,
        home_score: num(f.homeScore),
        away_score: num(f.awayScore),
        competition: f.competition,
        status: f.status,
      });
    case "breaking":
      return clean({ headline: f.headline, label: f.label });
    case "transfer":
      return clean({
        player: f.player,
        from: f.fromClub,
        to: f.toClub,
        label: f.status ? (/rumou?r/i.test(f.status) ? "RUMOUR" : f.status.toUpperCase()) : undefined,
      });
    case "preview":
      return clean({
        home: f.home,
        away: f.away,
        kickoff: [f.date, f.kickoff, f.tz].filter(Boolean).join(" ").trim() || undefined,
        venue: f.venue,
      });
    default:
      return clean(f);
  }
}

const RATIO_SIZE: Record<string, [number, number]> = {
  "1:1": [1080, 1080],
  "4:5": [1080, 1350],
  "16:9": [1600, 900],
};
const PLATFORM_RATIO: Record<Platform, Ratio> = { instagram: "4:5", x: "16:9", facebook: "1:1" };

async function renderRevision(r: LiveReq) {
  const draftId = r.params.id!;
  const d = await bget<BDraft>(`/drafts/${draftId}`);
  const cur = latest(d);
  if (!cur) throw new ApiError(404, "not_found", "That draft has no revision yet.");
  if (cur.state !== "draft")
    throw new ApiError(409, "locked", "This revision is locked. Start a new revision to re-render.");
  const b = r.body ?? {};
  const templateId: TemplateId = b.templateId ?? "breaking";
  const ratio: Ratio = b.ratio ?? "4:5";
  const fields: Record<string, string> = b.fields ?? {};
  const [w, h] = RATIO_SIZE[ratio] ?? [1080, 1350];
  const base = { id: newKey(), templateId, templateVersion: "1", ratio, width: w, height: h };
  const failed = (error: string) => {
    const render = { ...base, status: "failed" as const, error };
    setDraftExtras(draftId, {
      creative: { templateId, fields, imageAssetId: b.imageAssetId ?? undefined, render },
    });
    return { render, version: d.version, readiness: readinessOf(cur) };
  };
  if (!RATIO_SIZE[ratio])
    return failed(`The server templates don't have a ${ratio} size yet. Pick 4:5, 1:1 or 16:9.`);
  const slug = SLUG_FOR_TEMPLATE[templateId];
  let tmpl = (await refTemplates()).find((t) => t.slug === slug);
  if (!tmpl) {
    // The list is cached briefly; a template added on the server since (e.g. by `seed`) needs a fresh look.
    invalidateRef("templates");
    tmpl = (await refTemplates()).find((t) => t.slug === slug);
  }
  const tv = tmpl?.versions[tmpl.versions.length - 1];
  if (!tv)
    return failed(
      "This template isn't set up on the server yet. Run `python -m app.cli seed` in the backend folder, then choose Retry render.",
    );
  const ratios = [...new Set([ratio, ...cur.variants.map((v) => PLATFORM_RATIO[v.platform])])];
  const captured = b.images as Record<string, string> | undefined;
  let job;
  try {
    if (captured && Object.keys(captured).length) {
      // The card designed in Studio, captured in the browser, is the post image.
      const saved = await bpost<{ assets: Record<string, string> }>(`/revisions/${cur.id}/card`, {
        template_version_id: tv.id,
        fields,
        asset_ids: b.imageAssetId ? [b.imageAssetId] : [],
        images: captured,
      });
      job = { state: "succeeded", safe_error: null, result: saved } as unknown as BJob;
    } else {
      const accepted = await bpost<{ job_id: string }>(`/revisions/${cur.id}/render`, {
        template_version_id: tv.id,
        fields: templateFields(templateId, fields),
        asset_ids: b.imageAssetId ? [b.imageAssetId] : [],
        ratios,
      });
      job = await waitForJob(accepted.job_id, 90_000);
    }
  } catch (e) {
    if (e instanceof ApiError && (e.status === 422 || e.status === 409)) return failed(e.message);
    throw e;
  }
  if (job.state !== "succeeded")
    return failed(
      job.safe_error
        ? `Render failed (${job.safe_error}).`
        : "The render is taking longer than expected. Check back shortly.",
    );
  const assets = (job.result.assets ?? {}) as Record<string, string>;
  const assetId = assets[ratio] ?? Object.values(assets)[0]!;
  const [asset, fresh] = await Promise.all([
    bget<{ asset: BAsset }>(`/assets/${assetId}`),
    bget<BRevision>(`/revisions/${cur.id}`),
  ]);
  // Each platform gets its own ratio; these are the images that will actually be uploaded.
  const attached = fresh.variants.flatMap((v) =>
    v.media_asset_ids[0] ? [[v.platform, v.media_asset_ids[0]] as const] : [],
  );
  const urls = await previewUrls([assetId, ...attached.map(([, id]) => id)]);
  const platformMedia: Partial<Record<Platform, string>> = {};
  for (const [p, id] of attached) {
    const u = urls.get(id);
    if (u) platformMedia[p] = u;
  }
  const render = {
    ...base,
    id: assetId,
    status: "ready" as const,
    url: urls.get(assetId),
    sizeBytes: asset.asset.size_bytes ?? undefined,
    renderedAt: new Date().toISOString(),
  };
  setDraftExtras(draftId, {
    creative: { templateId, fields, imageAssetId: b.imageAssetId ?? undefined, render },
  });
  const story = await bget<BStory>(`/stories/${d.story_id}`);
  return { render, version: d.version, readiness: readinessOf(fresh, story), platformMedia };
}

async function branch(r: LiveReq) {
  const draftId = r.params.id!;
  const d = await bget<BDraft>(`/drafts/${draftId}`);
  const cur = latest(d);
  if (!cur) throw new ApiError(404, "not_found", "That draft has no revision yet.");
  if (cur.state === "in_review") throw lockedError(cur);
  if (cur.state !== "draft") await bpost<BRevision>(`/drafts/${draftId}/revisions`, revisionBody(d, cur));
  // The approved revision stays approved (and its deliveries stay scheduled) until a newer one is approved.
  return { ...(await draftPayload(draftId)), cancelledJobs: 0, invalidatedApproval: false };
}

/** "New options": fresh AI wording for the headline or one caption, saved as a new revision. */
async function regenerate(r: LiveReq) {
  const draftId = r.params.id!;
  const field = String((r.body as { field?: string } | undefined)?.field ?? "");
  if (!/^(headline|caption:(x|instagram|facebook))$/.test(field))
    throw new ApiError(422, "invalid", "Choose the headline or a platform caption to regenerate.");
  const d = await bget<BDraft>(`/drafts/${draftId}`);
  const cur = latest(d);
  if (!cur) throw new ApiError(404, "not_found", "That draft has no revision yet.");
  if (cur.state !== "draft") throw lockedError(cur);
  await bpost<BRevision>(`/drafts/${draftId}/regenerate`, { field, expected_version: d.version });
  return { ...(await draftPayload(draftId)), branched: false };
}

async function submit(r: LiveReq) {
  const draftId = r.params.id!;
  const d = await bget<BDraft>(`/drafts/${draftId}`);
  const cur = latest(d);
  if (!cur) throw new ApiError(404, "not_found", "That draft has no revision yet.");
  if (cur.state !== "draft")
    throw new ApiError(409, "locked", `Revision ${cur.number} is already ${cur.state.replace("_", " ")}.`);
  try {
    await bpost(`/revisions/${cur.id}/submit`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 422)
      throw new ApiError(
        422,
        "invalid",
        `Can't submit: ${e.message.replace(/^Revision fails policy checks\.\s*/, "")}`,
        e.body,
      );
    throw e;
  }
  return draftPayload(draftId);
}

async function newDraft(r: LiveReq) {
  const storyId = r.params.id!;
  const [s, c] = await Promise.all([bget<BStoryDetail>(`/stories/${storyId}`), ctx()]);
  if (s.state === "rejected" || s.state === "merged")
    return invalid("This story was rejected. Restore it before drafting.");
  if (!s.claims.some(claimUsable))
    return invalid("This story has no verified facts yet. Verify at least one claim before drafting.");
  const connected = [...new Set(c.accounts.filter((a) => a.status === "active").map((a) => a.platform))];
  const platforms = connected.length ? connected : (["x", "instagram", "facebook"] as Platform[]);
  const created = await bpost<{ draft_id: string; job_id: string }>(`/stories/${storyId}/drafts`, {
    platforms,
    category: s.category,
    language: "en",
  });
  const job = await waitForJob(created.job_id, 90_000);
  if (job.state === "failed")
    throw new ApiError(
      422,
      "generation_failed",
      `The AI couldn't write this draft (${job.safe_error ?? "unknown error"}).`,
    );
  return draftPayload(created.draft_id);
}

// ─── Media ───────────────────────────────────────────────────────────────
async function media() {
  const assets = (await bget<{ items: BAsset[] }>("/assets", { limit: 60 })).items
    .filter((a) => a.kind !== "render" && a.status === "ready")
    .slice(0, 30);
  const urls = await previewUrls(assets.map((a) => a.id));
  const items: Array<MediaAsset & { title: string }> = assets.map((a) => ({
    id: a.id,
    title: a.provenance?.filename ?? a.alt_text ?? "Image",
    thumbnailUrl: urls.get(a.id) ?? "",
    type: a.kind === "logo" ? "logo" : "image",
    width: a.width ?? 0,
    height: a.height ?? 0,
    ownerId: a.provenance?.uploaded_by ?? "",
    permittedUses: a.rights_scope?.uses ?? [],
    permittedPlatforms: (a.rights_scope?.platforms as Platform[] | undefined) ?? [
      "x",
      "instagram",
      "facebook",
    ],
    expiresAt: a.expires_at ?? undefined,
    clearance: a.clearance === "rejected" ? "blocked" : a.clearance,
    creditRequired: a.credit ?? undefined,
  }));
  return { items, nextCursor: null };
}

// ─── Approvals ───────────────────────────────────────────────────────────
async function inbox(r: LiveReq) {
  const filter = r.query.get("filter") ?? "mine";
  const [c, pending, changes, drafts, stories] = await Promise.all([
    ctx(),
    ball<BReviewItem>("/approvals", {}, 300),
    ball<BReviewItem>("/approvals", { state: "changes_requested" }, 300),
    ball<BDraftSummary>("/drafts", {}, 300).catch(() => [] as BDraftSummary[]),
    ball<BStory>("/stories", {}, 300).catch(() => [] as BStory[]),
  ]);
  const draftById = new Map(drafts.map((d) => [d.id, d]));
  const storyById = new Map(stories.map((s) => [s.id, s]));
  const row = (x: BReviewItem) => {
    const d = draftById.get(x.revision.draft_id);
    const story = storyById.get(x.story_id);
    const pseudo = { id: x.revision.draft_id, category: d?.category ?? story?.category ?? "news" } as BDraft;
    const a = approvalOf(x.revision, pseudo, x.approvals, c, story);
    const disputed = (x.revision.validation?.issues ?? []).find(
      (i) => i.code === "CLAIM_DISPUTED" || i.code === "STORY_DISPUTED",
    );
    return {
      ...a,
      submittedByName: nameOf(c, x.revision.author_id),
      storyStatus: story ? mapStory(story, c).status : undefined,
      storyHasDispute: !!disputed || story?.state === "disputed",
      dispute: disputed?.message ?? (story?.state === "disputed" ? "Story disputed" : undefined),
    };
  };
  const PR = { high: 0, normal: 1, low: 2 } as const;
  const sort = <T extends { priority: keyof typeof PR; submittedAt: string }>(xs: T[]) =>
    xs.sort((a, b) => PR[a.priority] - PR[b.priority] || b.submittedAt.localeCompare(a.submittedAt));
  const open = sort([...pending, ...changes].map(row));
  const mine = open.filter((a) => a.status === "pending" && a.submittedBy !== c.me.id);
  const changed = open.filter((a) => a.status === "changes_requested");
  const high = open.filter((a) => a.status === "pending" && a.priority === "high");
  const items = filter === "all" ? open : filter === "changes" ? changed : filter === "high" ? high : mine;
  return {
    items,
    counts: { mine: mine.length, all: open.length, changes: changed.length, high: high.length },
    nextCursor: null,
  };
}

const TONE = (ok: boolean, warn = false) =>
  (ok ? "ok" : warn ? "warn" : "danger") as "ok" | "warn" | "danger";

async function scheduledFor(revisionId: string, title: string): Promise<ScheduledPost | undefined> {
  const jobs = (await bget<{ items: BJob[] }>("/publish-jobs", { revision_id: revisionId, limit: 100 }))
    .items;
  if (!jobs.length) return undefined;
  const live = jobs.filter((j) => j.state !== "cancelled");
  return {
    id: revisionId,
    title,
    at: (live.length ? live : jobs).map((j) => j.scheduled_at).sort()[0]!,
    targets: [...new Set((live.length ? live : jobs).map((j) => j.platform))],
    status: postStatusOf(jobs.map((j) => ({ status: j.state }))),
    revisionId,
  };
}

export async function approvalDetail(revisionId: string) {
  const rev = await bget<BRevision>(`/revisions/${revisionId}`);
  const [d, c] = await Promise.all([bget<BDraft>(`/drafts/${rev.draft_id}`), ctx()]);
  const [story, approvals, urls, scheduled] = await Promise.all([
    bget<BStoryDetail>(`/stories/${d.story_id}`),
    approvalsFor(rev),
    previewUrls(rev.variants.flatMap((v) => v.media_asset_ids)),
    scheduledFor(rev.id, rev.headline),
  ]);
  const isCurrent = latest(d)?.id === rev.id;
  const revision = mapRevision(rev, d, c, { story, renderUrls: urls, isCurrent });
  const s = mapStory(story, c);
  const checks = readinessOf(rev, story, revision.platforms);
  const verified = s.claims.filter((cl) => cl.state === "verified").length;
  const tiles = [
    {
      key: "facts",
      label: "Facts",
      value: `${verified}/${s.claims.length} verified`,
      detail: checks[0]!.detail,
      tone: TONE(checks[0]!.passed),
    },
    {
      key: "rights",
      label: "Rights",
      value: checks[1]!.passed ? "Cleared" : "Blocked",
      detail: checks[1]!.detail,
      tone: TONE(checks[1]!.passed),
    },
    {
      key: "format",
      label: "Format",
      value: checks[2]!.passed ? "Valid" : "Fix needed",
      detail: checks[2]!.detail,
      tone: TONE(checks[2]!.passed),
    },
    {
      key: "originality",
      label: "Originality",
      value: checks[3]!.passed ? "Original" : "Too close",
      detail: checks[3]!.detail,
      tone: TONE(checks[3]!.passed, true),
    },
  ];
  return {
    ...approvalOf(rev, d, approvals, c, story),
    submittedByName: nameOf(c, rev.author_id),
    revision,
    story: {
      id: s.id,
      title: s.title,
      status: s.status,
      confidence: s.confidence,
      league: s.league,
      claims: s.claims,
      evidence: s.evidence,
    },
    tiles,
    checks,
    scheduled,
  };
}

async function decide(r: LiveReq) {
  const { id, op } = r.params as { id: string; op: string };
  const b = r.body ?? {};
  const rev = await bget<BRevision>(`/revisions/${id}`);
  const me = await refMe();
  if (rev.author_id === me.id)
    throw new ApiError(
      403,
      "forbidden",
      "You can't approve or reject your own work. Another approver has to review it.",
    );
  if (op === "reject") {
    if (!b.reason) return invalid("Choose a reason.");
    await bpost(`/revisions/${id}/decision`, {
      decision: "reject",
      reason: [b.reason, b.note?.trim()].filter(Boolean).join(": "),
    });
    return approvalDetail(id);
  }
  if (op === "request-changes") {
    if (!b.note?.trim()) return invalid("Tell the editor what to change.");
    await bpost(`/revisions/${id}/decision`, { decision: "request_changes", reason: b.note.trim() });
    return approvalDetail(id);
  }
  if (op !== "approve") return invalid("Unknown action.");
  // Approving here also schedules the post. Check both rights first so nothing is left half done.
  if (!me.permissions.includes("publish:write"))
    throw new ApiError(
      403,
      "forbidden",
      "Approving here also schedules the post, which needs the Publisher role on the server. Ask an Owner to add it to your account.",
    );
  const at: string | undefined = b.mode === "now" ? undefined : b.at;
  if (b.mode !== "now" && !at) return invalid("Pick a date and time to schedule.");
  if (at && Date.parse(at) < Date.now() - 60_000)
    return invalid("That time has passed. Pick a time in the future.");
  const targets: Platform[] = b.targets?.length ? b.targets : rev.variants.map((v) => v.platform);
  const c = await ctx();
  const accountIds = targets
    .map((p) => c.accounts.find((a) => a.platform === p && a.status === "active")?.id)
    .filter((x): x is string => !!x);
  if (rev.state === "in_review")
    await bpost(`/revisions/${id}/decision`, {
      decision: "approve",
      expected_content_hash: rev.content_hash ?? undefined,
    });
  if (!accountIds.length)
    throw new ApiError(
      409,
      "no_accounts",
      "Approved, but nothing was scheduled: none of the chosen platforms has an active connected account. Connect one in Social Accounts, then schedule from the Calendar.",
    );
  try {
    await bpost(
      "/publish-jobs",
      { revision_id: id, account_ids: accountIds, scheduled_at: at },
      { "Idempotency-Key": `approve-${id}-${at ?? "now"}` },
    );
  } catch (e) {
    throw new ApiError(
      e instanceof ApiError ? e.status : 500,
      "schedule_failed",
      `Approved, but scheduling failed: ${e instanceof Error ? e.message : "unknown error"}`,
    );
  }
  invalidateRef();
  const detail = await approvalDetail(id);
  return { ...detail, post: detail.scheduled };
}

// ─── Search ──────────────────────────────────────────────────────────────
async function search(r: LiveReq) {
  const q = (r.query.get("q") ?? "").trim();
  if (!q) return { stories: [], posts: [], people: [] };
  const lower = q.toLowerCase();
  const [stories, c, reviews] = await Promise.all([
    bget<{ items: BStory[] }>("/stories", { q, limit: 5 }).then((x) => x.items),
    ctx(),
    ball<BReviewItem>("/approvals", {}, 100).catch(() => [] as BReviewItem[]),
  ]);
  return {
    stories: stories
      .filter((s) => s.state !== "merged")
      .map((s) => ({
        id: s.id,
        title: s.title,
        status: mapStory(s, c).status,
        category: toCategory(s.category),
        assignee: s.assignee_id ? nameOf(c, s.assignee_id) : undefined,
      })),
    posts: reviews
      .filter((x) => x.revision.headline.toLowerCase().includes(lower))
      .slice(0, 5)
      .map((x) => ({
        id: x.revision.id,
        title: x.revision.headline,
        status: "pending",
        targets: x.revision.variants.map((v) => v.platform),
        draftId: x.revision.draft_id,
      })),
    people: [...c.users.values()]
      .filter((u) => u.name.toLowerCase().includes(lower) || u.email.toLowerCase().includes(lower))
      .slice(0, 5)
      .map((u) => ({ id: u.id, name: u.name, role: roleFromRoles(u.roles) })),
  };
}

export const createRoutes = [
  route("post", "/stories/:id/drafts", newDraft),
  route("get", "/drafts", async () => {
    const rows = await ball<BDraftSummary>("/drafts", {}, 200);
    return {
      items: rows
        .filter((d) => d.latest_revision)
        .map((d) => ({
          id: d.id,
          storyId: d.story_id,
          headline: d.latest_revision!.headline,
          revision: d.latest_revision!.number,
          status: d.latest_revision!.state === "rejected" ? "changes_requested" : d.latest_revision!.state,
          createdBy: d.latest_revision!.author_id ?? "ai",
          updatedAt: d.latest_revision!.created_at,
        }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      nextCursor: null,
    };
  }),
  route("get", "/drafts/:id", async ({ params }) => draftPayload(params.id!)),
  route("get", "/drafts/:id/readiness", async ({ params }) => (await draftPayload(params.id!)).readiness),
  route("patch", "/drafts/:id/revisions/:rev", autosave),
  route("post", "/drafts/:id/revisions", branch),
  route("post", "/drafts/:id/revisions/:rev/regenerate", regenerate),
  route("post", "/drafts/:id/revisions/:rev/render", renderRevision),
  route("post", "/drafts/:id/submit", submit),
  route("get", "/media", media),

  route("get", "/approvals", inbox),
  route("get", "/approvals/:id", async ({ params }) => approvalDetail(params.id!)),
  route("patch", "/approvals/:id", async () => notAvailable("Reassigning a review")),
  route("post", "/approvals/:id/:op", decide),

  route("get", "/search", search),
  route("get", "/users", async () => {
    const c = await ctx();
    return {
      items: [...c.users.values()].map((u) => ({ id: u.id, name: u.name, role: roleFromRoles(u.roles) })),
      nextCursor: null,
    };
  }),
];
