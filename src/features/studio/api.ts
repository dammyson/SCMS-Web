import type {
  ApprovalRequest,
  Claim,
  Draft,
  Platform,
  ReadinessCheck,
  Render,
  Revision,
  SocialAccount,
  Story,
  TemplateId,
} from "@/types/domain";

export interface DraftPayload {
  draft: Draft;
  revision: Revision;
  story?: Story;
  excluded: Claim[];
  readiness: ReadinessCheck[];
  approval?: ApprovalRequest & { assigneeName?: string; decidedByName?: string };
  approver?: { id: string; name: string };
  accounts: SocialAccount[];
  /** Graphic text per template, filled from the story's verified facts. */
  templateSeeds?: Partial<Record<TemplateId, Record<string, string>>>;
}

export interface BranchPayload extends DraftPayload {
  cancelledJobs: number;
  invalidatedApproval: boolean;
}

export interface SavePayload {
  version: number;
  savedAt: string;
  revision: Revision;
  readiness: ReadinessCheck[];
}

export interface RenderPayload {
  render: Render;
  version: number;
  readiness: ReadinessCheck[];
  /** Rendered image per platform (each in its own ratio), as attached to the revision. */
  platformMedia?: Partial<Record<Platform, string>>;
}

export interface DraftListItem {
  id: string;
  storyId: string;
  headline: string;
  revision: number;
  status: Revision["status"];
  createdBy: string;
  updatedAt?: string;
}

export const draftKey = (id: string) => ["draft", id] as const;

/** The fields an editor can change; everything the autosave PATCH sends. */
export const EDITABLE = [
  "headline",
  "summary",
  "category",
  "language",
  "tone",
  "hashtags",
  "attribution",
  "platforms",
  "creative",
] as const;
export type Editable = Pick<Revision, (typeof EDITABLE)[number]>;
export const editablePart = (r: Revision): Editable => {
  const out = {} as Record<string, unknown>;
  for (const k of EDITABLE) out[k] = r[k];
  return out as Editable;
};

export const LANGUAGES = [{ value: "en-GB", label: "English (UK)" }];
export const TONES: Array<{ value: Revision["tone"]; label: string }> = [
  { value: "neutral", label: "Neutral · factual" },
  { value: "energetic", label: "Energetic" },
];
