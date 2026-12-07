import type { DraftStatus, Story } from "@/types/domain";

export interface StoryDetail extends Story {
  assigneeName?: string;
  drafts: Array<{ id: string; revision: number; status: DraftStatus }>;
  sourceCount: number;
  itemCount: number;
}

export interface StoryListItem extends Story {
  assigneeName?: string;
  draftId?: string;
}

export const confidenceLabel = (c: number) => (c >= 0.8 ? "High" : c >= 0.5 ? "Medium" : "Low");
