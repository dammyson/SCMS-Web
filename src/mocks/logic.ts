// Server-side editorial rules for the mock API: readiness, approval check tiles, draft generation
// from verified claims only, and revision branching (editing a locked/approved revision).
import { captionCount, hashtagCount, PLATFORM_LIMIT, CATEGORY_LABEL } from "../lib/format";
import { nowIso } from "../lib/clock";
import { accountForPlatform, getDb, logActivity, nextId, storyById, userById } from "./db";
import type { Category, Draft, PlatformVersion, Platform, ReadinessCheck, Revision, Story, TemplateId, User } from "../types/domain";

const D = getDb;

export const usableClaims = (story: Story) => story.claims.filter((c) => c.state === "verified" && !c.excludedFromDrafts);
export const excludedClaims = (story: Story) =>
  story.claims.filter((c) => c.state !== "verified" || c.excludedFromDrafts || (story.isRumor && c.state !== "verified"));

export function validatePlatform(p: PlatformVersion, rev: Revision): PlatformVersion {
  const { count } = captionCount(p.platform, p.caption);
  const problems: string[] = [];
  if (!p.caption.trim()) problems.push("Caption is empty");
  if (count > PLATFORM_LIMIT[p.platform]) problems.push(`Caption is over the ${PLATFORM_LIMIT[p.platform].toLocaleString("en-GB")} limit`);
  if (p.platform === "instagram") {
    if (hashtagCount(p.caption) > 30) problems.push("More than 30 hashtags");
    if (rev.creative?.render?.status !== "ready") problems.push("Instagram needs a rendered image");
    if (!p.altText?.trim()) problems.push("Instagram needs alt text");
  }
  return { ...p, charCount: count, charLimit: PLATFORM_LIMIT[p.platform], valid: problems.length === 0, problems };
}

export function readiness(draft: Draft, rev: Revision): ReadinessCheck[] {
  const story = storyById(draft.storyId);
  const checks: ReadinessCheck[] = [];
  const usedDisputed = story
    ? story.claims.filter((c) => c.state !== "verified" && !(rev.excludedClaimIds ?? []).includes(c.id))
    : [];
  const verified = story?.status === "verified" && usedDisputed.length === 0;
  checks.push({
    key: "verification",
    label: "Verification",
    passed: verified,
    blocking: true,
    detail: !story
      ? "No story linked"
      : story.status !== "verified"
        ? `Story is ${story.status} · verify it before submitting`
        : usedDisputed.length
          ? `${usedDisputed.length} unverified claim used in copy`
          : "All claims used are verified",
  });
  const asset = rev.creative?.imageAssetId ? D().media.find((m) => m.id === rev.creative!.imageAssetId) : undefined;
  const targets = rev.platforms.map((p) => p.platform);
  const assetOk = !asset || (asset.clearance === "cleared" && targets.every((t) => asset.permittedPlatforms.includes(t)));
  checks.push({
    key: "rights",
    label: "Rights",
    passed: assetOk,
    blocking: true,
    detail: !asset
      ? "Text-only graphic · no licensed media"
      : assetOk
        ? `Licensed image cleared for ${targets.length === 3 ? "all platforms" : targets.join(", ")}`
        : `Image “${asset.title}” isn't cleared for every target`,
  });
  const platforms = rev.platforms.map((p) => validatePlatform(p, rev));
  const bad = platforms.filter((p) => !p.valid);
  const names = platforms.map((p) => ({ x: "X", instagram: "Instagram", facebook: "Facebook" })[p.platform]);
  checks.push({
    key: "format",
    label: "Format",
    passed: bad.length === 0 && platforms.length > 0,
    blocking: true,
    detail:
      platforms.length === 0
        ? "Pick at least one platform"
        : bad.length
          ? bad.map((p) => p.problems.join(", ")).join(" · ")
          : `${joinList(names)} ${names.length === 1 ? "version" : "versions"} valid`,
  });
  const dup = D().drafts.some(
    (d) =>
      d.id !== draft.id &&
      d.revisions.some((r) => r.status === "approved" && r.headline.trim().toLowerCase() === rev.headline.trim().toLowerCase()),
  );
  checks.push({
    key: "duplicate",
    label: "Duplicate check",
    passed: !dup,
    blocking: true,
    detail: dup ? "A similar post was approved in the last 24 h" : "No similar post in the last 24 h",
  });
  const attributed = rev.attribution.replace(/^Data:\s*/i, "").trim();
  checks.push({
    key: "sources",
    label: "Sources referenced",
    passed: attributed.length > 0,
    blocking: true,
    detail: attributed || "Add a source attribution",
  });
  checks.push({
    key: "approval",
    label: "Approval required",
    passed: true,
    blocking: false,
    detail: "Will go to Approvals · schedule after approval",
  });
  return checks;
}

const joinList = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** Tiles on the approval detail (Verification, Rights, Duplicate check, Excluded claim). */
export function approvalTiles(draft: Draft, rev: Revision) {
  const story = storyById(draft.storyId);
  const checks = readiness(draft, rev);
  const by = (k: ReadinessCheck["key"]) => checks.find((c) => c.key === k)!;
  const independent = story ? Math.max(0, ...story.claims.filter((c) => c.state === "verified").map((c) => c.evidenceIds.length)) : 0;
  const excluded = story ? story.claims.filter((c) => (rev.excludedClaimIds ?? []).includes(c.id) || c.state !== "verified") : [];
  const disputed = excluded.filter((c) => c.state === "disputed");
  return [
    {
      key: "verification",
      label: "Verification",
      value: story?.status === "verified" ? `Verified · ${Math.round(story.confidence * 100)}%` : `${cap(story?.status ?? "unknown")}`,
      detail: `${independent} independent ${independent === 1 ? "source" : "sources"}`,
      tone: by("verification").passed ? "ok" : "danger",
    },
    { key: "rights", label: "Rights", value: by("rights").passed ? "Cleared" : "Blocked", detail: rev.creative?.imageAssetId ? by("rights").detail : "Text-only graphic", tone: by("rights").passed ? "ok" : "danger" },
    { key: "duplicate", label: "Duplicate check", value: by("duplicate").passed ? "No match" : "Possible duplicate", detail: "Last 24 h, all accounts", tone: by("duplicate").passed ? "ok" : "warn" },
    {
      key: "excluded",
      label: disputed.length + excluded.length === 1 ? "Excluded claim" : "Excluded claims",
      value: disputed.length ? `${disputed.length} disputed` : excluded.length ? `${excluded.length} unverified` : "None",
      detail: (disputed[0] ?? excluded[0]) ? `${(disputed[0] ?? excluded[0])!.text.split(":")[0]} kept out` : "Every claim is verified",
      tone: excluded.length ? "warn" : "ok",
    },
  ] as const;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function templateFor(category: Category, story: Story): TemplateId {
  if (category === "result") return "full_time";
  if (category === "transfer") return "transfer";
  if (category === "preview") return "preview";
  return story.isRumor ? "breaking" : "breaking";
}

/** Builds platform captions from verified claims only. Disputed / single-source / rumor claims never appear. */
export function generateCaptions(story: Story, headline: string): Record<Platform, string[]> {
  const facts = usableClaims(story).map((c) => c.text.replace(/\s*\(.*?\)\s*/g, " ").trim());
  const lead = facts[0] ?? headline;
  const second = facts[1] ? ` ${facts[1].replace(/^[^:]+:\s*/, "")}.` : "";
  const tag = `#${story.league.replace(/\s+/g, "")}`;
  const label = story.isRumor ? "UNCONFIRMED" : CATEGORY_LABEL[story.category].toUpperCase();
  const rumorNote = story.isRumor ? " Not confirmed by the clubs." : "";
  return {
    x: [
      `${label} | ${headline}.${rumorNote} ${tag}`,
      `${headline}.${second}${rumorNote} ${tag}`.replace(/\s+/g, " "),
      `${lead}.${rumorNote}`,
    ],
    instagram: [
      `${headline}.${rumorNote}\n\n${lead}.${second} ${tag}`,
      `${headline}. ${tag}`,
      `${lead}.${second}${rumorNote}`,
    ],
    facebook: [`${headline}.${second}${rumorNote}`, `${lead}.${rumorNote}`, `${headline}.`],
  };
}

export function buildPlatform(platform: Platform, options: string[], altText: string): PlatformVersion {
  const acc = accountForPlatform(platform);
  const caption = options[0] ?? "";
  return {
    platform,
    accountId: acc?.id ?? `acc-${platform}`,
    captionOptions: options,
    caption,
    altText: platform === "facebook" ? undefined : altText,
    charCount: captionCount(platform, caption).count,
    charLimit: PLATFORM_LIMIT[platform],
    valid: true,
    problems: [],
  };
}

export function creativeFields(templateId: TemplateId, story: Story, headline: string): Record<string, string> {
  const date = new Date(story.createdAt).toUTCString().slice(0, 16).toUpperCase();
  switch (templateId) {
    case "full_time": {
      const m = story.title.match(/^(.+?)\s+(\d+)\s*[–-]\s*(\d+)\s+(.+?)(:|$)/);
      return {
        home: m?.[1] ?? "Home",
        homeScore: m?.[2] ?? "0",
        awayScore: m?.[3] ?? "0",
        away: m?.[4] ?? "Away",
        competition: `${story.league.toUpperCase()}`,
        date,
      };
    }
    case "transfer":
      return { status: story.isRumor ? "rumour" : "confirmed", player: "Player", fromClub: "From club", toClub: "To club", detail: headline, source: "Source: club statements" };
    case "preview":
      return { home: "Home", away: "Away", competition: story.league.toUpperCase(), kickoff: "TBC", tz: "Time to be confirmed", date, venue: "Venue TBC" };
    default:
      return { label: story.isRumor ? "DEVELOPING" : "CONFIRMED", headline, sub: usableClaims(story)[0]?.text ?? "", date, source: "Source: verified feeds" };
  }
}

export function newDraftFromStory(story: Story, user: User): Draft {
  const headline = story.title.replace(/:\s*final score$/i, "").replace(/\s*—.*$/, "");
  const caps = generateCaptions(story, headline);
  const alt = `${CATEGORY_LABEL[story.category]} graphic: ${headline}`;
  const templateId = templateFor(story.category, story);
  const draftId = `dr-${story.id.replace(/^ST-/, "")}-${nextId("draft", "")}`;
  const rev: Revision = {
    id: `rev-${draftId.slice(3)}-1`,
    number: 1,
    status: "draft",
    locked: false,
    headline,
    summary: usableClaims(story).map((c) => c.text).join(". "),
    category: story.category,
    language: "en-GB",
    tone: "neutral",
    hashtags: [`#${story.league.replace(/\s+/g, "")}`],
    attribution: `Data: ${[...new Set(story.evidence.filter((e) => e.rights === "facts_and_data").map((e) => e.sourceName.replace(/ API$/, "")))].join(", ")}`,
    platforms: (["x", "instagram", "facebook"] as Platform[]).map((p) => buildPlatform(p, caps[p], alt)),
    creative: { templateId, fields: creativeFields(templateId, story, headline) },
    createdBy: user.id,
    createdAt: nowIso(),
    version: 1,
    updatedAt: nowIso(),
    updatedBy: user.id,
    excludedClaimIds: excludedClaims(story).map((c) => c.id),
  };
  const draft: Draft = { id: draftId, storyId: story.id, currentRevisionId: rev.id, revisions: [rev], serverSavedAt: nowIso() };
  D().drafts.unshift(draft);
  logActivity(user, `generated a draft for “${story.title}”`, { type: "draft", id: draft.id, label: headline });
  return draft;
}

export interface BranchResult {
  revision: Revision;
  cancelledJobs: number;
  invalidatedApproval: boolean;
}

/**
 * Editing a locked revision makes a new one. If the source revision was approved, its approval is
 * invalidated (revision → superseded) and its unpublished jobs are cancelled.
 */
export function branchRevision(draft: Draft, from: Revision, user: User): BranchResult {
  const number = Math.max(...draft.revisions.map((r) => r.number)) + 1;
  let cancelledJobs = 0;
  let invalidatedApproval = false;
  if (from.status === "approved") {
    from.status = "superseded";
    invalidatedApproval = true;
    for (const j of D().jobs) {
      if (j.postId === from.id && (j.status === "scheduled" || j.status === "queued" || j.status === "retry_wait")) {
        j.status = "cancelled";
        j.lastError = `Cancelled · revision ${from.number} edited (now revision ${number})`;
        cancelledJobs += 1;
      }
    }
    for (const sp of D().scheduled) if (sp.revisionId === from.id && sp.status !== "published") sp.status = "cancelled";
    const appr = D().approvals.find((a) => a.revisionId === from.id && a.status === "approved");
    if (appr) appr.decision = { ...appr.decision!, note: `Invalidated · revision ${number} created` };
  }
  const rev: Revision = {
    ...JSON.parse(JSON.stringify(from)),
    id: `rev-${draft.id.slice(3)}-${number}`,
    number,
    status: "draft",
    locked: false,
    createdBy: user.id,
    createdAt: nowIso(),
    version: 1,
    updatedAt: nowIso(),
    updatedBy: user.id,
    basedOn: from.number,
  };
  if (rev.creative?.render) rev.creative.render = { ...rev.creative.render };
  draft.revisions.push(rev);
  draft.currentRevisionId = rev.id;
  draft.serverSavedAt = nowIso();
  logActivity(user, `started revision ${number} of “${from.headline}”${invalidatedApproval ? " (approval invalidated)" : ""}`, {
    type: "draft",
    id: draft.id,
    label: from.headline,
  });
  return { revision: rev, cancelledJobs, invalidatedApproval };
}

export const nameOf = (id?: string) => userById(id)?.displayName ?? "Unassigned";
