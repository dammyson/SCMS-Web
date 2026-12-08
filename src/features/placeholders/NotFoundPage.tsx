import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";

export function Component() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Page not found" subtitle="That link doesn't go anywhere. It may have moved." />
      <EmptyState
        title="Try the command palette"
        action={
          <ButtonLink to="/" variant="primary" size={40}>
            Go to Overview
          </ButtonLink>
        }
      >
        Press ⌘K (Ctrl K on Windows) to search stories, drafts, accounts and pages.
      </EmptyState>
    </div>
  );
}
Component.displayName = "NotFoundPage";
