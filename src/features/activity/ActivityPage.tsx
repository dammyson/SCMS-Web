import { useInfiniteQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Download } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ErrorState, ForbiddenInline } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, Input, Select } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { ApiError, errorMessage, get } from "@/lib/api";
import { plural } from "@/lib/format";
import type { ActivityRow } from "@/lib/live/handlers/insights";
import { useTz } from "@/lib/session";
import { fmt } from "@/lib/time";

interface ActivityPage {
  next: string | null;
  people: { id: string; name: string }[];
  rows: ActivityRow[];
}

const ENTITY: Record<string, string> = {
  publish_job: "Post",
  story: "Story",
  draft: "Draft",
  revision: "Revision",
  asset: "Card image",
  social_account: "Account",
  source: "Source",
  source_item: "Source item",
  user: "User",
  team: "Team",
  player: "Player",
  league: "League",
  automation_rule: "Automation rule",
  template: "Template",
  brand: "Brand settings",
  claim: "Fact",
  correction: "Correction",
  oauth_session: "Sign-in",
  system: "System",
};

const RANGE = [
  { value: "1", label: "Last 24 hours" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "0", label: "All time" },
];

const entityName = (t: string) => ENTITY[t] ?? t.replace(/_/g, " ");

function itemLink(r: ActivityRow): string | null {
  if (!r.entityId) return null;
  if (r.entityType === "story") return `/stories/${r.entityId}`;
  if (r.entityType === "draft") return `/studio/${r.entityId}`;
  return null;
}

const show = (v: unknown): string =>
  v === null || v === undefined
    ? "—"
    : typeof v === "string"
      ? v
      : typeof v === "number" || typeof v === "boolean"
        ? String(v)
        : JSON.stringify(v);

const label = (k: string) => (k.charAt(0).toUpperCase() + k.slice(1)).replace(/_/g, " ");

function csv(rows: ActivityRow[], tz: string) {
  const cell = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const lines = [
    ["When", "Who", "What", "Item type", "Item id", "Details"].map(cell).join(","),
    ...rows.map((r) =>
      [
        fmt(r.at, "yyyy-MM-dd HH:mm:ss", tz),
        r.actor,
        r.action,
        entityName(r.entityType),
        r.entityId ?? "",
        Object.entries(r.summary)
          .map(([k, v]) => `${k}=${show(v)}`)
          .join("; "),
      ]
        .map(cell)
        .join(","),
    ),
  ];
  const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `activity-${fmt(new Date(), "yyyy-MM-dd", tz)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function Component() {
  const tz = useTz();
  const [entity, setEntity] = useState("");
  const [actor, setActor] = useState("");
  const [days, setDays] = useState("7");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<Set<string>>(new Set());

  const q = useInfiniteQuery({
    queryKey: ["insights", "activity", entity, actor, days],
    initialPageParam: "",
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams({ days });
      if (pageParam) p.set("cursor", pageParam);
      if (entity) p.set("entity_type", entity);
      if (actor) p.set("actor_id", actor);
      return get<ActivityPage>(`/insights/activity?${p.toString()}`);
    },
    getNextPageParam: (last) => last.next ?? undefined,
  });

  const people = q.data?.pages[0]?.people ?? [];
  const all = useMemo(() => q.data?.pages.flatMap((p) => p.rows) ?? [], [q.data]);
  const rows = useMemo(() => {
    const s = search.trim().toLowerCase();
    if (!s) return all;
    return all.filter((r) =>
      [r.actor, r.action, entityName(r.entityType), ...Object.values(r.summary).map(show)]
        .join(" ")
        .toLowerCase()
        .includes(s),
    );
  }, [all, search]);

  const toggle = (id: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const forbidden = q.error instanceof ApiError && q.error.status === 403;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Activity Log"
        subtitle="Who did what, and when: sign-ins, edits, approvals, posts and settings changes."
        actions={
          <Button variant="secondary" size={40} onClick={() => csv(rows, tz)} disabled={!rows.length}>
            <Download size={16} aria-hidden="true" />
            Export CSV
          </Button>
        }
      />

      {forbidden ? (
        <ForbiddenInline message="Only admins can see the activity log." />
      ) : (
        <>
          <Card radius="card" padding="p-4" as="div">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Period">
                {(c) => (
                  <Select {...c} value={days} onChange={(e) => setDays(e.target.value)}>
                    {RANGE.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Item type">
                {(c) => (
                  <Select {...c} value={entity} onChange={(e) => setEntity(e.target.value)}>
                    <option value="">Everything</option>
                    {Object.entries(ENTITY)
                      .sort((a, b) => a[1].localeCompare(b[1]))
                      .map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                  </Select>
                )}
              </Field>
              <Field label="Person">
                {(c) => (
                  <Select {...c} value={actor} onChange={(e) => setActor(e.target.value)}>
                    <option value="">Everyone</option>
                    {people.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Search loaded entries">
                {(c) => (
                  <Input
                    {...c}
                    type="search"
                    value={search}
                    placeholder="Name, action or detail"
                    onChange={(e) => setSearch(e.target.value)}
                  />
                )}
              </Field>
            </div>
          </Card>

          {q.isPending ? (
            <SkeletonCard />
          ) : q.isError ? (
            <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
          ) : !rows.length ? (
            <EmptyState title={search ? "Nothing matches your search" : "No activity in this period"}>
              {search
                ? "Search only looks through the entries loaded so far. Load more or widen the period."
                : "Try a longer period or clear the filters."}
            </EmptyState>
          ) : (
            <Card radius="card" padding="p-0" as="div" className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-md">
                <caption className="sr-only">Activity log, newest first</caption>
                <thead>
                  <tr className="border-b border-line-soft text-sm text-ink-2">
                    <th scope="col" className="w-10 px-3 py-2.5">
                      <span className="sr-only">Details</span>
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">
                      When
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">
                      Who
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">
                      What
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">
                      Item
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const details = Object.entries(r.summary);
                    const isOpen = open.has(r.id);
                    const href = itemLink(r);
                    return (
                      <Fragment key={r.id}>
                        <tr className="border-b border-line-soft align-top last:border-0">
                          <td className="px-3 py-2.5">
                            {details.length > 0 ? (
                              <button
                                type="button"
                                onClick={() => toggle(r.id)}
                                aria-expanded={isOpen}
                                aria-controls={`act-${r.id}`}
                                className="grid size-7 place-items-center rounded-[6px] text-ink-2 hover:bg-surface-2"
                              >
                                {isOpen ? (
                                  <ChevronDown size={16} aria-hidden="true" />
                                ) : (
                                  <ChevronRight size={16} aria-hidden="true" />
                                )}
                                <span className="sr-only">{isOpen ? "Hide details" : "Show details"}</span>
                              </button>
                            ) : (
                              <span className="block size-7" aria-hidden="true" />
                            )}
                          </td>
                          <td className="tabular whitespace-nowrap px-3 py-2.5 text-ink-2">
                            <time dateTime={r.at}>{fmt(r.at, "d MMM, HH:mm", tz)}</time>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-semibold">{r.actor}</td>
                          <td className="px-3 py-2.5">{r.action}</td>
                          <td className="px-3 py-2.5 text-ink-2">
                            {href ? (
                              <Link
                                to={href}
                                className="font-semibold text-teal-ink underline-offset-2 hover:underline"
                              >
                                {entityName(r.entityType)}
                              </Link>
                            ) : (
                              entityName(r.entityType)
                            )}
                          </td>
                        </tr>
                        {isOpen && (
                          <tr id={`act-${r.id}`} className="border-b border-line-soft bg-surface-2">
                            <td />
                            <td colSpan={4} className="px-3 py-3">
                              <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
                                {details.map(([k, v]) => (
                                  <Fragment key={k}>
                                    <dt className="text-ink-2">{label(k)}</dt>
                                    <dd className="m-0 break-all text-ink">{show(v)}</dd>
                                  </Fragment>
                                ))}
                                {r.entityId && (
                                  <>
                                    <dt className="text-ink-2">Item id</dt>
                                    <dd className="m-0 font-mono text-ink">{r.entityId}</dd>
                                  </>
                                )}
                              </dl>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </Card>
          )}

          {!q.isPending && !q.isError && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
              <span>
                Showing {plural(rows.length, "entry", "entries")}
                {search ? ` of ${all.length} loaded` : ""}
              </span>
              {q.hasNextPage && (
                <Button
                  variant="secondary"
                  size={40}
                  onClick={() => void q.fetchNextPage()}
                  disabled={q.isFetchingNextPage}
                >
                  {q.isFetchingNextPage ? "Loading…" : "Load more"}
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
Component.displayName = "ActivityPage";
