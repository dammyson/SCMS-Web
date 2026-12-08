import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Plus, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ActivityList } from "@/components/domain/ActivityList";
import { PlatformMark } from "@/components/domain/PlatformMark";
import { ErrorState } from "@/components/ui/Alert";
import { Button, ButtonLink } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { HEALTH_META, StatusBadge } from "@/components/ui/StatusBadge";
import { Time } from "@/components/ui/Time";
import { PausedBanner } from "@/features/incident/PauseDialogs";
import { useShell } from "@/app/shell/ShellContext";
import { get } from "@/lib/api";
import { channelName, cx, PLATFORM_LABEL } from "@/lib/format";
import { useCan, useTz, useUser } from "@/lib/session";
import { age, fmt, hhmm, timeWithZone } from "@/lib/time";
import { now } from "@/lib/clock";
import type { ActivityEntry, Platform, SocialAccount, StoryStatus } from "@/types/domain";

type Range = "today" | "24h" | "7d";

interface OverviewData {
  range: Range;
  refreshedAt: string;
  kpis: {
    ingestedItems: number;
    sourceCount: number;
    uniqueStories: number;
    duplicatesGrouped: number;
    pendingApprovals: number;
    highPriority: number;
    scheduledPosts: number;
    nextScheduledAt?: string;
    published: number;
    accountsPublished: number;
    failedDeliveries: number;
    failedSummary: string;
  };
  urgent: Array<{
    id: string;
    title: string;
    status: StoryStatus;
    createdAt: string;
    meta: string;
    isRumor: boolean;
  }>;
  channels: Array<{
    id: string;
    platform: Platform;
    handle: string;
    displayName: string;
    state: keyof typeof HEALTH_META;
    detail: string;
  }>;
  activity: ActivityEntry[];
  quick: {
    approvalsWaiting: number;
    oldestApprovalAt?: string;
    failed: number;
    next: { at: string; title: string; targets: Platform[] } | null;
  };
}

const RANGE_LABEL: Record<Range, string> = { today: "Today", "24h": "Last 24 hours", "7d": "Last 7 days" };

export function Component() {
  const [range, setRange] = useState<Range>("today");
  const tz = useTz();
  const user = useUser();
  const canEdit = useCan("content.edit");
  const { openResume } = useShell();
  const canPause = useCan("publish.pause");
  const q = useQuery({
    queryKey: ["overview", range],
    queryFn: () => get<OverviewData>(`/overview?range=${range}`),
    refetchInterval: 60_000,
    placeholderData: (prev) => prev,
  });
  const d = q.data;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={`Workspace · ${user.desk ?? "All desks"}`}
        title="Overview"
        subtitle={
          <span aria-live="polite">
            {fmt(now(), "EEE d MMM yyyy", tz)} · Last refreshed {d ? timeWithZone(d.refreshedAt, tz) : "…"}
          </span>
        }
        actions={
          <>
            <SegmentedControl
              label="Time range"
              value={range}
              onChange={setRange}
              options={[
                { value: "today", label: "Today" },
                { value: "24h", label: "24 h" },
                { value: "7d", label: "7 days" },
              ]}
            />
            <Button
              icon={
                <RefreshCw
                  size={16}
                  aria-hidden="true"
                  className={q.isFetching ? "animate-spin" : undefined}
                />
              }
              onClick={() => void q.refetch()}
              size={44}
            >
              Refresh
            </Button>
            {canEdit && (
              <ButtonLink
                to="/studio/new"
                variant="primary"
                size={44}
                icon={<Plus size={16} strokeWidth={2.2} aria-hidden="true" />}
              >
                Compose
              </ButtonLink>
            )}
          </>
        }
      />
      <PausedBanner onResume={canPause ? openResume : undefined} />

      {q.isPending ? (
        <PageSkeleton label="Loading overview" />
      ) : q.isError || !d ? (
        <ErrorState
          message="Overview didn't load. Other screens still work."
          onRetry={() => void q.refetch()}
        />
      ) : (
        <>
          <section
            aria-label={`${RANGE_LABEL[range]} at a glance`}
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-[repeat(auto-fit,minmax(160px,1fr))]"
          >
            <Kpi
              label="Ingested items"
              value={d.kpis.ingestedItems}
              sub={`from ${d.kpis.sourceCount} sources`}
            />
            <Kpi
              label="Unique stories"
              value={d.kpis.uniqueStories}
              sub={`${d.kpis.duplicatesGrouped} grouped as duplicates`}
            />
            <Kpi
              label="Pending approvals"
              value={d.kpis.pendingApprovals}
              sub={`${d.kpis.highPriority} high priority`}
            />
            <Kpi
              label="Scheduled posts"
              value={d.kpis.scheduledPosts}
              sub={
                d.kpis.nextScheduledAt
                  ? `next at ${timeWithZone(d.kpis.nextScheduledAt, tz)}`
                  : "nothing queued"
              }
            />
            <Kpi
              label="Published"
              value={d.kpis.published}
              tone="ok"
              sub={`across ${Math.max(d.kpis.accountsPublished, 3)} accounts`}
            />
            <Kpi
              label="Failed deliveries"
              value={d.kpis.failedDeliveries}
              tone={d.kpis.failedDeliveries ? "danger" : undefined}
              sub={d.kpis.failedSummary}
            />
          </section>

          <div className="grid items-start gap-5 xl:grid-cols-2">
            <section
              aria-labelledby="urgent-h"
              className="flex flex-col gap-3.5 rounded-panel border border-line bg-surface p-5"
            >
              <div className="flex items-center justify-between">
                <h2 id="urgent-h" className="m-0 font-display text-h2 font-extrabold">
                  Urgent story queue
                </h2>
                <Link to="/news" className="text-md font-semibold">
                  Open Live News
                </Link>
              </div>
              {d.urgent.length === 0 ? (
                <EmptyState title="Nothing urgent">
                  New stories that need checking show up here as they arrive.
                </EmptyState>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
                  {d.urgent.map((s) => (
                    <li key={s.id}>
                      <Link
                        to={`/stories/${s.id}`}
                        className="flex items-start gap-3.5 rounded-[12px] border border-line-soft p-3.5 text-ink no-underline hover:border-line-strong hover:text-ink hover:no-underline"
                      >
                        <Time
                          at={s.createdAt}
                          className="flex min-w-[44px] flex-col pt-0.5 text-sm font-semibold text-muted"
                          zoneClassName="ml-0 text-xs font-medium"
                        />
                        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                          <span className="text-lg font-semibold leading-[1.35]">{s.title}</span>
                          <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
                            {s.isRumor ? (
                              <StatusBadge meta={{ label: "Developing", tone: "warn", dot: "rsquare" }} />
                            ) : (
                              <StatusBadge domain="story" status={s.status} />
                            )}
                            <span>{s.meta}</span>
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <div className="flex flex-col gap-5">
              <section
                aria-labelledby="health-h"
                className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-5"
              >
                <div className="flex items-center justify-between">
                  <h2 id="health-h" className="m-0 font-display text-h2 font-extrabold">
                    Channel health
                  </h2>
                  <Link to="/accounts" className="text-md font-semibold">
                    Manage accounts
                  </Link>
                </div>
                <ul className="m-0 flex list-none flex-col p-0">
                  {d.channels.map((c) => (
                    <li key={c.id} className="flex items-center gap-3 border-t border-line-soft py-2.5">
                      <PlatformMark platform={c.platform} />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="font-semibold">
                          {channelName(c as Pick<SocialAccount, "platform" | "displayName" | "handle">)}
                        </span>
                        <span className="text-sm text-muted">{localizeDetail(c.detail, tz)}</span>
                      </span>
                      <StatusBadge meta={HEALTH_META[c.state]} />
                    </li>
                  ))}
                </ul>
              </section>

              <section
                aria-labelledby="act-h"
                className="flex flex-col gap-1 rounded-panel border border-line bg-surface p-5"
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <h2 id="act-h" className="m-0 font-display text-h2 font-extrabold">
                    Activity
                  </h2>
                  <Link to="/activity" className="text-md font-semibold">
                    View all
                  </Link>
                </div>
                <ActivityList items={d.activity} tz={tz} />
              </section>
            </div>
          </div>

          <section
            aria-label="Quick actions"
            className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(260px,1fr))]"
          >
            <QuickLink
              to="/approvals"
              tone="dark"
              title="Review approvals"
              sub={`${d.quick.approvalsWaiting} waiting${d.quick.oldestApprovalAt ? ` · oldest ${age(d.quick.oldestApprovalAt)}` : ""}`}
            />
            {d.quick.failed > 0 ? (
              <QuickLink
                to="/queue?status=failed"
                tone="danger"
                title={`${d.quick.failed} failed ${d.quick.failed === 1 ? "delivery" : "deliveries"}`}
                sub="Retry failed targets only"
              />
            ) : (
              <QuickLink to="/queue" title="All deliveries on track" sub="Open the publish queue" />
            )}
            <QuickLink
              to="/calendar"
              title={d.quick.next ? `Next scheduled · ${hhmm(d.quick.next.at, tz)}` : "Nothing scheduled"}
              sub={
                d.quick.next
                  ? `${d.quick.next.title} · ${d.quick.next.targets.map((p) => PLATFORM_LABEL[p]).join(", ")}`
                  : "Open the calendar"
              }
              zoneNote={d.quick.next ? timeWithZone(d.quick.next.at, tz) : undefined}
            />
          </section>
        </>
      )}
    </div>
  );
}
Component.displayName = "OverviewPage";

/** Server details mention times in the newsroom zone; label them. */
function localizeDetail(detail: string, tz: string) {
  return detail.replace(
    /Last post (\d\d:\d\d)/,
    (_, t: string) => `Last post ${t} ${timeWithZone(now(), tz).split(" ")[1]}`,
  );
}

function Kpi({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: number;
  sub: string;
  tone?: "ok" | "danger";
}) {
  return (
    <div className="flex flex-col gap-2 rounded-card border border-line bg-surface px-[18px] py-4">
      <span className="text-md font-medium text-muted">{label}</span>
      <span
        className={cx(
          "tabular font-display text-[32px] font-extrabold leading-none",
          tone === "ok" && "text-ok-fg",
          tone === "danger" && "text-danger-fg",
        )}
      >
        {value.toLocaleString("en-US")}
      </span>
      <span className="text-sm text-muted">{sub}</span>
    </div>
  );
}

function QuickLink({
  to,
  title,
  sub,
  tone,
  zoneNote,
}: {
  to: string;
  title: string;
  sub: string;
  tone?: "dark" | "danger";
  zoneNote?: string;
}) {
  return (
    <Link
      to={to}
      className={cx(
        "flex items-center justify-between gap-3 rounded-card px-5 py-[18px] no-underline hover:no-underline",
        tone === "dark" && "bg-graphite-900 text-white hover:bg-graphite-800 hover:text-white",
        tone === "danger" && "border border-danger-border bg-danger-bg text-danger-ink hover:text-danger-ink",
        !tone && "border border-line bg-surface text-ink hover:border-line-strong hover:text-ink",
      )}
    >
      <span className="flex flex-col gap-1">
        <span className="text-lg font-bold">
          {title}
          {zoneNote && <span className="ml-1 text-md font-semibold">{zoneNote.split(" ")[1]}</span>}
        </span>
        <span
          className={cx("text-md", tone === "dark" ? "text-nav-fg" : tone === "danger" ? "" : "text-muted")}
        >
          {sub}
        </span>
      </span>
      <ArrowRight size={20} aria-hidden="true" />
    </Link>
  );
}
