import { useQuery } from "@tanstack/react-query";
import { Navigate } from "react-router-dom";
import { ErrorState } from "@/components/ui/Alert";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { get } from "@/lib/api";
import { useCan } from "@/lib/session";
import type { DraftListItem } from "./api";

/** /studio opens the most recently edited draft. */
export function Component() {
  const canEdit = useCan("content.edit");
  const q = useQuery({ queryKey: ["drafts"], queryFn: () => get<{ items: DraftListItem[] }>("/drafts") });
  if (q.isPending) return <PageSkeleton />;
  if (q.isError) return <ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} />;
  const latest = q.data.items[0];
  if (latest) return <Navigate to={`/studio/${latest.id}`} replace />;
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Content Studio" size="studio" />
      <EmptyState
        center
        title="No drafts yet"
        action={
          canEdit ? (
            <ButtonLink to="/studio/new" variant="primary">
              Compose from a story
            </ButtonLink>
          ) : undefined
        }
      >
        Drafts are generated from verified stories. Open a story and choose Generate draft.
      </EmptyState>
    </div>
  );
}
Component.displayName = "StudioIndex";
