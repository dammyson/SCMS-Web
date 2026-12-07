import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import type { User } from "@/types/domain";
import { ApiError, get, post } from "./api";
import { can, type Action } from "./permissions";
import { DEFAULT_TZ } from "./time";

export const meKey = ["me"] as const;

export function useMe() {
  return useQuery<User | null>({
    queryKey: meKey,
    queryFn: async () => {
      try {
        return await get<User>("/me");
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 60_000,
  });
}

/** The signed-in user (only call under RequireAuth). */
export function useUser(): User {
  const { data } = useMe();
  if (!data) throw new Error("useUser called outside an authenticated route");
  return data;
}

export function useCan(action: Action): boolean {
  const { data } = useMe();
  return can(data?.role, action);
}

export function useTz(): string {
  return useMe().data?.timeZone ?? DEFAULT_TZ;
}

export function useSignOut() {
  const qc = useQueryClient();
  return useCallback(async () => {
    await post("/auth/logout").catch(() => undefined);
    qc.clear();
    qc.setQueryData(meKey, null);
  }, [qc]);
}
