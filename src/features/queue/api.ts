import type { DeliveryJob, Platform, PublishingState, SocialAccount } from "@/types/domain";

export type JobView = DeliveryJob & {
  accountHandle: string;
  accountName: string;
  accountTokenHealth?: SocialAccount["tokenHealth"];
  accountPaused: boolean;
};

export interface PartialPost {
  postId: string;
  title: string;
  total: number;
  published: Platform[];
  failed: Array<{
    jobId: string;
    platform: Platform;
    accountId: string;
    error?: string;
    retryEligible: boolean;
    tokenHealth?: SocialAccount["tokenHealth"];
  }>;
}

export interface QueueResponse {
  items: JobView[];
  tiles: { scheduled: number; publishing: number; publishedToday: number; failed: number; unknown: number };
  partials: PartialPost[];
  unknown: JobView[];
  publishing: PublishingState;
}

export const queueKey = ["queue"] as const;
export const tokenBad = (h?: SocialAccount["tokenHealth"]) => h === "rejected" || h === "expired";
