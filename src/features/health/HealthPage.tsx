import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Alert, ErrorState, ForbiddenInline } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Table } from "@/components/ui/Table";
import { Tag } from "@/components/ui/Tag";
import { ApiError, errorMessage, get } from "@/lib/api";
import { PLATFORM_LABEL, formatNumber, plural } from "@/lib/format";
import type { Health } from "@/lib/live/handlers/insights";
import { useTz } from "@/lib/session";
import { age, fmt } from "@/lib/time";
import type { StatusMeta } from "@/types/domain";
import { Panel, StatTile, pct } from "@/features/insights/Charts";

const JOB: Record<string, string> = {
  source_sync: "Source syncs",
  verify: "Fact checks",
  generate: "Draft writing",
  render: "Card rendering",
};

const OK: StatusMeta = { label: "Healthy", tone: "ok", dot: "circle" };
const WARN = (label: string): StatusMeta => ({ label, tone: "warn", dot: "rsquare" });
const BAD = (label: string): StatusMeta => ({ label, tone: "danger", dot: "square" });

/** Success rate as a status: ≥95% healthy, ≥80% degraded, below that failing. */
function rate(ok: number, bad: number): { meta: StatusMeta; text: string } {
  const n = ok + bad;
  if (!n) return { meta: { label: "No activity", tone: "neutral", dot: "circle" }, text: "—" };
  const r = (ok / n) * 100;
  return { meta: r >= 95 ? OK : r >= 80 ? WARN("Degraded") : BAD("Failing"), text: pct(r) };
}

function alertText(a: Health["alerts"][number], h: Health): string {
  const src = (id?: string) => h.sources.find((s) => s.id === id)?.name ?? "A source";
  const acct = (id?: string) => h.accounts.find((x) => x.id === id)?.display_name ?? "An account";
  switch (a.code) {
    case "UNKNOWN_DELIVERIES":
      return `${plural(a.count ?? 0, "post")} with an unclear result need checking in the Queue (they are never re-sent automatically).`;
    case "SUSTAINED_FAILURES":
      return `${formatNumber(a.count ?? 0)} posts failed in the last 24 hours.`;
    case "QUEUE_LAG":
      return "Background work is running behind.";
    case "SOURCE_STALE":
      return `${src(a.source_id)} hasn't synced recently.`;
    case "TOKEN_EXPIRING":
      return `${acct(a.account_id)}'s sign-in expires soon; reconnect it.`;
    case "ACCOUNT_UNHEALTHY":
      return `${acct(a.account_id)} needs reconnecting.`;
    default:
      return a.code.replace(/_/g, " ").toLowerCase();
  }
}

export function Component() {
  const tz = useTz();
  const q = useQuery({
    queryKey: ["insights", "health"],
    queryFn: () => get<Health>("/insights/health"),
    refetchInterval: 60_000,
  });
  const header = (
    <PageHeader
      title="Integration Health"
      subtitle="Sources, the AI writer, rendering and platform connections. Refreshes every minute."
      actions={
        <Button variant="secondary" size={40} onClick={() => void q.refetch()} disabled={q.isFetching}>
          <RefreshCw size={16} aria-hidden="true" className={q.isFetching ? "animate-spin" : undefined} />
          Check now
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
          <ForbiddenInline message="You don't have permission to see integration health." />
        ) : (
          <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        )}
      </div>
    );

  const h = q.data;
  const r = h.rates;
  const deliveries = r.platforms.reduce(
    (a, p) => ({ ok: a.ok + p.published, bad: a.bad + p.failed + p.unknown }),
    {
      ok: 0,
      bad: 0,
    },
  );
  const delivery = rate(deliveries.ok, deliveries.bad);
  const ai = rate(r.ai.succeeded, r.ai.failed);
  const syncs = r.jobs.find((j) => j.kind === "source_sync");
  const sync = rate(syncs?.succeeded ?? 0, syncs?.failed ?? 0);
  const render = r.jobs.find((j) => j.kind === "render");
  const renders = rate(render?.succeeded ?? 0, render?.failed ?? 0);
  const when = (iso: string | null) => {
    if (!iso) return "Never";
    const a = age(iso);
    return a === "just now" ? "Just now" : `${a} ago`;
  };

  return (
    <div className="flex flex-col gap-6">
      {header}

      {h.alerts.length ? (
        <Alert tone="warn" title={`${plural(h.alerts.length, "thing needs", "things need")} attention`}>
          <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
            {h.alerts.map((a, i) => (
              <li key={`${a.code}-${i}`}>{alertText(a, h)}</li>
            ))}
          </ul>
        </Alert>
      ) : (
        <Alert tone="ok" title="All systems normal">
          Checked {fmt(h.checked_at, "HH:mm", tz)}. Nothing needs your attention.
        </Alert>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile
          label="Post delivery"
          value={delivery.text}
          sub={`Success, last ${r.window_days} days`}
          tone={delivery.meta.tone}
        />
        <StatTile
          label="Source syncs"
          value={sync.text}
          sub={`Success, last ${r.window_days} days`}
          tone={sync.meta.tone}
        />
        <StatTile
          label="AI writer"
          value={ai.text}
          sub={`Success, last ${r.window_days} days`}
          tone={ai.meta.tone}
        />
        <StatTile
          label="Card rendering"
          value={renders.text}
          sub={`Success, last ${r.window_days} days`}
          tone={renders.meta.tone}
        />
      </div>

      <Panel
        title="Platform connections"
        action={
          <span className="flex flex-wrap items-center gap-1.5 text-sm text-ink-2">
            Posting live to
            {h.live_platforms.length ? (
              h.live_platforms.map((p) => (
                <Tag key={p} tone="teal">
                  {PLATFORM_LABEL[p]}
                </Tag>
              ))
            ) : (
              <Tag>none (simulated)</Tag>
            )}
          </span>
        }
      >
        <Table
          caption="Platform accounts and delivery results"
          rows={h.accounts.filter((a) => a.status !== "disconnected")}
          rowKey={(a) => a.id}
          empty="No accounts connected."
          columns={[
            {
              key: "acct",
              header: "Account",
              cell: (a) => (
                <span className="flex flex-col">
                  <span className="font-semibold">{a.display_name}</span>
                  <span className="text-sm text-muted">
                    {PLATFORM_LABEL[a.platform as keyof typeof PLATFORM_LABEL] ?? a.platform}
                  </span>
                </span>
              ),
            },
            {
              key: "status",
              header: "Status",
              cell: (a) => (
                <StatusBadge
                  meta={
                    a.status === "paused"
                      ? WARN("Paused")
                      : !a.healthy
                        ? BAD("Needs reconnecting")
                        : a.token_expiring
                          ? WARN("Sign-in expiring")
                          : OK
                  }
                />
              ),
            },
            {
              key: "rate",
              header: `Delivered (${r.window_days} days)`,
              align: "right",
              cell: (a) => {
                const p = r.platforms.find((x) => x.platform === a.platform);
                if (!p || !(p.published + p.failed + p.unknown))
                  return <span className="text-muted">No posts</span>;
                return (
                  <span className="tabular">
                    {formatNumber(p.published)} ok
                    {p.failed ? ` · ${formatNumber(p.failed)} failed` : ""}
                    {p.unknown ? ` · ${formatNumber(p.unknown)} unclear` : ""}
                  </span>
                );
              },
            },
            {
              key: "err",
              header: "Last problem",
              cell: (a) => <span className="text-sm text-ink-2">{a.last_error ?? "—"}</span>,
            },
          ]}
        />
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Sources" note="A source is marked stale when it misses three scheduled syncs.">
          <Table
            caption="Source sync status"
            rows={h.sources}
            rowKey={(s) => s.id}
            empty="No automatic sources enabled."
            columns={[
              { key: "name", header: "Source", cell: (s) => <span className="font-semibold">{s.name}</span> },
              {
                key: "status",
                header: "Status",
                cell: (s) => (
                  <StatusBadge meta={s.last_error ? BAD("Error") : s.stale ? WARN("Stale") : OK} />
                ),
              },
              { key: "sync", header: "Last sync", cell: (s) => when(s.last_synced_at) },
            ]}
          />
          {h.sources.some((s) => s.last_error) && (
            <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm text-ink-2">
              {h.sources
                .filter((s) => s.last_error)
                .map((s) => (
                  <li key={s.id}>
                    <span className="font-semibold text-ink">{s.name}:</span> {s.last_error}
                  </li>
                ))}
            </ul>
          )}
        </Panel>

        <Panel title="Background work" note={`Last ${r.window_days} days.`}>
          <Table
            caption="Background work success rates"
            rows={[
              ...r.jobs.map((j) => ({ ...j, name: JOB[j.kind] ?? j.kind.replace(/_/g, " ") })),
              {
                kind: "ai",
                name: `AI writer (${r.ai.provider})`,
                succeeded: r.ai.succeeded,
                failed: r.ai.failed,
                last_error: r.ai.last_error,
                last_failed_at: null,
              },
            ]}
            rowKey={(j) => j.kind}
            columns={[
              { key: "name", header: "Task", cell: (j) => <span className="font-semibold">{j.name}</span> },
              {
                key: "rate",
                header: "Success",
                align: "right",
                cell: (j) => {
                  const x = rate(j.succeeded, j.failed);
                  return (
                    <span className="flex items-center justify-end gap-2">
                      <span className="tabular">{x.text}</span>
                      <StatusBadge meta={x.meta} />
                    </span>
                  );
                },
              },
              {
                key: "n",
                header: "Runs",
                align: "right",
                cell: (j) => <span className="tabular">{formatNumber(j.succeeded + j.failed)}</span>,
              },
              {
                key: "err",
                header: "Last error",
                cell: (j) => <span className="text-sm text-ink-2">{j.last_error ?? "—"}</span>,
              },
            ]}
          />
        </Panel>
      </div>

      <Panel title="Publishing queue">
        <dl className="m-0 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-ink-2">Posts with an unclear result</dt>
            <dd className="m-0 tabular font-display text-h2 font-extrabold">
              {formatNumber(h.queue.unknown_deliveries)}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-ink-2">Failed in the last 24 hours</dt>
            <dd className="m-0 tabular font-display text-h2 font-extrabold">
              {formatNumber(h.queue.failed_last_24h)}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-ink-2">Oldest waiting task</dt>
            <dd className="m-0 font-display text-h2 font-extrabold">
              {h.queue.oldest_unsent_event_at ? `${age(h.queue.oldest_unsent_event_at)}` : "None waiting"}
            </dd>
          </div>
        </dl>
      </Panel>
    </div>
  );
}
Component.displayName = "HealthPage";
