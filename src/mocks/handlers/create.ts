import { getDb, draftById, storyById, logActivity, notify, nextId, userById, accountForPlatform } from "../db";
import { route, json, fail, body, requireUser, requireCan, isResponse, invalid, notFound, forbidden } from "../util";
import { readiness, approvalTiles, newDraftFromStory, branchRevision, validatePlatform, excludedClaims, generateCaptions, buildPlatform, nameOf } from "../logic";
import { now, nowIso } from "../../lib/clock";
import { canDecideOn } from "../../lib/permissions";
import type { ApprovalRequest, Draft, Platform, Ratio, Revision, ScheduledPost, TemplateId } from "../../types/domain";

const D = getDb;
const RATIO_SIZE: Record<Ratio, [number, number]> = { "4:5": [1080, 1350], "1:1": [1080, 1080], "16:9": [1200, 675], "9:16": [1080, 1920] };
const TEMPLATE_VERSION: Record<TemplateId, string> = { full_time: "1.2", breaking: "1.1", transfer: "1.0", preview: "1.0", comparison: "0.1", standings: "0.1" };

const currentRev = (d: Draft) => d.revisions.find((r) => r.id === d.currentRevisionId)!;

function draftPayload(d: Draft) {
  const rev = currentRev(d);
  const story = storyById(d.storyId);
  const approval = D().approvals.filter((a) => a.draftId === d.id).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0];
  return {
    draft: { ...d, revisions: d.revisions.map((r) => ({ ...r, platforms: r.platforms.map((p) => validatePlatform(p, r)) })) },
    revision: { ...rev, platforms: rev.platforms.map((p) => validatePlatform(p, rev)) },
    story,
    excluded: story ? excludedClaims(story) : [],
    readiness: readiness(d, rev),
    approval: approval ? { ...approval, assigneeName: nameOf(approval.assigneeId), decidedByName: approval.decision ? nameOf(approval.decision.by) : undefined } : undefined,
    approver: approverFor(rev.createdBy),
    accounts: D().accounts.filter((a) => !a.disconnected),
  };
}

const approverFor = (authorId: string) => {
  const approver = D().users.find((u) => (u.role === "approver" || u.role === "owner") && u.id !== authorId && u.id === "u-priya") ?? D().users.find((u) => (u.role === "approver" || u.role === "owner") && u.id !== authorId);
  return approver ? { id: approver.id, name: approver.displayName } : undefined;
};

function approvalDetail(a: ApprovalRequest) {
  const d = draftById(a.draftId);
  const rev = d?.revisions.find((r) => r.id === a.revisionId);
  const story = d ? storyById(d.storyId) : undefined;
  const u = userById(a.submittedBy);
  return {
    ...a,
    submittedByName: u?.displayName ?? "Unknown",
    assigneeName: a.assigneeId ? nameOf(a.assigneeId) : undefined,
    decidedByName: a.decision ? nameOf(a.decision.by) : undefined,
    revision: rev ? { ...rev, platforms: rev.platforms.map((p) => validatePlatform(p, rev)) } : undefined,
    story: story ? { id: story.id, title: story.title, status: story.status, confidence: story.confidence, league: story.league, claims: story.claims, evidence: story.evidence } : undefined,
    tiles: d && rev ? approvalTiles(d, rev) : [],
    checks: d && rev ? readiness(d, rev) : [],
    scheduled: D().scheduled.find((s) => s.revisionId === a.revisionId),
  };
}

function inboxRow(a: ApprovalRequest) {
  const d = draftById(a.draftId);
  const story = d ? storyById(d.storyId) : undefined;
  // A dispute matters to the reviewer if the revision doesn't already exclude it, or if another
  // story about the same event is disputed (e.g. a contested kickoff time).
  const rev = d?.revisions.find((r) => r.id === a.revisionId);
  const own = story?.claims.filter((c) => c.state === "disputed" && !(rev?.excludedClaimIds ?? []).includes(c.id)) ?? [];
  const related = story?.eventId ? D().stories.filter((s) => s.id !== story.id && s.eventId === story.eventId).flatMap((s) => s.claims.filter((c) => c.state === "disputed")) : [];
  const disputed = [...own, ...related][0];
  return {
    ...a,
    submittedByName: nameOf(a.submittedBy),
    assigneeName: a.assigneeId ? nameOf(a.assigneeId) : undefined,
    storyStatus: story?.status,
    storyHasDispute: !!disputed,
    dispute: disputed ? `${disputed.text.split(":")[0]!.replace(/ time$/i, "")} disputed` : undefined,
  };
}

const PRIORITY = { high: 0, normal: 1, low: 2 } as const;

/** Creates or updates the scheduled post and one delivery job per target. */
function schedule(rev: Revision, title: string, at: string, targets: Platform[], publishNow: boolean): ScheduledPost {
  let post = D().scheduled.find((s) => s.revisionId === rev.id);
  if (!post) {
    post = { id: nextId("sched", "sp"), title, at, targets, status: "scheduled", revisionId: rev.id };
    D().scheduled.push(post);
  }
  post.at = at;
  post.targets = targets;
  post.status = "scheduled";
  for (const platform of targets) {
    const acc = accountForPlatform(platform);
    if (!acc) continue;
    const existing = D().jobs.find((j) => j.postId === rev.id && j.platform === platform && j.status !== "cancelled");
    if (existing) {
      if (existing.status === "scheduled" || existing.status === "queued") {
        existing.plannedAt = at;
        existing.status = publishNow ? "queued" : "scheduled";
        existing.lastError = undefined;
      }
      continue;
    }
    D().jobs.unshift({ id: nextId("job", "j"), postId: rev.id, postTitle: title, accountId: acc.id, platform, plannedAt: at, attempts: 0, status: publishNow ? "queued" : "scheduled", retryEligible: false });
  }
  for (const j of D().jobs) if (j.postId === rev.id && !targets.includes(j.platform) && (j.status === "scheduled" || j.status === "queued")) j.status = "cancelled";
  return post;
}

export const createHandlers = [
  route<{ id: string }>("post", "/stories/:id/drafts", ({ params }) => {
    const u = requireCan("content.edit", "Analysts can't generate drafts.");
    if (isResponse(u)) return u;
    const story = storyById(params.id);
    if (!story) return notFound("That story");
    if (story.status === "rejected") return invalid("This story was rejected. Restore it before drafting.");
    return json(draftPayload(newDraftFromStory(story, u)), 201);
  }),

  route("get", "/drafts", () => {
    const u = requireUser();
    if (isResponse(u)) return u;
    const items = D().drafts.map((d) => {
      const r = currentRev(d);
      return { id: d.id, storyId: d.storyId, headline: r.headline, revision: r.number, status: r.status, createdBy: r.createdBy, updatedAt: r.updatedAt ?? r.createdAt };
    });
    items.sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
    return json({ items, nextCursor: null });
  }),

  route<{ id: string }>("get", "/drafts/:id", ({ params }) => {
    const u = requireUser();
    if (isResponse(u)) return u;
    const d = draftById(params.id);
    if (!d) return notFound("That draft");
    return json(draftPayload(d));
  }),

  // Autosave. If-Match carries the revision version; a moved version is a 409 edit conflict.
  route<{ id: string; rev: string }>("patch", "/drafts/:id/revisions/:rev", async ({ params, request }) => {
    const u = requireCan("content.edit", "Analysts can't edit drafts.");
    if (isResponse(u)) return u;
    const d = draftById(params.id);
    const rev = d?.revisions.find((r) => r.id === params.rev);
    if (!d || !rev) return notFound("That revision");
    if (rev.locked) return fail(409, "locked", `Revision ${rev.number} is locked (${rev.status.replace("_", " ")}). Start a new revision to edit.`);
    const ifMatch = Number(request.headers.get("If-Match") ?? rev.version ?? 1);
    if (ifMatch !== (rev.version ?? 1)) {
      return fail(409, "conflict", `${nameOf(rev.updatedBy)} saved a newer version`, { by: nameOf(rev.updatedBy), at: rev.updatedAt, serverVersion: rev.version });
    }
    const b = await body<Partial<Revision>>(request);
    const allowed: Array<keyof Revision> = ["headline", "summary", "body", "category", "language", "tone", "hashtags", "attribution", "platforms", "creative"];
    for (const k of allowed) if (b[k] !== undefined) (rev as unknown as Record<string, unknown>)[k] = b[k];
    if (b.creative && rev.creative?.render && JSON.stringify(b.creative.fields) !== JSON.stringify(currentFields(d, rev))) {
      // Field edits make the previous render stale.
    }
    rev.version = (rev.version ?? 1) + 1;
    rev.updatedAt = nowIso();
    rev.updatedBy = u.id;
    d.serverSavedAt = rev.updatedAt;
    return json({ version: rev.version, savedAt: rev.updatedAt, revision: { ...rev, platforms: rev.platforms.map((p) => validatePlatform(p, rev)) }, readiness: readiness(d, rev) });
  }),

  // Branch: edit a locked revision → new revision (invalidates approval if approved).
  route<{ id: string }>("post", "/drafts/:id/revisions", async ({ params, request }) => {
    const u = requireCan("content.edit");
    if (isResponse(u)) return u;
    const d = draftById(params.id);
    if (!d) return notFound("That draft");
    const { from } = await body<{ from?: string }>(request);
    const src = d.revisions.find((r) => r.id === (from ?? d.currentRevisionId));
    if (!src) return notFound("That revision");
    if (src.status === "in_review") return fail(409, "in_review", `Revision ${src.number} is with an approver. Ask them to request changes before editing.`);
    const result = branchRevision(d, src, u);
    return json({ ...draftPayload(d), cancelledJobs: result.cancelledJobs, invalidatedApproval: result.invalidatedApproval }, 201);
  }),

  // Regenerate a field → always a new revision when the current one is locked; otherwise new options in place.
  route<{ id: string; rev: string }>("post", "/drafts/:id/revisions/:rev/regenerate", async ({ params, request }) => {
    const u = requireCan("content.edit");
    if (isResponse(u)) return u;
    const d = draftById(params.id);
    let rev = d?.revisions.find((r) => r.id === params.rev);
    const story = d ? storyById(d.storyId) : undefined;
    if (!d || !rev || !story) return notFound("That revision");
    const { field } = await body<{ field?: string }>(request);
    let branched = false;
    if (rev.locked) {
      if (rev.status === "in_review") return fail(409, "in_review", `Revision ${rev.number} is with an approver.`);
      rev = branchRevision(d, rev, u).revision;
      branched = true;
    }
    if (field === "headline") {
      const variants = [story.title.replace(/:\s*final score$/i, ""), rev.headline.replace(/edge/i, "beat"), `${rev.headline.split(" ").slice(0, 4).join(" ")} — ${story.category}`];
      rev.headline = variants.find((v) => v !== rev!.headline) ?? rev.headline;
    } else if (field?.startsWith("caption:")) {
      const platform = field.split(":")[1] as Platform;
      const caps = generateCaptions(story, rev.headline)[platform];
      const pv = rev.platforms.find((p) => p.platform === platform);
      if (pv) {
        pv.captionOptions = caps;
        pv.caption = caps[0]!;
      } else rev.platforms.push(buildPlatform(platform, caps, `${rev.headline}`));
    }
    rev.version = (rev.version ?? 1) + 1;
    rev.updatedAt = nowIso();
    rev.updatedBy = u.id;
    return json({ ...draftPayload(d), branched });
  }),

  route<{ id: string; rev: string }>("post", "/drafts/:id/revisions/:rev/render", async ({ params, request }) => {
    const u = requireCan("content.edit");
    if (isResponse(u)) return u;
    const d = draftById(params.id);
    const rev = d?.revisions.find((r) => r.id === params.rev);
    if (!d || !rev) return notFound("That revision");
    if (rev.locked) return fail(409, "locked", "This revision is locked. Start a new revision to re-render.");
    const b = await body<{ templateId?: TemplateId; ratio?: Ratio; fields?: Record<string, string>; imageAssetId?: string | null }>(request);
    const templateId = b.templateId ?? rev.creative?.templateId ?? "breaking";
    const ratio = b.ratio ?? "4:5";
    const fields = b.fields ?? rev.creative?.fields ?? {};
    const asset = b.imageAssetId ? D().media.find((m) => m.id === b.imageAssetId) : undefined;
    const [width, height] = RATIO_SIZE[ratio];
    const problem =
      asset && asset.clearance !== "cleared"
        ? `“${asset.title}” is ${asset.clearance}. Pick a rights-cleared image or go text-only.`
        : (fields.headline?.length ?? 0) > 110
          ? "Headline is over 110 characters, the template maximum."
          : Object.entries(fields).some(([k, v]) => ["home", "away"].includes(k) && v.length > 20)
            ? "A team name is over 20 characters, the template maximum."
            : undefined;
    rev.creative = {
      templateId,
      fields,
      imageAssetId: asset?.id,
      render: problem
        ? { id: nextId("misc", "r-"), templateId, templateVersion: TEMPLATE_VERSION[templateId], ratio, width, height, status: "failed", error: problem }
        : { id: nextId("misc", "r-"), templateId, templateVersion: TEMPLATE_VERSION[templateId], ratio, width, height, status: "ready", sizeBytes: Math.round(width * height * 0.29), renderedAt: nowIso(), url: `/render/${templateId}?ratio=${encodeURIComponent(ratio)}&data=${encodeURIComponent(JSON.stringify(fields))}` },
    };
    rev.version = (rev.version ?? 1) + 1;
    rev.updatedAt = nowIso();
    rev.updatedBy = u.id;
    return json({ render: rev.creative.render, version: rev.version, readiness: readiness(d, rev) });
  }),

  route<{ id: string }>("get", "/drafts/:id/readiness", ({ params }) => {
    const d = draftById(params.id);
    if (!d) return notFound("That draft");
    return json(readiness(d, currentRev(d)));
  }),

  route<{ id: string }>("post", "/drafts/:id/submit", async ({ params, request }) => {
    const u = requireCan("content.edit", "Analysts can't submit drafts.");
    if (isResponse(u)) return u;
    const d = draftById(params.id);
    if (!d) return notFound("That draft");
    const rev = currentRev(d);
    if (rev.locked) return fail(409, "locked", `Revision ${rev.number} is already ${rev.status.replace("_", " ")}.`);
    const checks = readiness(d, rev);
    const blockers = checks.filter((c) => c.blocking && !c.passed);
    if (blockers.length) return invalid(`Can't submit: ${blockers.map((b) => `${b.label} — ${b.detail}`).join("; ")}`, { checks });
    const { priority = "normal" } = await body<{ priority?: ApprovalRequest["priority"] }>(request);
    const approver = approverFor(u.id);
    rev.status = "in_review";
    rev.locked = true;
    const appr: ApprovalRequest = {
      id: nextId("approval", "ap-"),
      draftId: d.id,
      revisionId: rev.id,
      revisionNumber: rev.number,
      title: rev.headline,
      category: rev.category,
      priority,
      submittedBy: u.id,
      submittedAt: nowIso(),
      assigneeId: approver?.id,
      targets: rev.platforms.map((p) => p.platform),
      checks,
      status: "pending",
    };
    D().approvals.unshift(appr);
    logActivity(u, `submitted “${rev.headline}” for review`, { type: "draft", id: d.id, label: rev.headline });
    if (approver) notify([approver.id], { kind: "approvals", title: `${u.displayName} submitted for review:`, body: `“${rev.headline}”.`, action: { label: "Review", href: `/approvals/${appr.id}` } });
    return json({ ...draftPayload(d), approval: { ...appr, assigneeName: appr.assigneeId ? nameOf(appr.assigneeId) : undefined } }, 201);
  }),

  route("get", "/media", () => json({ items: D().media, nextCursor: null })),

  // ─── Approvals ────────────────────────────────────────────────────────
  route("get", "/approvals", ({ request }) => {
    const u = requireUser();
    if (isResponse(u)) return u;
    const filter = new URL(request.url).searchParams.get("filter") ?? "mine";
    const open = D().approvals.filter((a) => a.status === "pending" || a.status === "changes_requested");
    const sorted = (xs: ApprovalRequest[]) => [...xs].sort((a, b) => PRIORITY[a.priority] - PRIORITY[b.priority] || b.submittedAt.localeCompare(a.submittedAt));
    const mine = open.filter((a) => a.status === "pending" && a.assigneeId === u.id);
    const changes = open.filter((a) => a.status === "changes_requested");
    const items = filter === "all" ? open : filter === "changes" ? changes : filter === "high" ? open.filter((a) => a.priority === "high" && a.status === "pending") : mine;
    return json({ items: sorted(items).map(inboxRow), counts: { mine: mine.length, all: open.length, changes: changes.length, high: open.filter((a) => a.priority === "high" && a.status === "pending").length }, nextCursor: null });
  }),
  route<{ id: string }>("get", "/approvals/:id", ({ params }) => {
    const u = requireUser();
    if (isResponse(u)) return u;
    const a = D().approvals.find((x) => x.id === params.id);
    if (!a) return notFound("That approval");
    return json(approvalDetail(a));
  }),
  route<{ id: string }>("patch", "/approvals/:id", async ({ params, request }) => {
    const u = requireCan("approval.decide", "Only Approvers and Owners can reassign reviews.");
    if (isResponse(u)) return u;
    const a = D().approvals.find((x) => x.id === params.id);
    if (!a) return notFound("That approval");
    const { assigneeId } = await body<{ assigneeId?: string }>(request);
    a.assigneeId = assigneeId;
    if (assigneeId && assigneeId !== u.id) notify([assigneeId], { kind: "approvals", title: `${u.displayName} assigned you a review:`, body: `“${a.title}”.`, action: { label: "Review", href: `/approvals/${a.id}` } });
    logActivity(u, `reassigned “${a.title}” to ${nameOf(assigneeId)}`, { type: "approval", id: a.id, label: a.title });
    return json(approvalDetail(a));
  }),
  route<{ id: string; op: string }>("post", "/approvals/:id/:op", async ({ params, request }) => {
    const u = requireUser();
    if (isResponse(u)) return u;
    const a = D().approvals.find((x) => x.id === params.id);
    if (!a) return notFound("That approval");
    if (!canDecideOn(u.role, u.id, a.submittedBy)) {
      return forbidden(a.submittedBy === u.id ? "You can't approve or reject your own work. Another approver has to review it." : "Only Approvers and Owners can decide on reviews.");
    }
    if (a.status !== "pending") return fail(409, "decided", `This revision was already ${a.status.replace("_", " ")}.`);
    const d = draftById(a.draftId)!;
    const rev = d.revisions.find((r) => r.id === a.revisionId)!;
    const b = await body<{ mode?: "schedule" | "now"; at?: string; targets?: Platform[]; reason?: string; note?: string }>(request);
    if (params.op === "approve") {
      const checks = readiness(d, rev);
      const blockers = checks.filter((c) => c.blocking && !c.passed);
      if (blockers.length) return invalid(`Can't approve: ${blockers.map((x) => `${x.label} — ${x.detail}`).join("; ")}`);
      const targets = b.targets?.length ? b.targets : a.targets;
      const at = b.mode === "now" ? nowIso() : b.at;
      if (!at) return invalid("Pick a date and time to schedule.");
      if (b.mode !== "now" && Date.parse(at) < now().getTime() - 60_000) return invalid("That time has passed. Pick a time in the future.");
      for (const r of d.revisions) if (r.status === "approved" && r.id !== rev.id) r.status = "superseded";
      rev.status = "approved";
      a.status = "approved";
      a.decision = { by: u.id, at: nowIso() };
      const post = schedule(rev, rev.headline, at, targets, b.mode === "now");
      logActivity(u, `approved revision ${rev.number} of “${rev.headline}”${b.mode === "now" ? " and published now" : ""}`, { type: "approval", id: a.id, label: rev.headline });
      notify([a.submittedBy], { kind: "approvals", title: `${u.displayName} approved`, body: `“${rev.headline}”${b.mode === "now" ? " · publishing now" : ""}.`, action: { label: b.mode === "now" ? "Open queue" : "Open calendar", href: b.mode === "now" ? "/queue" : "/calendar" } });
      return json({ ...approvalDetail(a), post });
    }
    if (params.op === "reject") {
      if (!b.reason) return invalid("Choose a reason.");
      if ((b.note?.length ?? 0) > 500) return invalid("Keep the note under 500 characters.");
      a.status = "rejected";
      rev.status = "changes_requested";
      a.decision = { by: u.id, at: nowIso(), reason: b.reason, note: b.note };
      logActivity(u, `rejected revision ${rev.number} of “${rev.headline}”: ${b.reason}`, { type: "approval", id: a.id, label: rev.headline });
      notify([a.submittedBy], { kind: "approvals", title: `${u.displayName} rejected`, body: `“${rev.headline}” · ${b.reason}${b.note ? `: ${b.note}` : ""}`, action: { label: "Open draft", href: `/studio/${d.id}` } });
      return json(approvalDetail(a));
    }
    if (params.op === "request-changes") {
      if (!b.note?.trim()) return invalid("Tell the editor what to change.");
      a.status = "changes_requested";
      rev.status = "changes_requested";
      a.decision = { by: u.id, at: nowIso(), note: b.note.trim() };
      logActivity(u, `requested changes on “${rev.headline}”`, { type: "approval", id: a.id, label: rev.headline });
      notify([a.submittedBy], { kind: "approvals", title: `${u.displayName} requested changes`, body: `on “${rev.headline}”: ${b.note.trim()}`, action: { label: "Open draft", href: `/studio/${d.id}` } });
      return json(approvalDetail(a));
    }
    return notFound("That action");
  }),
];

function currentFields(_d: Draft, rev: Revision) {
  return rev.creative?.fields;
}
