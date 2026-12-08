import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Alert, ErrorState, ForbiddenInline } from "@/components/ui/Alert";
import { Button, ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ApiError, errorMessage, get, post } from "@/lib/api";
import { CATEGORY_LABEL, cx } from "@/lib/format";
import { useCan } from "@/lib/session";
import type { StoryListItem } from "@/features/stories/api";
import type { DraftPayload } from "./api";

/** Compose: pick a story to draft from. Drafts are only ever generated from a story's verified facts. */
export function Component() {
  const canEdit = useCan("content.edit");
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const highlight = params.get("story");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["stories", "compose"],
    queryFn: () => get<{ items: StoryListItem[] }>("/stories"),
  });
  const gen = useMutation({
    mutationFn: (id: string) => {
      setPendingId(id);
      return post<DraftPayload>(`/stories/${id}/drafts`);
    },
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["drafts"] });
      navigate(`/studio/${r.draft.id}`);
    },
    onSettled: () => setPendingId(null),
  });

  if (!canEdit)
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Compose" size="studio" />
        <ForbiddenInline message="Analysts can’t generate drafts. Ask an Editor or Owner." />
      </div>
    );
  if (q.isPending) return <PageSkeleton />;
  if (q.isError) return <ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} />;

  const open = q.data.items.filter((s) => s.status !== "rejected");
  const rank = (s: StoryListItem) => (s.status === "verified" ? 0 : s.status === "researching" ? 1 : 2);
  const stories = [...open].sort((a, b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Compose"
        size="studio"
        subtitle="Choose a story. The draft is written from its verified facts only; disputed and single-source facts stay out."
      />
      {gen.error && (
        <Alert tone="danger" live="alert">
          {gen.error instanceof ApiError && gen.error.isForbidden
            ? gen.error.message
            : errorMessage(gen.error)}
        </Alert>
      )}
      {stories.length === 0 ? (
        <EmptyState title="No open stories" action={<ButtonLink to="/live-news">Open Live News</ButtonLink>}>
          Create a story from Live News items first.
        </EmptyState>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {stories.map((s) => {
            const verified = s.claims.filter((c) => c.state === "verified" && !c.excludedFromDrafts).length;
            const excluded = s.claims.length - verified;
            return (
              <li
                key={s.id}
                className={cx(
                  "flex flex-wrap items-center gap-3 rounded-card border bg-surface p-3.5",
                  s.id === highlight ? "border-teal-action" : "border-line",
                )}
              >
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="font-semibold text-ink">{s.title}</span>
                  <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
                    <StatusBadge domain="story" status={s.status} />
                    <span>
                      {s.id} · {CATEGORY_LABEL[s.category]} · {verified} verified{" "}
                      {verified === 1 ? "fact" : "facts"}
                      {excluded ? ` · ${excluded} excluded` : ""}
                    </span>
                  </span>
                </span>
                {s.draftId ? (
                  <ButtonLink to={`/studio/${s.draftId}`} size={40}>
                    Open draft<span className="sr-only"> for {s.title}</span>
                  </ButtonLink>
                ) : (
                  <Button
                    size={40}
                    variant="primary"
                    loading={pendingId === s.id}
                    disabled={!!pendingId || verified === 0}
                    disabledReason="No verified facts to write from yet"
                    onClick={() => gen.mutate(s.id)}
                  >
                    Generate draft<span className="sr-only"> for {s.title}</span>
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
Component.displayName = "StudioNew";
