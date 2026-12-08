// Backend shapes → the UI's domain types (src/types/domain.ts).
import { validatePlatform } from "@/lib/rules";
import { PLATFORM_LABEL, PLATFORM_LIMIT } from "@/lib/format";
import type {
  Category,
  Claim,
  ClaimState,
  DeliveryJob,
  DraftStatus,
  Evidence,
  NewsItem,
  Platform,
  PlatformVersion,
  ReadinessCheck,
  Revision,
  RightsLevel,
  Role,
  SocialAccount,
  Source,
  SourceTier,
  Story,
  StoryStatus,
  TemplateId,
  User,
} from "@/types/domain";
import { getDraftExtras, getProfile } from "./local";
import { nameOf, type Ctx } from "./ref";
import type {
  BAccount,
  BClaim,
  BDraft,
  BIssue,
  BItem,
  BJob,
  BMe,
  BRevision,
  BSource,
  BStory,
  BStoryDetail,
} from "./types";

const browserTz = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

// ─── People ──────────────────────────────────────────────────────────────
/** The backend has five roles with fine-grained permissions; the UI has four. Derive from permissions. */
export function roleFor(permissions: string[]): Role {
  const p = new Set(permissions);
  if (p.has("users:manage")) return "owner";
  if (p.has("approvals:decide") || p.has("publish:write")) return "approver";
  if (p.has("drafts:write") || p.has("stories:write")) return "editor";
  return "analyst";
}

/** Same mapping from role names, for other people (their permission list isn't visible). */
export function roleFromRoles(roles: string[]): Role {
  if (roles.includes("admin")) return "owner";
  if (roles.includes("reviewer") || roles.includes("publisher")) return "approver";
  if (roles.includes("editor")) return "editor";
  return "analyst";
}

export function mapMe(me: BMe): User {
  const extra = getProfile(me.id);
  return {
    id: me.id,
    fullName: extra.fullName ?? me.name,
    displayName: extra.displayName ?? me.name,
    email: me.email,
    role: roleFor(me.permissions),
    timeZone: extra.timeZone ?? browserTz(),
    twoFactorEnabled: false,
    status: me.status === "active" ? "active" : me.status === "invited" ? "invited" : "deactivated",
  };
}

// ─── Categories ──────────────────────────────────────────────────────────
const CATEGORY_IN: Record<string, Category> = {
  match_result: "result",
  result: "result",
  news: "news",
  preview: "preview",
  transfer: "transfer",
  stats: "stats",
  comparison: "stats",
  opinion: "opinion",
};
const CATEGORY_OUT: Record<Category, string> = {
  result: "match_result",
  news: "news",
  preview: "preview",
  transfer: "transfer",
  stats: "stats",
  opinion: "news",
};
export const toCategory = (c: string): Category => CATEGORY_IN[c] ?? "news";
export const fromCategory = (c: Category): string => CATEGORY_OUT[c] ?? "news";

// ─── Sources ─────────────────────────────────────────────────────────────
export const tierOf = (t: number): SourceTier => (t <= 1 ? 1 : t === 2 ? 2 : 3);

export function rightsOf(r: BSource["rights_policy"] | undefined, kind?: BSource["kind"]): RightsLevel {
  if (!r) return "reference_only";
  if (r.store_excerpt && r.allow_model_input && r.commercial_use) return "facts_and_data";
  if (r.store_excerpt) return "link_and_headline";
  if (kind === "manual") return "reference_only";
  return r.allow_model_input ? "link_only" : "metadata_only";
}

export function mapSource(s: BSource, c?: Pick<Ctx, "sports">): Source {
  const r = s.rights_policy ?? {};
  const allowed: Source["allowedFields"] = ["headline", "link", "timestamps"];
  if (r.store_excerpt) allowed.push("summary");
  if (r.allow_model_input && r.commercial_use) allowed.push("full_text");
  return {
    id: s.id,
    name: s.name,
    type: s.kind === "licensed_api" ? "api" : s.kind,
    url: s.endpoint ?? undefined,
    sport: (s.sport_id && c?.sports.get(s.sport_id)) || "football",
    language: "en",
    tier: tierOf(s.tier),
    rights: rightsOf(r, s.kind),
    allowedFields: allowed,
    pollIntervalSec: s.poll_seconds,
    credentialRef: s.has_secret ? "Stored reference (hidden)" : undefined,
    retentionNotes: r.retention_days
      ? `Keep ${r.retention_days} days${r.license ? ` · licence ${r.license}` : ""}`
      : r.license && r.license !== "unspecified"
        ? `Licence ${r.license}`
        : undefined,
    enabled: s.enabled,
    lastSuccessAt: s.last_synced_at ?? undefined,
    lastErrorAt: s.last_error ? (s.last_synced_at ?? s.created_at) : undefined,
    lastError: s.last_error ?? undefined,
    nextRunAt:
      s.enabled && s.kind !== "manual" && s.last_synced_at
        ? new Date(Date.parse(s.last_synced_at) + s.poll_seconds * 1000).toISOString()
        : undefined,
    health: !s.enabled ? "paused" : s.last_error ? "failing" : "ok",
  };
}

// ─── Items ───────────────────────────────────────────────────────────────
export function mapItem(it: BItem, c: Ctx, storyOf?: Map<string, string>) {
  const src = c.sources.get(it.source_id);
  const meta = it.metadata ?? {};
  const restricted = !it.rights?.store_excerpt && !it.rights?.allow_model_input;
  const item: NewsItem = {
    id: it.id,
    sourceId: it.source_id,
    headline: it.headline,
    url: it.canonical_url ?? "",
    publishedAt: it.source_published_at ?? it.fetched_at,
    receivedAt: it.fetched_at,
    league: typeof meta.competition === "string" ? meta.competition : undefined,
    language: "en",
    evidenceCount: 1,
    status: it.status === "clustered" ? "in_story" : it.status === "new" ? "new" : "dismissed",
    restricted: restricted ? { reason: "Licence allows metadata only", reuseBlocked: true } : undefined,
    storyId: storyOf?.get(it.id),
  };
  return {
    ...item,
    sourceName: src?.name ?? "Unknown source",
    tier: tierOf(src?.tier ?? 3),
    sourceHealth: src ? mapSource(src).health : "ok",
    clusterLabel: it.status === "clustered" ? "In a story" : "Unique",
    evidenceLabel: src?.kind === "licensed_api" ? "1 structured" : "1 source",
  };
}

// ─── Claims & stories ────────────────────────────────────────────────────
const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));

/** A one-line, human version of a structured claim. */
export function claimText(c: BClaim): string {
  const v = c.value_json ?? {};
  switch (c.claim_type) {
    case "score":
      return `${str(v.status) === "FT" || !v.status ? "Full time" : str(v.status)}: ${str(v.home)} ${str(v.home_score)}–${str(v.away_score)} ${str(v.away)}${v.competition ? ` (${str(v.competition)})` : ""}`;
    case "fixture":
      return `${str(v.home)} v ${str(v.away)}${v.kickoff ? `, kickoff ${str(v.kickoff).replace("T", " ").replace(/:00Z$/, " UTC")}` : ""}${v.venue ? ` at ${str(v.venue)}` : ""}`;
    case "transfer":
      return `${str(v.player)}${v.from ? ` from ${str(v.from)}` : ""} to ${str(v.to)}${v.fee ? ` (${str(v.fee)})` : ""}`;
    default: {
      const text = v.text ?? v.value ?? v.headline;
      if (text) return str(text);
      const parts = Object.entries(v).map(([k, x]) => `${k.replace(/_/g, " ")}: ${str(x)}`);
      return `${c.fact_key.replace(/[._]/g, " ")}${parts.length ? ` — ${parts.join(", ")}` : ""}`;
    }
  }
}

export function claimState(c: BClaim): ClaimState {
  if (c.status === "verified") return "verified";
  if (c.status === "disputed" || c.status === "rejected" || c.contradiction) return "disputed";
  return "single_source";
}

/** Usable in generated copy: verified, or a rumour an editor decided to run with its label. */
export const claimUsable = (c: BClaim) =>
  c.status === "verified" || (c.status === "rumor" && !!c.decided_by && c.label === "rumor");

export function storyStatus(s: BStory): StoryStatus {
  return s.state === "merged" ? "rejected" : s.state;
}

export function leagueOf(s: BStory, c: Ctx, items?: BItem[]): string {
  if (s.league_id && c.leagues.get(s.league_id)) return c.leagues.get(s.league_id)!;
  const comp = items?.map((i) => i.metadata?.competition).find((x) => typeof x === "string");
  if (typeof comp === "string") return comp;
  const prefix = s.event_key?.split(":")[0];
  return prefix ? prefix.replace(/-/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()) : "—";
}

const DEFAULT_CONFIDENCE: Record<StoryStatus, number> = {
  new: 0.4,
  researching: 0.5,
  verified: 0.85,
  disputed: 0.3,
  rejected: 0,
};

export function mapStory(s: BStory | BStoryDetail, c: Ctx): Story & { assigneeName?: string } {
  const detail = "claims" in s ? s : undefined;
  const items = detail?.items ?? [];
  const itemById = new Map(items.map((i) => [i.id, i]));
  const evidence: Evidence[] = [];
  const seen = new Set<string>();
  const claims: Claim[] = (detail?.claims ?? []).map((cl) => {
    const evIds: string[] = [];
    for (const e of cl.evidence) {
      const it = itemById.get(e.item_id);
      const src = it ? c.sources.get(it.source_id) : undefined;
      evIds.push(e.id);
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      evidence.push({
        id: e.id,
        sourceId: it?.source_id ?? "",
        sourceName: src?.name ?? "Source",
        tier: tierOf(e.source_tier),
        url: it?.canonical_url ?? "",
        note: `${e.contradicts ? "Disagrees with this claim · " : ""}${it ? it.headline : "Source item"}${e.excerpt_locator?.field ? ` (from ${str(e.excerpt_locator.field)})` : ""}`,
        publishedAt: it?.source_published_at ?? it?.fetched_at ?? s.created_at,
        fetchedAt: it?.fetched_at ?? s.created_at,
        rights: rightsOf(it?.rights ?? src?.rights_policy, src?.kind),
      });
    }
    const state = claimState(cl);
    const independent = new Set(cl.evidence.filter((e) => !e.contradicts).map((e) => e.item_id)).size;
    return {
      id: cl.id,
      text: claimText(cl),
      state,
      evidenceIds: evIds,
      note:
        cl.decision_reason ??
        (state === "disputed"
          ? "Sources disagree · kept out of copy"
          : state === "single_source"
            ? cl.status === "rumor"
              ? "Rumour · runs only with a rumour label"
              : `${independent} ${independent === 1 ? "source" : "sources"} · confirm before using`
            : `${independent} independent ${independent === 1 ? "source" : "sources"}`),
      excludedFromDrafts: !claimUsable(cl),
    };
  });
  // Items with no claim evidence still count as evidence the editor can read.
  const cited = new Set((detail?.claims ?? []).flatMap((cl) => cl.evidence.map((e) => e.item_id)));
  for (const it of items) {
    if (cited.has(it.id)) continue;
    const src = c.sources.get(it.source_id);
    evidence.push({
      id: `item:${it.id}`,
      sourceId: it.source_id,
      sourceName: src?.name ?? "Source",
      tier: tierOf(src?.tier ?? 3),
      url: it.canonical_url ?? "",
      note: it.headline,
      publishedAt: it.source_published_at ?? it.fetched_at,
      fetchedAt: it.fetched_at,
      rights: rightsOf(it.rights ?? src?.rights_policy, src?.kind),
    });
  }
  const status = storyStatus(s);
  const confidence = detail?.claims.length
    ? detail.claims.reduce((n, cl) => n + cl.confidence, 0) / detail.claims.length
    : DEFAULT_CONFIDENCE[status];
  return {
    id: s.id,
    title: s.state === "merged" ? `${s.title} (merged)` : s.title,
    sport: (s.sport_id && c.sports.get(s.sport_id)) || "football",
    league: leagueOf(s, c, items),
    category: toCategory(s.category),
    eventId: s.event_key ?? undefined,
    status,
    confidence: Math.max(0, Math.min(1, confidence)),
    assigneeId: s.assignee_id ?? undefined,
    assigneeName: s.assignee_id ? nameOf(c, s.assignee_id) : undefined,
    createdAt: s.created_at,
    itemIds: items.map((i) => i.id),
    claims,
    evidence,
    isRumor: detail?.claims.some((cl) => cl.status === "rumor" || cl.label === "rumor") ?? false,
  };
}

// ─── Revisions ───────────────────────────────────────────────────────────
export function revisionStatus(r: BRevision): DraftStatus {
  if (r.state === "rejected") return "changes_requested";
  return r.state;
}

const RATIO_OF: Record<Platform, "4:5" | "16:9" | "1:1"> = { instagram: "4:5", x: "16:9", facebook: "1:1" };

/** Template id the UI uses for a backend template slug. */
export const TEMPLATE_FOR_SLUG: Record<string, TemplateId> = {
  full_time_v1: "full_time",
  news_v1: "breaking",
  transfer_v1: "transfer",
  preview_v1: "preview",
  comparison_v1: "comparison",
  sf_result_v1: "sf_result",
  sf_breaking_v1: "sf_breaking",
  sf_transfer_v1: "sf_transfer",
  sf_matchday_v1: "sf_matchday",
  sf_quote_v1: "sf_quote",
  sf_stat_v1: "sf_stat",
  sf_roundup_v1: "sf_roundup",
};
export const SLUG_FOR_TEMPLATE: Partial<Record<TemplateId, string>> = {
  full_time: "full_time_v1",
  breaking: "news_v1",
  transfer: "transfer_v1",
  preview: "preview_v1",
  comparison: "comparison_v1",
  sf_result: "sf_result_v1",
  sf_breaking: "sf_breaking_v1",
  sf_transfer: "sf_transfer_v1",
  sf_matchday: "sf_matchday_v1",
  sf_quote: "sf_quote_v1",
  sf_stat: "sf_stat_v1",
  sf_roundup: "sf_roundup_v1",
};

/** "2027-01-10T15:00:00Z" → "SUN 10 JAN" (UTC, as the kickoff times are). */
function dayOf(iso: string): string {
  const t = Date.parse(iso);
  if (!iso || Number.isNaN(t)) return "";
  return new Date(t)
    .toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .replace(/,/g, "")
    .toUpperCase();
}

/**
 * Graphic text for every template, filled from the story's verified facts, so switching template
 * keeps the teams, scores, kickoff and venue instead of starting blank.
 */
export function templateSeeds(
  story: BStoryDetail | undefined,
  headline: string,
): Partial<Record<TemplateId, Record<string, string>>> {
  const usable = story?.claims.filter(claimUsable) ?? [];
  const seeds: Partial<Record<TemplateId, Record<string, string>>> = {
    breaking: { label: "NEWS", headline },
  };
  const score = usable.find((c) => c.claim_type === "score")?.value_json;
  const fixture = usable.find((c) => c.claim_type === "fixture")?.value_json;
  const match = score ?? fixture;
  if (match) {
    seeds.full_time = {
      home: str(match.home),
      away: str(match.away),
      homeScore: str(score?.home_score),
      awayScore: str(score?.away_score),
      competition: str(match.competition).toUpperCase(),
    };
    const ko = str(fixture?.kickoff);
    seeds.preview = {
      home: str(match.home),
      away: str(match.away),
      kickoff: ko.slice(11, 16),
      tz: ko ? "UTC" : "",
      date: dayOf(ko),
      venue: str(fixture?.venue ?? match.venue),
      competition: str(match.competition).toUpperCase(),
    };
  }
  const transfer = usable.find((c) => c.claim_type === "transfer");
  if (transfer) {
    const v = transfer.value_json;
    seeds.transfer = {
      status: transfer.status === "rumor" ? "rumour" : "confirmed",
      player: str(v.player),
      fromClub: str(v.from),
      toClub: str(v.to),
    };
  }
  // The SportFlux designs take the same facts as their classic counterparts.
  seeds.sf_breaking = seeds.breaking;
  if (seeds.full_time) seeds.sf_result = seeds.full_time;
  if (seeds.preview) seeds.sf_matchday = seeds.preview;
  if (seeds.transfer) seeds.sf_transfer = seeds.transfer;
  // Several games' scores or fixtures (a roundup story) fill the roundup card, one line per game.
  const gameClaims = usable.filter((c) => c.claim_type === "score" || c.claim_type === "fixture");
  const fixtures = gameClaims.filter(
    (c) => c.claim_type !== "score" || c.value_json.home_score === undefined,
  );
  const days = [...new Set(fixtures.map((c) => dayOf(str(c.value_json.kickoff))).filter(Boolean))];
  const oneDay = days.length <= 1;
  const games = gameClaims.map((c) => {
    const v = c.value_json;
    if (c.claim_type === "score" && v.home_score !== undefined)
      return `${str(v.home)} ${str(v.home_score)}-${str(v.away_score)} ${str(v.away)}`;
    const ko = str(v.kickoff);
    const when = ko ? `${oneDay ? "" : `${dayOf(ko).slice(0, 3)} `}${ko.slice(11, 16)}` : "";
    return `${str(v.home)} v ${str(v.away)} ${when}`.trim();
  });
  if (games.length >= 2) {
    const comps = [...new Set(gameClaims.map((c) => str(c.value_json.competition)).filter(Boolean))];
    const allFixtures = fixtures.length === gameClaims.length;
    seeds.sf_roundup = {
      title: !allFixtures ? "Full-time results" : oneDay ? "Matchday previews" : "Upcoming fixtures",
      date: allFixtures ? (oneDay && days[0] ? `${days[0]} · UTC` : "KICK-OFFS UTC") : "",
      competition: comps.length === 1 ? comps[0]!.toUpperCase() : "",
      ...Object.fromEntries(games.slice(0, 8).map((g, i) => [`g${i + 1}`, g])),
    };
  }
  return seeds;
}

/** A sensible first graphic from the story's verified facts, so Render works without retyping them. */
export function defaultCreative(
  story: BStoryDetail | undefined,
  headline: string,
): NonNullable<Revision["creative"]> {
  const seeds = templateSeeds(story, headline);
  const usable = story?.claims.filter(claimUsable) ?? [];
  // New drafts start on the SportFlux designs; the classic ones stay available in Studio.
  const templateId: TemplateId = seeds.sf_roundup
    ? "sf_roundup"
    : usable.some((c) => c.claim_type === "score")
      ? "sf_result"
      : seeds.preview
        ? "sf_matchday"
        : seeds.transfer
          ? "sf_transfer"
          : "sf_breaking";
  const fields = { ...seeds[templateId]! };
  // The SportFlux result and news cards show a date: the story's date (UTC).
  if (templateId === "sf_result" || templateId === "sf_breaking") {
    const at = story?.created_at ?? new Date().toISOString();
    fields.date ??= dayOf(at);
  }
  if (templateId === "sf_breaking") fields.label ??= "BREAKING";
  return { templateId, fields };
}

export function mapRevision(
  r: BRevision,
  d: BDraft,
  c: Ctx,
  opts: { story?: BStoryDetail; renderUrls?: Map<string, string>; isCurrent?: boolean } = {},
): Revision {
  const extras = getDraftExtras(d.id);
  const issues = r.validation?.issues ?? [];
  const media = r.variants.find((v) => v.media_asset_ids.length)?.media_asset_ids[0];
  const firstVariant = r.variants[0];
  const base = opts.isCurrent && extras.creative ? extras.creative : defaultCreative(opts.story, r.headline);
  const ratio =
    (opts.isCurrent && extras.creative?.render?.ratio) ||
    RATIO_OF[r.variants.find((v) => v.media_asset_ids.length)?.platform ?? "instagram"];
  // The last render made in this browser has the exact ratio and size; reuse it while it's still attached.
  const known =
    opts.isCurrent &&
    extras.creative?.render?.status === "ready" &&
    r.variants.some((v) => v.media_asset_ids.includes(extras.creative!.render!.id))
      ? extras.creative.render
      : undefined;
  const creative: Revision["creative"] = known
    ? { ...base, render: { ...known, url: opts.renderUrls?.get(known.id) ?? known.url } }
    : media
      ? {
          ...base,
          render: {
            id: media,
            templateId: base.templateId,
            templateVersion: "1",
            ratio,
            width: ratio === "16:9" ? 1600 : 1080,
            height: ratio === "4:5" ? 1350 : ratio === "16:9" ? 900 : 1080,
            status: "ready",
            url: opts.renderUrls?.get(media),
            renderedAt: opts.isCurrent ? extras.creative?.render?.renderedAt : undefined,
          },
        }
      : { ...base, render: undefined };
  const platforms: PlatformVersion[] = r.variants.map((v) => {
    const account =
      c.accounts.find((a) => a.platform === v.platform && a.status === "active") ??
      c.accounts.find((a) => a.platform === v.platform);
    const pv: PlatformVersion = {
      platform: v.platform,
      accountId: account?.id ?? "",
      captionOptions: [v.caption],
      caption: v.caption,
      altText: v.alt_text ?? undefined,
      charCount: 0,
      charLimit: PLATFORM_LIMIT[v.platform],
      valid: true,
      problems: [],
      mediaUrl: v.media_asset_ids[0] ? opts.renderUrls?.get(v.media_asset_ids[0]) : undefined,
      mediaCount: v.media_asset_ids.length,
    };
    const local = validatePlatform(pv, { creative });
    const server = issues
      .filter((i) => i.platform === v.platform && i.severity === "block")
      .map((i) => i.message);
    const problems = [
      ...new Set([
        ...local.problems.filter((p) => !(p.startsWith("Instagram needs a rendered") && media)),
        ...server,
      ]),
    ];
    return { ...local, problems, valid: problems.length === 0 };
  });
  const usedClaimIds = new Set(r.claim_refs.map((x) => x.claim_id));
  return {
    id: r.id,
    number: r.number,
    status: revisionStatus(r),
    locked: r.state !== "draft",
    headline: r.headline,
    summary: r.body ?? "",
    body: r.body ?? undefined,
    category: toCategory(d.category),
    language: d.language === "en" ? "en-GB" : d.language,
    tone: (opts.isCurrent && extras.tone) || "neutral",
    hashtags: (opts.isCurrent && extras.hashtags) || [],
    attribution: firstVariant?.attribution ?? "",
    platforms,
    creative,
    createdBy: r.author_id ?? "ai",
    createdAt: r.created_at,
    version: d.version,
    updatedAt: r.created_at,
    updatedBy: r.author_id ?? undefined,
    excludedClaimIds: (opts.story?.claims ?? []).filter((cl) => !usedClaimIds.has(cl.id)).map((cl) => cl.id),
  };
}

// ─── Readiness (from the backend's policy report) ────────────────────────
const GROUP: Record<string, ReadinessCheck["key"]> = {
  STORY_STATE: "verification",
  STORY_DISPUTED: "verification",
  CLAIM_DISPUTED: "verification",
  CLAIM_UNSUPPORTED: "verification",
  CLAIM_MISSING: "verification",
  NO_CLAIMS: "verification",
  NUMBER_UNSUPPORTED: "verification",
  QUOTE_UNSUPPORTED: "verification",
  STALE_CLAIM: "verification",
  RUMOR_LABEL_MISSING: "verification",
  RUMOR_UNDECIDED: "verification",
  ASSET_EXPIRED: "rights",
  ASSET_FORMAT: "rights",
  ASSET_MISSING: "rights",
  ASSET_NOT_READY: "rights",
  ASSET_RIGHTS: "rights",
  ALT_TEXT_MISSING: "format",
  CAPTION_EMPTY: "format",
  LENGTH_EXCEEDED: "format",
  MEDIA_COUNT: "format",
  MEDIA_REQUIRED: "format",
  NO_VARIANTS: "format",
  PLATFORM_UNSUPPORTED: "format",
  PROHIBITED_CONTENT: "format",
  SOURCE_SIMILARITY: "duplicate",
  EVIDENCE_MISSING: "sources",
  EVIDENCE_MISMATCH: "sources",
};

const LABELS: Record<ReadinessCheck["key"], string> = {
  verification: "Verification",
  rights: "Rights",
  format: "Format",
  duplicate: "Originality",
  sources: "Sources referenced",
  approval: "Approval",
  schedule: "Schedule",
};

const OK_DETAIL: Record<string, string> = {
  verification: "All facts used are verified",
  rights: "Media rights cleared (or text-only)",
  duplicate: "Copy isn't too close to any source",
  sources: "Every fact links to evidence",
};

export function readinessOf(r: BRevision, story?: BStory, platforms?: PlatformVersion[]): ReadinessCheck[] {
  const issues: BIssue[] = r.validation?.issues ?? [];
  const keys: ReadinessCheck["key"][] = ["verification", "rights", "format", "duplicate", "sources"];
  return keys.map((key) => {
    const mine = issues.filter((i) => (GROUP[i.code] ?? "format") === key);
    const blocking = mine.filter((i) => i.severity === "block");
    // A platform's problems include every server issue; Format counts only its own, so an
    // originality or verification problem isn't reported twice.
    const elsewhere = new Set(
      issues.filter((i) => (GROUP[i.code] ?? "format") !== "format").map((i) => i.message),
    );
    const fmt =
      key === "format"
        ? (platforms ?? [])
            .map((p) => ({ ...p, problems: p.problems.filter((m) => !elsewhere.has(m)) }))
            .filter((p) => p.problems.length > 0)
        : [];
    const storyBad = key === "verification" && story && story.state !== "verified";
    const passed = blocking.length === 0 && fmt.length === 0 && !storyBad;
    const detail = storyBad
      ? `Story is ${story!.state} · verify it before submitting`
      : blocking.length
        ? blocking
            .map(
              (i) =>
                `${i.platform ? `${PLATFORM_LABEL[i.platform as Platform] ?? i.platform}: ` : ""}${i.message}`,
            )
            .join(" · ")
        : fmt.length
          ? fmt.map((p) => `${PLATFORM_LABEL[p.platform]}: ${p.problems.join(", ")}`).join(" · ")
          : mine.length
            ? mine.map((i) => i.message).join(" · ")
            : key === "format"
              ? `${(platforms ?? r.variants).length} platform ${(platforms ?? r.variants).length === 1 ? "version" : "versions"} valid`
              : OK_DETAIL[key]!;
    return { key, label: LABELS[key], passed, blocking: true, detail };
  });
}

// ─── Accounts & deliveries ───────────────────────────────────────────────
export function tokenHealth(a: BAccount): SocialAccount["tokenHealth"] {
  if (a.status === "auth_error") return "rejected";
  // Short-lived tokens the server renews itself (X: 2 hours) are fine until the provider refuses them.
  if (!a.expires_at || a.auto_refresh) return "valid";
  const left = Date.parse(a.expires_at) - Date.now();
  if (left <= 0) return "expired";
  if (left < 3 * 86_400_000) return "expiring";
  return "valid";
}

const UNSENT = new Set<BJob["state"]>(["scheduled", "queued", "retry_wait"]);

export function mapAccount(a: BAccount, jobs: BJob[] = []) {
  const mine = jobs.filter((j) => j.account_id === a.id);
  const account: SocialAccount = {
    id: a.id,
    platform: a.platform,
    displayName: PLATFORM_LABEL[a.platform],
    handle: a.display_name || a.external_account_id,
    environment: a.env === "prod" ? "production" : "sandbox",
    capabilities: a.granted_scopes ?? [],
    tokenHealth: tokenHealth(a),
    tokenExpiresAt: a.expires_at ?? undefined,
    lastTestError: a.last_error ?? undefined,
    lastTestResult: a.last_error ? "failed" : undefined,
    paused: a.status === "paused",
    scheduledCount: mine.filter((j) => UNSENT.has(j.state)).length,
    profileName: a.profile?.name || undefined,
    avatarUrl: a.profile?.avatar_url || undefined,
    verifiedType:
      a.profile?.verified_type && a.profile.verified_type !== "none" ? a.profile.verified_type : undefined,
  };
  return {
    ...account,
    failedCount: mine.filter((j) => j.state === "failed").length,
    waitingCount: mine.filter((j) => j.state === "failed" || j.state === "retry_wait").length,
  };
}

export function mapJob(j: BJob, c: Ctx, titles: Map<string, string>) {
  const acc = c.accounts.find((a) => a.id === j.account_id);
  const job: DeliveryJob = {
    id: j.id,
    postId: j.revision_id,
    postTitle: titles.get(j.revision_id) ?? "Post",
    accountId: j.account_id,
    platform: j.platform,
    plannedAt: j.scheduled_at,
    attempts: j.attempt_count,
    status: j.state,
    externalPostId: j.remote_post_id ?? undefined,
    externalUrl: j.remote_url ?? undefined,
    lastError: j.safe_error ?? (j.error_code ? j.error_code.replace(/_/g, " ").toLowerCase() : undefined),
    retryEligible: (j.state === "failed" || j.state === "retry_wait") && acc?.status === "active",
  };
  return {
    ...job,
    accountHandle: acc ? acc.display_name || acc.external_account_id : "Disconnected account",
    accountName: PLATFORM_LABEL[j.platform],
    accountTokenHealth: acc ? tokenHealth(acc) : undefined,
    accountPaused: acc?.status === "paused",
  };
}

/** One status for a post with several targets; never "published" if any target failed. */
export function postStatusOf(jobs: Array<{ status: DeliveryJob["status"] }>) {
  const live = jobs.filter((j) => j.status !== "cancelled");
  if (!jobs.length) return "scheduled" as const;
  if (!live.length) return "cancelled" as const;
  const s = new Set(live.map((j) => j.status));
  if (s.has("published") && (s.has("failed") || s.has("unknown"))) return "partial" as const;
  if (s.has("failed")) return "failed" as const;
  if (s.has("unknown")) return "unknown" as const;
  if (s.has("publishing") || s.has("retry_wait")) return "publishing" as const;
  if (live.every((j) => j.status === "published")) return "published" as const;
  if (s.has("queued")) return "queued" as const;
  return "scheduled" as const;
}
