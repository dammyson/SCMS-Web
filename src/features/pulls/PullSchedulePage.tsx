// Pull Schedule: is the scheduler running, is each feed pulled on time, and what each pull brought in.
// Missed pulls (the scheduler or worker never started them) are counted from each feed's interval.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { Alert, ErrorState, ForbiddenInline } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Table } from "@/components/ui/Table";
import { useToast } from "@/components/ui/Toast";
import { ApiError, errorMessage, get, post } from "@/lib/api";
import { formatNumber, plural } from "@/lib/format";
import type { PullFeed, PullSchedule, PullStatus } from "@/lib/live/handlers/insights";
import { useTz } from "@/lib/session";
import { age, fmt } from "@/lib/time";
import type { StatusMeta } from "@/types/domain";
import { Columns, Panel, StatTile, pct } from "@/features/insights/Charts";

const STATUS: Record<PullStatus, StatusMeta> = {
  on_time: { label: "On time", tone: "ok", dot: "circle" },
  waiting: { label: "First pull pending", tone: "info", dot: "circle" },
  overdue: { label: "Overdue", tone: "warn", dot: "rsquare" },
  failing: { label: "Failing", tone: "danger", dot: "square" },
  off: { label: "Off", tone: "neutral", dot: "circle" },
};

const KIND: Record<string, string> = { rss: "RSS feed", licensed_api: "Data API", x: "X account" };

const ago = (iso: string | null) => {
  if (!iso) return "Never";
  const a = age(iso);
  return a === "just now" ? "Just now" : `${a} ago`;
};

/** "in 4 min" for a future time, "now" once it's due. */
const inTime = (iso: string) => {
  const a = age(new Date(), iso);
  return a === "just now" ? "now" : `in ${a}`;
};

const every = (m: number) => (m < 60 ? `${m} min` : m % 60 ? `${(m / 60).toFixed(1)} h` : `${m / 60} h`);

function NextPull({ f }: { f: PullFeed }) {
  if (!f.enabled || !f.next_due_at) return <span className="text-muted">—</span>;
  if (f.status === "overdue")
    return <span className="text-warn-ink font-semibold">{f.overdue_minutes} min late</span>;
  return <span>{inTime(f.next_due_at)}</span>;
}

function OnSchedule({ f }: { f: PullFeed }) {
  if (!f.enabled || !f.expected_24h) return <span className="text-muted">—</span>;
  const r = Math.min(100, (f.ran_24h / f.expected_24h) * 100);
  return (
    <span className="flex flex-col">
      <span className="tabular font-semibold">
        {formatNumber(f.ran_24h)} of {formatNumber(f.expected_24h)}
      </span>
      <span className={r >= 90 ? "text-sm text-muted" : "text-sm font-semibold text-danger-ink"}>
        {pct(r)}
        {f.failed_24h ? ` · ${formatNumber(f.failed_24h)} failed` : ""}
      </span>
    </span>
  );
}

export function Component() {
  const tz = useTz();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["insights", "pulls"],
    queryFn: () => get<PullSchedule>("/insights/pulls"),
    refetchInterval: 30_000,
  });
  const syncNow = useMutation({
    mutationFn: (f: PullFeed) => post<{ ok: boolean; message: string }>(`/sources/${f.id}/sync`),
    onSuccess: async (r, f) => {
      toast({
        title: r.ok ? `${f.name} pulled` : `${f.name} didn't pull`,
        body: r.message,
        tone: r.ok ? "ok" : "error",
      });
      await qc.invalidateQueries({ queryKey: ["insights", "pulls"] });
    },
    onError: (e, f) => toast({ title: `${f.name} didn't pull`, body: errorMessage(e), tone: "error" }),
  });

  const header = (
    <PageHeader
      title="Pull Schedule"
      subtitle="When each feed is pulled, whether it ran on time, and what it brought in. Refreshes every 30 seconds."
      actions={
        <Button variant="secondary" size={40} onClick={() => void q.refetch()} disabled={q.isFetching}>
          <RefreshCw size={16} aria-hidden="true" className={q.isFetching ? "animate-spin" : undefined} />
          Refresh
        </Button>
      }
    />
  );
  if (q.isPending)
    return (
      <div className="flex flex-col gap-6">
        {header}
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  if (q.isError)
    return (
      <div className="flex flex-col gap-6">
        {header}
        {q.error instanceof ApiError && q.error.status === 403 ? (
          <ForbiddenInline message="You don't have permission to see the pull schedule." />
        ) : (
          <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        )}
      </div>
    );

  const d = q.data;
  const t = d.totals;
  const onSchedule = t.on_schedule_percent;
  const feeds = d.sources.filter((f) => f.enabled);
  const late = feeds.filter((f) => f.status === "overdue" || f.status === "failing");
  const x = d.x;

  return (
    <div className="flex flex-col gap-6">
      {header}

      {!d.scheduler.running ? (
        <Alert tone="danger" title="The scheduler isn't running">
          {d.scheduler.last_tick_at
            ? `Its last check was ${ago(d.scheduler.last_tick_at).toLowerCase()} (it checks every minute).`
            : "It hasn't checked in yet."}{" "}
          Nothing is pulled automatically until the worker and scheduler are running and can reach the
          database.
        </Alert>
      ) : onSchedule !== null && onSchedule < 90 ? (
        <Alert tone="warn" title={`Only ${pct(onSchedule)} of scheduled pulls ran in the last 24 hours`}>
          {formatNumber(t.missed_24h)} pulls were missed. The scheduler is running now, so the usual cause is
          the worker losing its database connection: pulls that never start leave no error behind, only a gap.
        </Alert>
      ) : late.length ? (
        <Alert tone="warn" title={`${plural(late.length, "feed needs", "feeds need")} attention`}>
          {late.map((f) => f.name).join(", ")}
        </Alert>
      ) : (
        <Alert tone="ok" title="Pulling on schedule">
          Scheduler checked {ago(d.scheduler.last_tick_at).toLowerCase()}. Every enabled feed is on time.
        </Alert>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile
          label="Pulls on schedule"
          value={onSchedule === null ? "—" : pct(onSchedule)}
          sub={`${formatNumber(t.ran_24h)} of ${formatNumber(t.expected_24h)} in 24 h`}
          tone={
            onSchedule === null ? undefined : onSchedule >= 90 ? "ok" : onSchedule >= 60 ? "warn" : "danger"
          }
        />
        <StatTile label="New items" value={formatNumber(t.new_items_24h)} sub="Last 24 hours" />
        <StatTile
          label="Failed pulls"
          value={formatNumber(t.failed_24h)}
          sub={`Plus ${formatNumber(t.missed_24h)} that never started`}
          tone={t.failed_24h ? "danger" : undefined}
        />
        <StatTile
          label="Next pull"
          value={d.next_pull ? inTime(d.next_pull.at) : "—"}
          sub={d.next_pull ? d.next_pull.name : "No feeds enabled"}
        />
      </div>

      <Panel
        title="Feeds"
        action={
          <Link
            to="/sources"
            className="text-sm font-semibold text-teal-ink underline-offset-2 hover:underline"
          >
            Manage sources
          </Link>
        }
        note="A feed is overdue when it's more than 3 minutes past its next pull. Missed pulls are counted from each feed's interval."
      >
        <Table
          caption="Each feed's schedule and its last 24 hours"
          rows={d.sources}
          rowKey={(f) => f.id}
          empty="No automatic feeds yet. Add one in Sources."
          columns={[
            {
              key: "feed",
              header: "Feed",
              cell: (f) => (
                <span className="flex flex-col">
                  <span className="font-semibold">{f.name}</span>
                  <span className="text-sm text-muted">
                    {KIND[f.kind] ?? f.kind} · every {every(f.poll_minutes)}
                  </span>
                </span>
              ),
            },
            { key: "status", header: "Status", cell: (f) => <StatusBadge meta={STATUS[f.status]} /> },
            {
              key: "last",
              header: "Last pull",
              cell: (f) => (
                <span className="flex flex-col">
                  <span>{ago(f.last_synced_at)}</span>
                  {f.last_synced_at && (
                    <span className="text-sm text-muted">{fmt(f.last_synced_at, "EEE HH:mm", tz)}</span>
                  )}
                </span>
              ),
            },
            { key: "next", header: "Next pull", cell: (f) => <NextPull f={f} /> },
            { key: "sched", header: "Ran (24 h)", cell: (f) => <OnSchedule f={f} /> },
            {
              key: "new",
              header: "New items (24 h)",
              align: "right",
              cell: (f) => <span className="tabular">{formatNumber(f.new_items_24h)}</span>,
            },
            {
              key: "act",
              header: "",
              srHeader: "Actions",
              align: "right",
              cell: (f) => (
                <Button
                  size={32}
                  variant="secondary"
                  disabled={!f.enabled || syncNow.isPending}
                  loading={syncNow.isPending && syncNow.variables?.id === f.id}
                  onClick={() => syncNow.mutate(f)}
                >
                  Sync now
                </Button>
              ),
            },
          ]}
        />
        {d.sources.some((f) => f.last_error) && (
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm text-ink-2">
            {d.sources
              .filter((f) => f.last_error)
              .map((f) => (
                <li key={f.id}>
                  <span className="font-semibold text-ink">{f.name}:</span> {f.last_error}
                </li>
              ))}
          </ul>
        )}
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          title="Pulls per hour"
          note={`About ${formatNumber(Math.round(d.hourly[0]?.expected ?? 0))} pulls an hour are scheduled across the enabled feeds. Grey bars had failures.`}
        >
          <Columns
            caption="Pulls per hour over the last 24 hours"
            data={d.hourly.map((h, i) => ({
              key: h.hour,
              label: fmt(h.hour, "EEE HH:00", tz),
              axisLabel: fmt(h.hour, "HH", tz),
              tick: i % 4 === 0 || i === d.hourly.length - 1,
              value: h.ran,
              valueLabel: `${plural(h.ran, "pull")} of ~${Math.round(h.expected)}`,
              detail: h.failed ? `${plural(h.failed, "failure")}` : undefined,
              muted: h.failed > 0,
            }))}
          />
        </Panel>

        <Panel title="X discovery">
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-ink-2">Automatic pulling</dt>
            <dd className="m-0 font-semibold">
              {x.monitoring_enabled ? `On, every ${every(x.interval_minutes)}` : "Off"}
            </dd>
            <dt className="text-ink-2">Accounts</dt>
            <dd className="m-0">
              {formatNumber(x.accounts.enabled)} enabled · {formatNumber(x.accounts.verified)} verified ·{" "}
              {formatNumber(x.accounts.pending)} waiting to be verified
            </dd>
            <dt className="text-ink-2">Last automatic pull</dt>
            <dd className="m-0">{ago(x.last_run_at)}</dd>
            {x.monitoring_enabled && x.next_run_at && (
              <>
                <dt className="text-ink-2">Next</dt>
                <dd className="m-0">{inTime(x.next_run_at)}</dd>
              </>
            )}
            <dt className="text-ink-2">Spent today</dt>
            <dd className="m-0 tabular">
              ${x.spent_today_usd.toFixed(2)} of ${x.daily_budget_usd.toFixed(2)} ·{" "}
              {plural(x.posts_today, "post")} found
            </dd>
            {x.paused_until && (
              <>
                <dt className="text-ink-2">Paused</dt>
                <dd className="m-0 font-semibold text-warn-ink">
                  Until {fmt(x.paused_until, "HH:mm", tz)}: {x.pause_reason}
                </dd>
              </>
            )}
            {!x.token_configured && (
              <>
                <dt className="text-ink-2">Token</dt>
                <dd className="m-0 font-semibold text-danger-ink">X_BEARER_TOKEN isn&apos;t set</dd>
              </>
            )}
          </dl>
          <p className="m-0 text-sm text-muted">
            X accounts are listed in Sources; use Sync now there to check and pull one.
          </p>
        </Panel>
      </div>

      <Panel title="Recent pulls" note="The last 20 pulls across all feeds, newest first.">
        <Table
          caption="Recent pulls"
          rows={d.recent_runs}
          rowKey={(r) => r.id}
          empty="No pulls yet."
          columns={[
            {
              key: "when",
              header: "When",
              cell: (r) => (
                <span className="flex flex-col">
                  <span>{fmt(r.started_at, "EEE HH:mm:ss", tz)}</span>
                  <span className="text-sm text-muted">{ago(r.started_at)}</span>
                </span>
              ),
            },
            {
              key: "feed",
              header: "Feed",
              cell: (r) => <span className="font-semibold">{r.source_name}</span>,
            },
            {
              key: "result",
              header: "Result",
              cell: (r) => (
                <StatusBadge
                  meta={
                    r.state === "succeeded"
                      ? { label: "Pulled", tone: "ok", dot: "circle" }
                      : r.state === "partial"
                        ? { label: "Partly pulled", tone: "warn", dot: "rsquare" }
                        : r.state === "running"
                          ? { label: "Running", tone: "info", dot: "circle" }
                          : { label: "Failed", tone: "danger", dot: "square" }
                  }
                />
              ),
            },
            {
              key: "items",
              header: "New / already seen",
              align: "right",
              cell: (r) => (
                <span className="tabular">
                  {formatNumber(r.items_new)} / {formatNumber(r.items_duplicate)}
                </span>
              ),
            },
            {
              key: "took",
              header: "Took",
              align: "right",
              cell: (r) => (
                <span className="tabular text-ink-2">
                  {r.duration_ms === null ? "—" : `${(r.duration_ms / 1000).toFixed(1)} s`}
                </span>
              ),
            },
            {
              key: "err",
              header: "Problem",
              cell: (r) => <span className="text-sm text-ink-2">{r.error ?? "—"}</span>,
            },
          ]}
        />
      </Panel>
    </div>
  );
}
Component.displayName = "PullSchedulePage";
