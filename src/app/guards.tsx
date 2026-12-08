import { useQuery } from "@tanstack/react-query";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { ErrorState } from "@/components/ui/Alert";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { ApiError, get } from "@/lib/api";
import { useMe } from "@/lib/session";

function FullPageLoading() {
  return (
    <div className="mx-auto max-w-content p-8">
      <PageSkeleton label="Loading Sports Media" />
    </div>
  );
}

export function RequireAuth() {
  const me = useMe();
  const loc = useLocation();
  if (me.isPending) return <FullPageLoading />;
  if (me.isError)
    return (
      <div className="mx-auto max-w-[520px] p-8">
        <ErrorState
          message="We couldn't reach Sports Media. Check your connection."
          onRetry={() => void me.refetch()}
        />
      </div>
    );
  if (!me.data) {
    const next = loc.pathname + loc.search;
    return <Navigate to={next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`} replace />;
  }
  return <Outlet />;
}

export function usePending2fa() {
  return useQuery({
    queryKey: ["auth", "pending"],
    queryFn: async () => {
      try {
        return await get<{ maskedEmail: string; enrolled: boolean }>("/auth/pending");
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 0,
  });
}

export function RequirePending2fa() {
  const q = usePending2fa();
  if (q.isPending) return <FullPageLoading />;
  if (!q.data) return <Navigate to="/login" replace />;
  return <Outlet />;
}
