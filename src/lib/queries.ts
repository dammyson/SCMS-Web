// Shared query hooks used across the shell and several screens.
import { useQuery } from "@tanstack/react-query";
import type { PublishingState } from "@/types/domain";
import { get } from "./api";

export interface NavCounts {
  news: number;
  approvals: number;
  queue: number;
  notifications: number;
}

export const qk = {
  navCounts: ["nav-counts"] as const,
  publishing: ["publishing-state"] as const,
};

export function useNavCounts() {
  return useQuery({
    queryKey: qk.navCounts,
    queryFn: () => get<NavCounts>("/nav-counts"),
    refetchInterval: 20_000,
  });
}

export interface PublishingInfo extends PublishingState {
  heldJobs: number;
  inFlightJobs: number;
  pausedByName?: string;
  accounts: Array<{ id: string; platform: string; paused: boolean }>;
}

export function usePublishing() {
  return useQuery({
    queryKey: qk.publishing,
    queryFn: () => get<PublishingInfo>("/publishing-state"),
    refetchInterval: 30_000,
  });
}
