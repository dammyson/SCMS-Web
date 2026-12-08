import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";
import { Alert, ErrorState, ForbiddenInline } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { Table } from "@/components/ui/Table";
import { useToast } from "@/components/ui/Toast";
import { ApiError, errorMessage, get, post } from "@/lib/api";
import { PLATFORM_LABEL, PLATFORMS, formatNumber, plural } from "@/lib/format";
import type { Analytics, AnalyticsPost } from "@/lib/live/handlers/insights";
import { useTz } from "@/lib/session";
import { fmt } from "@/lib/time";
import { BarList, Columns, Panel, StatTile, compact } from "@/features/insights/Charts";

type Metric = "engagement" | "likes" | "comments" | "shares" | "reach";
const METRIC_LABEL: Record<Metric, string> = {
  engagement: "Engagement",
  likes: "Likes",
  comments: "Comments",
  shares: "Shares",
  reach: "Reach",
};

/** Likes + comments + shares (reposts and saves count where the platform reports them). */
function value(p: AnalyticsPost, m: Metric): number | null {
  const x = p.metrics;
  const n = (k: string) => (typeof x[k] === "number" ? (x[k] as number) : null);
  if (m === "engagement") {
    const parts = [n("likes"), n("comments"), n("shares") ?? n("retweets"), n("saved")].filter(
      (v): v is number => v !== null,
    );
    return parts.length ? parts.reduce((a, b) => a + b, 0) : null;
  }
  if (m === "reach") return n("reach") ?? n("impressions");
  if (m === "shares") return n("shares") ?? n("retweets");
  return n(m);
}

function averageBy(posts: AnalyticsPost[], key: (p: AnalyticsPost) => string, m: Metric) {
  const groups = new Map<string, { sum: number; measured: number; posts: number }>();
  for (const p of posts) {
    const g = groups.get(key(p)) ?? { sum: 0, measured: 0, posts: 0 };
    g.posts += 1;
    const v = value(p, m);
    if (v !== null) {
      g.sum += v;
      g.measured += 1;
    }
    groups.set(key(p), g);
  }
  return groups;
}

export function Component() {
  const tz = useTz();
  const qc = useQueryClient();
  const toast = useToast();
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const [metric, setMetric] = useState<Metric>("engagement");
  const q = useQuery({
    queryKey: ["insights", "analytics", days],
    queryFn: () => get<Analytics>(`/insights/analytics?days=${days}`),
  });
  const refresh = useMutation({
    mutationFn: () => post<{ collected: number }>("/insights/analytics/refresh", {}),
    onSuccess: (r) => {
      toast({
        tone: r.collected ? "ok" : "info",
        title: r.collected ? "Numbers updated" : "No new numbers yet",
        body: r.collected
          ? `${plural(r.collected, "figure")} collected from the platforms.`
          : "Only posts from the last 7 days are refreshed.",
      });
      void qc.invalidateQueries({ queryKey: ["insights", "analytics"] });
    },
    onError: (e) => toast({ title: "Couldn't refresh", body: errorMessage(e), tone: "error" }),
  });

  const posts = useMemo(() => q.data?.posts ?? [], [q.data]);
  const measured = posts.filter((p) => p.measured_at);

  const header = (
    <PageHeader
      title="Analytics"
      subtitle="How your posts perform by platform, template and time of day."
      actions={
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl
            label="Period"
            value={days}
            onChange={setDays}
            options={[
              { value: "7", label: "7 days" },
              { value: "30", label: "30 days" },
              { value: "90", label: "90 days" },
            ]}
          />
          <Button variant="secondary" size={40} onClick={() => refresh.mutate()} disabled={refresh.isPending}>
            <RefreshCw
              size={16}
              aria-hidden="true"
              className={refresh.isPending ? "animate-spin" : undefined}
            />
            Refresh numbers
          </Button>
        </div>
      }
    />
  );
  if (q.isPending)
    return (
      <div className="flex flex-col gap-6">
        {header}
        <SkeletonCard />
      </div>
    );
  if (q.isError)
    return (
      <div className="flex flex-col gap-6">
        {header}
        {q.error instanceof ApiError && q.error.status === 403 ? (
          <ForbiddenInline message="You don't have permission to see analytics." />
        ) : (
          <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        )}
      </div>
    );

  const a = q.data;
  if (!posts.length)
    return (
      <div className="flex flex-col gap-6">
        {header}
        <EmptyState title={`No posts published in the last ${days} days`}>
          Once posts go out, their likes, comments, shares and reach appear here.
        </EmptyState>
      </div>
    );

  const total = (m: Metric) => measured.reduce((s, p) => s + (value(p, m) ?? 0), 0);
  const anyOf = (m: Metric) => measured.some((p) => value(p, m) !== null);
  const avg = (g: { sum: number; measured: number }) => (g.measured ? g.sum / g.measured : 0);
  const fmtAvg = (n: number) => (n >= 100 ? compact(n) : n.toFixed(n >= 10 ? 0 : 1));

  const byPlatform = averageBy(posts, (p) => p.platform, metric);
  const byTemplate = averageBy(posts, (p) => p.template, metric);
  const byHour = averageBy(posts, (p) => fmt(p.published_at, "H", tz), metric);
  const hours = Array.from({ length: 24 }, (_, h) => {
    const g = byHour.get(String(h)) ?? { sum: 0, measured: 0, posts: 0 };
    const v = avg(g);
    return {
      key: String(h),
      label: `${String(h).padStart(2, "0")}:00`,
      axisLabel: String(h),
      value: v,
      valueLabel: g.posts ? `${fmtAvg(v)} avg. ${METRIC_LABEL[metric].toLowerCase()}` : "No posts",
      detail: g.posts ? plural(g.posts, "post") : undefined,
      tick: h % 3 === 0,
    };
  });
  const best = [...hours].sort((x, y) => y.value - x.value)[0];

  const top = [...posts].sort((x, y) => (value(y, metric) ?? -1) - (value(x, metric) ?? -1)).slice(0, 15);
  const num = (p: AnalyticsPost, m: Metric) => {
    const v = value(p, m);
    return v === null ? <span className="text-muted">—</span> : formatNumber(v);
  };

  return (
    <div className="flex flex-col gap-6">
      {header}

      {!measured.length ? (
        <Alert tone="info" title="No engagement numbers yet">
          The platforms haven't been asked for numbers on these posts yet. Click <b>Refresh numbers</b> to
          fetch them now (posts from the last 7 days). They also update automatically every 30 minutes when
          the background scheduler is running.
        </Alert>
      ) : (
        a.freshness.latest_measured_at && (
          <p className="m-0 text-sm text-muted">
            Numbers as of {fmt(a.freshness.latest_measured_at, "d MMM, HH:mm", tz)}.
            {a.unavailable_metrics.length
              ? ` Some platforms don't report ${a.unavailable_metrics.join(", ")}.`
              : ""}
          </p>
        )
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatTile
          label="Posts"
          value={formatNumber(posts.length)}
          sub={PLATFORMS.map((p) => [p, posts.filter((x) => x.platform === p).length] as const)
            .filter(([, n]) => n)
            .map(([p, n]) => `${PLATFORM_LABEL[p]} ${n}`)
            .join(" · ")}
        />
        {(["likes", "comments", "shares", "reach"] as Metric[]).map((m) => (
          <StatTile
            key={m}
            label={METRIC_LABEL[m]}
            value={anyOf(m) ? compact(total(m)) : "—"}
            sub={anyOf(m) ? `Across ${plural(measured.length, "measured post")}` : "Not reported yet"}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <span className="text-md font-semibold text-ink-2">Compare by</span>
        <SegmentedControl
          label="Metric"
          value={metric}
          onChange={setMetric}
          size={34}
          options={(Object.keys(METRIC_LABEL) as Metric[]).map((m) => ({ value: m, label: METRIC_LABEL[m] }))}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="By platform" note={`Average ${METRIC_LABEL[metric].toLowerCase()} per measured post.`}>
          <BarList
            caption={`Average ${METRIC_LABEL[metric]} by platform`}
            rows={[...byPlatform.entries()]
              .map(([p, g]) => ({
                key: p,
                label: PLATFORM_LABEL[p as keyof typeof PLATFORM_LABEL] ?? p,
                value: avg(g),
                valueLabel: g.measured ? fmtAvg(avg(g)) : "—",
                hint: plural(g.posts, "post"),
              }))
              .sort((x, y) => y.value - x.value)}
          />
        </Panel>
        <Panel title="By template" note="Which card design earns the most.">
          <BarList
            caption={`Average ${METRIC_LABEL[metric]} by template`}
            rows={[...byTemplate.entries()]
              .map(([t, g]) => ({
                key: t,
                label: t,
                value: avg(g),
                valueLabel: g.measured ? fmtAvg(avg(g)) : "—",
                hint: plural(g.posts, "post"),
              }))
              .sort((x, y) => y.value - x.value)}
          />
        </Panel>
      </div>

      <Panel
        title="By time of day"
        note={
          best && best.value
            ? `Posts published around ${best.label} have done best so far. Hours are in your time zone; small samples can mislead.`
            : "Hours are in your time zone."
        }
      >
        <Columns data={hours} caption={`Average ${METRIC_LABEL[metric]} by hour published`} />
      </Panel>

      <Panel title="Top posts">
        <Table<AnalyticsPost>
          caption={`Posts ranked by ${METRIC_LABEL[metric]}`}
          rows={top}
          rowKey={(p) => p.job_id}
          columns={[
            {
              key: "post",
              header: "Post",
              cell: (p) => (
                <span className="flex min-w-0 flex-col">
                  <span className="line-clamp-2 font-semibold">{p.headline ?? "Untitled"}</span>
                  <span className="text-sm text-muted">
                    {PLATFORM_LABEL[p.platform]} · {p.account} · {p.template}
                  </span>
                </span>
              ),
            },
            {
              key: "when",
              header: "Published",
              cell: (p) => (
                <span className="tabular whitespace-nowrap">{fmt(p.published_at, "d MMM, HH:mm", tz)}</span>
              ),
            },
            { key: "likes", header: "Likes", align: "right", cell: (p) => num(p, "likes") },
            { key: "comments", header: "Comments", align: "right", cell: (p) => num(p, "comments") },
            { key: "shares", header: "Shares", align: "right", cell: (p) => num(p, "shares") },
            { key: "reach", header: "Reach", align: "right", cell: (p) => num(p, "reach") },
            {
              key: "link",
              header: "",
              srHeader: "Open post",
              cell: (p) =>
                p.remote_url ? (
                  <a
                    href={p.remote_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-teal-ink underline-offset-2 hover:underline"
                  >
                    Open <ExternalLink size={14} aria-hidden="true" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                ) : null,
            },
          ]}
        />
      </Panel>
    </div>
  );
}
Component.displayName = "AnalyticsPage";
