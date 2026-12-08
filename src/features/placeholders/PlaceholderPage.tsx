import { useMatches } from "react-router-dom";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import type { RouteHandle } from "@/app/router";

const NOTES: Record<string, string> = {
  media:
    "Browse cleared images and logos, their rights and expiry. Studio already lets you pick cleared media.",
  brand: "Colours, fonts, logo lock-ups and caption sign-offs used by the templates.",
  leagues: "Leagues, teams, aliases and default hashtags used for clustering and captions.",
  automation:
    "Rules for auto-drafting from trusted sources. Every automated draft still needs human approval.",
  activity: "The full audit trail. Recent activity also shows on Overview.",
  analytics: "Post performance by platform, template and time of day.",
  health: "Uptime and error rates for sources, renderers and platform connections.",
  usage: "AI and rendering usage against monthly budgets.",
};

export function Component() {
  const matches = useMatches();
  const h = matches[matches.length - 1]?.handle as RouteHandle | undefined;
  const key = h?.nav ?? "";
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Not designed yet" title={h?.title ?? "Coming soon"} subtitle={NOTES[key]} />
      <EmptyState
        title="This screen isn't part of the first release"
        action={
          <ButtonLink to="/" variant="secondary" size={40}>
            Back to Overview
          </ButtonLink>
        }
      >
        It's listed in the navigation so the information architecture is complete. The design and spec for it
        come in a later round.
      </EmptyState>
    </div>
  );
}
Component.displayName = "PlaceholderPage";
