import type {
  ApprovalRequest,
  Claim,
  Evidence,
  Platform,
  ReadinessCheck,
  Revision,
  ScheduledPost,
  SocialAccount,
  StoryStatus,
} from "@/types/domain";

export type ApprovalFilter = "mine" | "all" | "changes" | "high";

export interface InboxRow extends ApprovalRequest {
  submittedByName: string;
  assigneeName?: string;
  storyStatus?: StoryStatus;
  storyHasDispute: boolean;
  dispute?: string;
}

export interface InboxResponse {
  items: InboxRow[];
  counts: Record<ApprovalFilter, number>;
}

export interface ApprovalTile {
  key: string;
  label: string;
  value: string;
  detail: string;
  tone: "ok" | "warn" | "danger";
}

export interface ApprovalDetail extends ApprovalRequest {
  submittedByName: string;
  assigneeName?: string;
  decidedByName?: string;
  revision?: Revision;
  story?: {
    id: string;
    title: string;
    status: StoryStatus;
    confidence: number;
    league: string;
    claims: Claim[];
    evidence: Evidence[];
  };
  tiles: ApprovalTile[];
  checks: ReadinessCheck[];
  scheduled?: ScheduledPost;
}

export type AccountView = SocialAccount & { failedCount: number; waitingCount: number };

export const approvalKey = (id: string) => ["approval", id] as const;
export const inboxKey = (f: ApprovalFilter) => ["approvals", f] as const;

export const REJECT_REASONS = [
  "Unverified claim",
  "Rights not cleared",
  "Off-brand tone",
  "Duplicate of existing post",
  "Factual error",
  "Other",
];

export const targetsShort = (ts: Platform[]) =>
  ts.map((t) => ({ x: "X", instagram: "IG", facebook: "FB" })[t]).join(" · ");
