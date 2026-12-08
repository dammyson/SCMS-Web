import type { NewsItem, Story } from "@/types/domain";

export interface ItemRow extends NewsItem {
  sourceName: string;
  tier: number;
  sourceHealth: string;
  clusterLabel: string;
  evidenceLabel: string;
  assigneeName?: string;
}

export interface ItemsResponse {
  items: ItemRow[];
  total: number;
  totalItems: number;
  page: number;
  pageSize: number;
  newCount: number;
  /** Authorized sources feeding the inbox. */
  sourceCount?: number;
  failingSources: Array<{ id: string; name: string; lastSuccessAt?: string; lastError?: string }>;
  facets: { leagues: string[]; languages: string[]; assignees: Array<{ id: string; name: string }> };
}

export type { Story };
