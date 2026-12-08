import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, ErrorState, ForbiddenInline } from "@/components/ui/Alert";
import { SegmentedControl } from "@/components/ui/Chip";
import { PageHeader } from "@/components/ui/PageHeader";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { Table } from "@/components/ui/Table";
import { ApiError, errorMessage, get } from "@/lib/api";
import { PLATFORM_LABEL, PLATFORMS, formatNumber } from "@/lib/format";
import type { Usage, UsageMonth } from "@/lib/live/handlers/insights";
import { BarList, Columns, Meter, Panel, StatTile, compact, money, pct } from "@/features/insights/Charts";

const PURPOSE: Record<string, string> = {
  generate: "Draft writing",
  regenerate: "New options",
  extract: "Fact extraction",
};

const monthName = (m: string) =>
  new Date(`${m}-15T12:00:00Z`).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

type DailyView = "cost" | "runs" | "renders";

export function Component() {
  const [view, setView] = useState<DailyView>("cost");
  const q = useQuery({
    queryKey: ["insights", "usage"],
    queryFn: () => get<Usage>("/insights/usage?months=6"),
  });

  if (q.isPending)
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Usage & Cost" />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  if (q.isError)
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Usage & Cost" />
        {q.error instanceof ApiError && q.error.status === 403 ? (
          <ForbiddenInline message="You don't have permission to see usage and cost." />
        ) : (
          <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        )}
      </div>
    );

  const u = q.data;
  const m = u.this_month;
  const posts = PLATFORMS.map((p) => [p, m.posts_published[p] ?? 0] as const).filter(([, n]) => n);
  const totalPosts = posts.reduce((a, [, n]) => a + n, 0);
  const today = m.days_elapsed + 1;
  const daily = u.daily.map((d) => {
    const value = view === "cost" ? d.cost : view === "runs" ? d.runs : d.renders;
    return {
      key: String(d.day),
      label: `${d.day} ${monthName(m.month).split(" ")[0]}`,
      axisLabel: String(d.day),
      value,
      valueLabel:
        view === "cost"
          ? money(value)
          : `${formatNumber(value)} ${view === "runs" ? "AI requests" : "cards"}`,
      detail: view === "cost" ? `${formatNumber(d.runs)} AI requests` : undefined,
      tick: d.day === 1 || d.day % 5 === 0,
      muted: d.day > today,
    };
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Usage & Cost"
        subtitle={`AI writing and card rendering for ${monthName(m.month)}, with estimated AI cost.`}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile
          label="AI cost this month"
          value={money(m.ai_cost)}
          sub={`Estimate · on pace for ${money(m.projected_ai_cost)}`}
        />
        <StatTile
          label="AI requests"
          value={formatNumber(m.ai_runs)}
          sub={m.ai_failed ? `${formatNumber(m.ai_failed)} failed` : "None failed"}
          tone={m.ai_failed ? "warn" : undefined}
        />
        <StatTile
          label="Tokens"
          value={compact(m.input_tokens + m.output_tokens)}
          sub={`${compact(m.input_tokens)} read · ${compact(m.output_tokens)} written`}
        />
        <StatTile
          label="Cards rendered"
          value={formatNumber(m.renders)}
          sub={
            totalPosts
              ? `${formatNumber(totalPosts)} posts published · ${posts.map(([p, n]) => `${PLATFORM_LABEL[p]} ${n}`).join(", ")}`
              : "No posts published yet this month"
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel
          title="Day by day"
          action={
            <SegmentedControl
              label="Show"
              value={view}
              onChange={setView}
              size={34}
              options={[
                { value: "cost", label: "Cost" },
                { value: "runs", label: "AI requests" },
                { value: "renders", label: "Cards" },
              ]}
            />
          }
        >
          <Columns
            data={daily}
            caption={`${view === "cost" ? "Estimated AI cost" : view === "runs" ? "AI requests" : "Cards rendered"} per day`}
            maxLabel={view === "cost" ? (x) => money(x) : undefined}
          />
        </Panel>

        <Panel title="Monthly budgets">
          {u.budgets.ai_cost ? (
            <Meter
              label="AI cost"
              usedPercent={u.budgets.ai_cost.used_percent}
              projectedPercent={u.budgets.ai_cost.projected_percent}
              usedLabel={`${money(u.budgets.ai_cost.used)} of ${money(u.budgets.ai_cost.limit, 2)} (${pct(u.budgets.ai_cost.used_percent)})`}
              projectedLabel={`Month end ≈ ${money(u.budgets.ai_cost.projected)}`}
            />
          ) : null}
          {u.budgets.renders ? (
            <Meter
              label="Cards rendered"
              usedPercent={u.budgets.renders.used_percent}
              projectedPercent={u.budgets.renders.projected_percent}
              usedLabel={`${formatNumber(u.budgets.renders.used)} of ${formatNumber(u.budgets.renders.limit)}`}
              projectedLabel={`Month end ≈ ${formatNumber(Math.round(u.budgets.renders.projected))}`}
            />
          ) : null}
          {!u.budgets.ai_cost && !u.budgets.renders && (
            <Alert tone="info" live="none" title="No budget set">
              <p className="m-0">
                Add <code>LLM_MONTHLY_BUDGET_USD</code> (and optionally <code>RENDER_MONTHLY_BUDGET</code>) to
                the backend <code>.env</code> to track spending against a monthly limit. Nothing is ever
                blocked; it's a guide.
              </p>
            </Alert>
          )}
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Where the AI cost goes" note="This month, by task.">
          <BarList
            caption="Estimated AI cost by task"
            empty="No AI requests this month."
            rows={u.by_purpose.map((p) => ({
              key: p.purpose,
              label: PURPOSE[p.purpose] ?? p.purpose,
              value: p.cost,
              valueLabel: money(p.cost),
              hint: `${formatNumber(p.runs)} req.`,
            }))}
          />
        </Panel>

        <Panel
          title="Pricing used"
          note="Costs are estimates from token counts at these prices. Set LLM_INPUT_COST_PER_MTOK and LLM_OUTPUT_COST_PER_MTOK in the backend .env to your provider's current prices; the history updates to match."
        >
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-md">
            <dt className="text-ink-2">AI writer</dt>
            <dd className="m-0 font-semibold text-ink">
              {u.model.provider === "mock"
                ? "Placeholder writer (test mode)"
                : `${u.model.provider} · ${u.model.name}`}
            </dd>
            <dt className="text-ink-2">Reading</dt>
            <dd className="m-0 tabular text-ink">
              {money(u.model.input_cost_per_mtok, 2)} per million tokens
            </dd>
            <dt className="text-ink-2">Writing</dt>
            <dd className="m-0 tabular text-ink">
              {money(u.model.output_cost_per_mtok, 2)} per million tokens
            </dd>
            <dt className="text-ink-2">Image hosting</dt>
            <dd className="m-0 text-ink">
              {!u.media_host.configured
                ? "Not set up"
                : !u.media_host.ok
                  ? `Cloudinary: ${u.media_host.problem ?? "unreachable"}`
                  : `Cloudinary ${u.media_host.plan ?? ""} plan${
                      u.media_host.credits?.used_percent != null
                        ? ` · ${pct(u.media_host.credits.used_percent)} of credits used`
                        : ""
                    }`}
            </dd>
          </dl>
        </Panel>
      </div>

      <Panel title="Last 6 months">
        <Table<UsageMonth>
          caption="Usage by month"
          rows={[...u.monthly].reverse()}
          rowKey={(r) => r.month}
          columns={[
            {
              key: "month",
              header: "Month",
              cell: (r) => <span className="font-semibold">{monthName(r.month)}</span>,
            },
            { key: "runs", header: "AI requests", align: "right", cell: (r) => formatNumber(r.ai_runs) },
            {
              key: "failed",
              header: "Failed",
              align: "right",
              cell: (r) =>
                r.ai_runs ? `${formatNumber(r.ai_failed)} (${pct((r.ai_failed / r.ai_runs) * 100)})` : "—",
            },
            {
              key: "tokens",
              header: "Tokens",
              align: "right",
              cell: (r) => compact(r.input_tokens + r.output_tokens),
            },
            { key: "cost", header: "AI cost (est.)", align: "right", cell: (r) => money(r.ai_cost) },
            { key: "renders", header: "Cards", align: "right", cell: (r) => formatNumber(r.renders) },
          ]}
        />
      </Panel>
    </div>
  );
}
Component.displayName = "UsagePage";
