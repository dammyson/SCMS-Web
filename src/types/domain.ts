// Domain model for the Sports Media newsroom front end.
// Field names are a proposal — reconcile with the backend's API brief before wiring real
// endpoints (see docs/03-data-model.md § API mapping). IDs are opaque strings.

export type ISODateTime = string; // always UTC on the wire; render in user's zone
export type ID = string;

// ─── Roles ────────────────────────────────────────────────────────────────
export type Role = "owner" | "editor" | "approver" | "analyst";

export interface User {
  id: ID;
  fullName: string;
  displayName: string;
  email: string;
  role: Role;
  desk?: string; // e.g. "Football"
  timeZone: string; // IANA, e.g. "America/Chicago"
  avatarUrl?: string;
  twoFactorEnabled: boolean;
  status: "active" | "invited" | "deactivated";
}

export interface Invitation {
  token: string;
  email: string;
  role: Role;
  desk?: string;
  invitedBy: Pick<User, "id" | "displayName">;
  expiresAt: ISODateTime;
  state: "pending" | "accepted" | "expired" | "revoked";
}

// ─── Status enums (labels & tones live in STATUS_META below) ─────────────
export type StoryStatus = "new" | "researching" | "verified" | "disputed" | "rejected";
export type DraftStatus = "draft" | "in_review" | "changes_requested" | "approved" | "superseded";
export type DeliveryStatus =
  "scheduled" | "queued" | "publishing" | "published" | "retry_wait" | "failed" | "unknown" | "cancelled";
export type ItemStatus = "new" | "in_story" | "conflicting" | "developing" | "dismissed";
export type ClaimState = "verified" | "disputed" | "single_source";

export type Tone = "ok" | "warn" | "danger" | "info" | "active" | "neutral";
export type DotShape = "circle" | "rsquare" | "square";
export interface StatusMeta {
  label: string;
  tone: Tone;
  dot: DotShape;
}

export const STATUS_META = {
  story: {
    new: { label: "New", tone: "info", dot: "circle" },
    researching: { label: "Researching", tone: "warn", dot: "rsquare" },
    verified: { label: "Verified", tone: "ok", dot: "circle" },
    disputed: { label: "Disputed", tone: "danger", dot: "square" },
    rejected: { label: "Rejected", tone: "neutral", dot: "circle" },
  },
  draft: {
    draft: { label: "Draft", tone: "neutral", dot: "circle" },
    in_review: { label: "In review", tone: "info", dot: "circle" },
    changes_requested: { label: "Changes requested", tone: "warn", dot: "rsquare" },
    approved: { label: "Approved", tone: "ok", dot: "circle" },
    superseded: { label: "Superseded", tone: "neutral", dot: "circle" },
  },
  delivery: {
    scheduled: { label: "Scheduled", tone: "info", dot: "circle" },
    queued: { label: "Queued", tone: "info", dot: "circle" },
    publishing: { label: "Publishing", tone: "active", dot: "circle" },
    published: { label: "Published", tone: "ok", dot: "circle" },
    retry_wait: { label: "Retry wait", tone: "warn", dot: "rsquare" },
    failed: { label: "Failed", tone: "danger", dot: "square" },
    unknown: { label: "Unknown", tone: "warn", dot: "rsquare" },
    cancelled: { label: "Cancelled", tone: "neutral", dot: "circle" },
  },
  item: {
    new: { label: "New", tone: "info", dot: "circle" },
    in_story: { label: "In story", tone: "ok", dot: "circle" },
    conflicting: { label: "Conflicting", tone: "danger", dot: "square" },
    developing: { label: "Developing", tone: "warn", dot: "rsquare" },
    dismissed: { label: "Dismissed", tone: "neutral", dot: "circle" },
  },
} as const satisfies Record<string, Record<string, StatusMeta>>;

// ─── Sources & ingest ────────────────────────────────────────────────────
export type SourceType = "rss" | "api" | "manual";
export type SourceTier = 1 | 2 | 3;
export type RightsLevel =
  "facts_and_data" | "link_and_headline" | "metadata_only" | "link_only" | "reference_only";

export interface Source {
  id: ID;
  name: string;
  type: SourceType;
  url?: string;
  sport: string; // "football"
  language: string; // BCP-47
  tier: SourceTier;
  rights: RightsLevel;
  allowedFields: Array<"headline" | "link" | "timestamps" | "summary" | "full_text" | "images">;
  pollIntervalSec?: number;
  credentialRef?: string; // e.g. "vault:sources/harbor-rss" — never the secret
  retentionNotes?: string;
  enabled: boolean;
  lastSuccessAt?: ISODateTime;
  lastErrorAt?: ISODateTime;
  lastError?: string; // "HTTP 503 from feed host"
  nextRunAt?: ISODateTime;
  health: "ok" | "failing" | "paused" | "disabled";
}

export interface NewsItem {
  id: ID;
  sourceId: ID;
  headline: string;
  url: string;
  publishedAt: ISODateTime;
  receivedAt: ISODateTime;
  league?: string;
  language: string;
  clusterId?: ID;
  clusterSize?: number; // "+5 similar"
  conflicting?: boolean;
  evidenceCount: number;
  status: ItemStatus;
  restricted?: { reason: string; reuseBlocked: true }; // metadata only
  storyId?: ID;
  assigneeId?: ID;
}

// ─── Stories, claims, evidence ───────────────────────────────────────────
export type Category = "news" | "result" | "preview" | "transfer" | "stats" | "opinion";

export interface Evidence {
  id: ID;
  sourceId: ID;
  sourceName: string;
  tier: SourceTier;
  url: string;
  note: string;
  publishedAt: ISODateTime;
  fetchedAt: ISODateTime;
  rights: RightsLevel;
}

export interface Claim {
  id: ID;
  text: string;
  state: ClaimState;
  evidenceIds: ID[];
  note?: string; // "2 sources disagree · keep minute out of copy"
  excludedFromDrafts: boolean;
}

export interface Story {
  id: ID; // "ST-2041"
  title: string;
  sport: string;
  league: string;
  category: Category;
  eventId?: string; // "CL-2026-15-04"
  status: StoryStatus;
  confidence: number; // 0–1
  assigneeId?: ID;
  createdAt: ISODateTime;
  itemIds: ID[];
  claims: Claim[];
  evidence: Evidence[];
  isRumor?: boolean;
}

// ─── Drafts, revisions, creatives ────────────────────────────────────────
export type Platform = "x" | "instagram" | "facebook";
export type Ratio = "4:5" | "1:1" | "16:9" | "9:16";

export interface PlatformVersion {
  platform: Platform;
  accountId: ID;
  captionOptions: string[]; // 3 generated options
  caption: string; // chosen + edited
  altText?: string;
  linkUrl?: string;
  charCount: number; // X uses weighted count
  charLimit: number; // 280 / 2200 / 63206
  valid: boolean;
  problems: string[];
  /** The rendered image attached to this platform's version (what will actually be uploaded). */
  mediaUrl?: string;
  mediaCount?: number;
}

export interface Render {
  id: ID;
  templateId: TemplateId;
  templateVersion: string;
  ratio: Ratio;
  width: number;
  height: number;
  status: "pending" | "rendering" | "ready" | "failed";
  url?: string;
  sizeBytes?: number;
  error?: string;
  renderedAt?: ISODateTime;
}

export interface Revision {
  id: ID;
  number: number;
  status: DraftStatus;
  locked: boolean; // true once submitted / approved (immutable)
  headline: string;
  summary: string;
  body?: string;
  category: Category;
  language: string;
  tone: "neutral" | "energetic";
  hashtags: string[];
  attribution: string;
  platforms: PlatformVersion[];
  creative?: { templateId: TemplateId; fields: Record<string, string>; imageAssetId?: ID; render?: Render };
  createdBy: ID;
  createdAt: ISODateTime;
  // ── build additions (optional so the starter fixtures still type-check) ──
  version?: number; // autosave etag; bumps on every server write
  updatedAt?: ISODateTime;
  updatedBy?: ID;
  basedOn?: number; // revision number this one was branched from
  excludedClaimIds?: ID[]; // disputed / single-source claims kept out of copy
}

export interface Draft {
  id: ID;
  storyId: ID;
  currentRevisionId: ID;
  revisions: Revision[];
  serverSavedAt?: ISODateTime;
}

export interface ReadinessCheck {
  key: "verification" | "rights" | "format" | "duplicate" | "sources" | "approval" | "schedule";
  label: string;
  passed: boolean;
  blocking: boolean;
  detail: string;
}

// ─── Approvals ───────────────────────────────────────────────────────────
export interface ApprovalRequest {
  id: ID;
  revisionNumber?: number; // build addition: display "Revision N"
  draftId: ID;
  revisionId: ID;
  title: string;
  category: Category;
  priority: "high" | "normal" | "low";
  submittedBy: ID;
  submittedAt: ISODateTime;
  assigneeId?: ID;
  targets: Platform[];
  checks: ReadinessCheck[];
  status: "pending" | "approved" | "rejected" | "changes_requested";
  decision?: { by: ID; at: ISODateTime; reason?: string; note?: string };
}

// ─── Publishing ──────────────────────────────────────────────────────────
export interface DeliveryJob {
  id: ID;
  postId: ID; // one approved revision
  postTitle: string;
  accountId: ID;
  platform: Platform;
  plannedAt: ISODateTime;
  attempts: number;
  status: DeliveryStatus;
  externalPostId?: string;
  externalUrl?: string;
  lastError?: string;
  retryEligible: boolean;
  correction?: {
    flaggedBy: ID;
    at: ISODateTime;
    issue: string;
    action?: "delete_repost" | "reply" | "edit";
    outcome?: string;
  };
  reconciled?: { by: ID; at: ISODateTime; posted: boolean }; // build addition
}

export interface SocialAccount {
  id: ID;
  platform: Platform;
  displayName: string; // "Instagram professional"
  handle: string; // "@sportsmedia"
  environment: "production" | "sandbox";
  capabilities: string[];
  tokenHealth: "valid" | "expiring" | "rejected" | "expired";
  tokenExpiresAt?: ISODateTime;
  lastTestAt?: ISODateTime;
  lastTestResult?: "passed" | "failed";
  lastTestError?: string;
  paused: boolean;
  scheduledCount: number;
  /** Public profile name and picture, as followers see them. */
  profileName?: string;
  avatarUrl?: string;
  verifiedType?: string;
}

export interface PublishingState {
  globalPaused: boolean;
  pausedBy?: ID;
  pausedAt?: ISODateTime;
  reason?: string;
  heldJobs: number;
  inFlightJobs: number;
}

// ─── Templates & media ───────────────────────────────────────────────────
export type TemplateId =
  | "full_time"
  | "breaking"
  | "transfer"
  | "preview"
  | "comparison"
  | "standings"
  | "sf_result"
  | "sf_breaking"
  | "sf_transfer"
  | "sf_matchday"
  | "sf_quote"
  | "sf_stat"
  | "sf_roundup";

export interface MediaAsset {
  id: ID;
  thumbnailUrl: string;
  type: "image" | "logo" | "video";
  width: number;
  height: number;
  ownerId: ID;
  sourceUrl?: string;
  permittedUses: string[];
  permittedPlatforms: Platform[];
  expiresAt?: ISODateTime;
  clearance: "cleared" | "pending" | "expired" | "blocked";
  creditRequired?: string;
}

// ─── Notifications, activity, calendar ───────────────────────────────────
export type NotificationKind = "approvals" | "mentions" | "failures" | "system";
export interface AppNotification {
  id: ID;
  kind: NotificationKind;
  title: string;
  body: string;
  createdAt: ISODateTime;
  read: boolean;
  action?: { label: string; href: string };
}

export interface NotificationPrefs {
  events: Record<
    | "assigned"
    | "approval_requested"
    | "changes_or_rejected"
    | "story_state"
    | "delivery_failed"
    | "source_unreachable"
    | "token_expiring",
    { inApp: boolean; email: boolean; push: boolean; inAppLocked?: boolean }
  >;
  quietHours: { enabled: boolean; start: string; end: string };
  emailDigest: "instant" | "daily" | "off";
}

export interface ActivityEntry {
  id: ID;
  actorId: ID | "system";
  actorLabel: string;
  action: string;
  subject: { type: string; id: ID; label: string };
  at: ISODateTime;
  beforeAfter?: string;
  correlationId: string;
}

export interface ScheduledPost {
  id: ID;
  title: string;
  at: ISODateTime;
  targets: Platform[];
  status: DeliveryStatus | "partial";
  revisionId: ID;
}
