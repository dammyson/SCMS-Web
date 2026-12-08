// Wire shapes of the newsroom backend (see the backend's app/schemas). Only the fields the adapter reads.

export interface BMe {
  id: string;
  email: string;
  name: string;
  status: string;
  roles: string[];
  permissions: string[];
  env: string;
  publish_mode: string;
  created_at: string;
}

export interface BUser {
  id: string;
  email: string;
  name: string;
  status: string;
  roles: string[];
}

export interface BSource {
  id: string;
  name: string;
  kind: "rss" | "licensed_api" | "manual";
  endpoint: string | null;
  sport_id: string | null;
  tier: number;
  poll_seconds: number;
  enabled: boolean;
  rights_policy: {
    store_excerpt?: boolean;
    max_excerpt_chars?: number;
    allow_model_input?: boolean;
    commercial_use?: boolean;
    retention_days?: number | null;
    attribution?: string | null;
    license?: string;
  };
  allowed_hosts: string[];
  has_secret: boolean;
  last_synced_at: string | null;
  last_error: string | null;
  version: number;
  created_at: string;
}

export interface BItem {
  id: string;
  source_id: string;
  canonical_url: string | null;
  headline: string;
  excerpt: string | null;
  item_type: string;
  status: "new" | "clustered" | "ignored" | "purged";
  sport_id: string | null;
  event_key: string | null;
  entities: { teams?: string[]; players?: string[] };
  metadata: Record<string, unknown>;
  rights: BSource["rights_policy"];
  source_published_at: string | null;
  fetched_at: string;
  created_at: string;
}

export interface BEvidence {
  id: string;
  item_id: string;
  excerpt_locator: Record<string, unknown>;
  value_json: Record<string, unknown>;
  contradicts: boolean;
  source_tier: number;
}

export interface BClaim {
  id: string;
  fact_key: string;
  claim_type: string;
  value_json: Record<string, unknown>;
  status: "pending" | "verified" | "disputed" | "rumor" | "rejected";
  confidence: number;
  contradiction: boolean;
  label: string | null;
  decided_by: string | null;
  decision_reason: string | null;
  version: number;
  evidence: BEvidence[];
}

export interface BStory {
  id: string;
  title: string;
  category: string;
  sport_id: string | null;
  league_id: string | null;
  event_key: string | null;
  state: "new" | "researching" | "verified" | "disputed" | "rejected" | "merged";
  priority: number;
  assignee_id: string | null;
  is_developing: boolean;
  merged_into_id: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface BStoryDetail extends BStory {
  items: BItem[];
  claims: BClaim[];
  drafts: string[];
}

export interface BVariant {
  id: string;
  platform: "x" | "instagram" | "facebook";
  caption: string;
  media_asset_ids: string[];
  alt_text: string | null;
  attribution: string | null;
  template_version_id: string | null;
}

export interface BIssue {
  code: string;
  message: string;
  severity: "block" | "warn";
  platform?: string;
}

export interface BRevision {
  id: string;
  draft_id: string;
  number: number;
  state: "draft" | "in_review" | "approved" | "changes_requested" | "rejected" | "superseded";
  headline: string;
  body: string | null;
  labels: string[];
  claim_refs: Array<{ claim_id: string; evidence_ids: string[] }>;
  generated: boolean;
  model: string | null;
  validation: { ok?: boolean; issues?: BIssue[]; checked_at?: string };
  content_hash: string | null;
  author_id: string | null;
  submitted_at: string | null;
  created_at: string;
  variants: BVariant[];
}

export interface BDraft {
  id: string;
  story_id: string;
  category: string;
  language: string;
  platforms: Array<"x" | "instagram" | "facebook">;
  template_id: string | null;
  author_id: string | null;
  version: number;
  created_at: string;
  revisions: BRevision[];
}

export interface BDraftSummary {
  id: string;
  story_id: string;
  category: string;
  author_id: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  latest_revision: BRevision | null;
}

export interface BApproval {
  id: string;
  revision_id: string;
  approver_id: string;
  decision: "approve" | "reject" | "request_changes";
  reason: string | null;
  reviewed_at: string;
}

export interface BReviewItem {
  revision: BRevision;
  story_id: string;
  story_title: string;
  approvals: BApproval[];
}

export interface BJob {
  id: string;
  revision_id: string;
  variant_id: string;
  account_id: string;
  platform: "x" | "instagram" | "facebook";
  kind: string;
  scheduled_at: string;
  state:
    "scheduled" | "queued" | "publishing" | "published" | "retry_wait" | "failed" | "unknown" | "cancelled";
  attempt_count: number;
  next_attempt_at: string | null;
  remote_post_id: string | null;
  remote_url: string | null;
  error_code: string | null;
  safe_error: string | null;
  published_at: string | null;
  version: number;
  created_at: string;
}

export interface BAccount {
  id: string;
  platform: "x" | "instagram" | "facebook";
  external_account_id: string;
  display_name: string;
  env: string;
  status: "active" | "paused" | "auth_error" | "disconnected";
  granted_scopes: string[];
  expires_at: string | null;
  last_error: string | null;
  last_health_check_at?: string | null;
  /** The server holds a refresh token and renews the access token itself. */
  auto_refresh?: boolean;
  /** Public profile as the platform shows it (filled on connect and on Test). */
  profile?: {
    name?: string;
    username?: string;
    avatar_url?: string | null;
    verified?: boolean;
    verified_type?: string | null;
  };
  version: number;
  created_at: string;
}

export interface BAccountVerify {
  ok: boolean;
  checked: boolean;
  refreshed: boolean;
  identity: string | null;
  error_code: string | null;
  message: string | null;
  account: BAccount;
}

export interface BTemplate {
  id: string;
  slug: string;
  name: string;
  category: string;
  latest_version: number;
  versions: Array<{
    id: string;
    version: number;
    field_schema: { fields?: Record<string, { max_length?: number }> };
  }>;
}

export interface BAsset {
  id: string;
  kind: string;
  mime: string;
  size_bytes: number | null;
  width: number | null;
  height: number | null;
  status: string;
  clearance: "pending" | "cleared" | "rejected" | "expired";
  rights_scope: { platforms?: string[]; uses?: string[]; license?: string };
  expires_at: string | null;
  alt_text: string | null;
  credit: string | null;
  provenance: {
    filename?: string;
    fields?: Record<string, unknown>;
    template_version_id?: string;
    uploaded_by?: string;
  };
  created_at: string;
}

export interface BDashboard {
  items_ingested: number;
  stories_by_state: Record<string, number>;
  pending_approvals: number;
  deliveries_by_state: Record<string, number>;
  unknown_deliveries: number;
  publishing: { mode: string; paused?: boolean; reason?: string; by?: string; at?: string };
}

export interface BAudit {
  id: string;
  actor_id: string | null;
  actor_type: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: Record<string, unknown>;
  correlation_id: string | null;
  created_at: string;
}

export interface BHealth {
  sources: Array<{
    id: string;
    name: string;
    last_synced_at: string | null;
    stale: boolean;
    last_error: string | null;
  }>;
  accounts: Array<{
    id: string;
    platform: string;
    display_name: string;
    status: string;
    token_expiring: boolean;
    healthy: boolean;
    last_error: string | null;
  }>;
  alerts: Array<{ code: string; count?: number; source_id?: string; account_id?: string }>;
}
