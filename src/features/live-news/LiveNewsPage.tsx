import * as Menu from "@radix-ui/react-dropdown-menu";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ArrowUpDown, ExternalLink, Lock, Search, UserPlus, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Alert, ErrorState, ForbiddenInline } from "@/components/ui/Alert";
import { Button, buttonClass } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { ChipSelect } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tag } from "@/components/ui/Tag";
import { Time } from "@/components/ui/Time";
import { useToast } from "@/components/ui/Toast";
import { ApiError, errorMessage, get, post, qs } from "@/lib/api";
import { nowIso } from "@/lib/clock";
import { cx } from "@/lib/format";
import { useCan, useTz, useUser } from "@/lib/session";
import { timeWithZone } from "@/lib/time";
import type { Story } from "@/types/domain";
import type { ItemRow, ItemsResponse } from "./api";

// Opens on everything from the last day.
const DEFAULTS: Record<string, string> = { freshness: "24h" };
const FILTER_KEYS = ["q", "league", "freshness", "tier", "lang", "status", "assignee"] as const;
const STATUS_OPTIONS = [
  { value: "new", label: "New" },
  { value: "developing", label: "Developing" },
  { value: "conflicting", label: "Conflicting" },
  { value: "in_story", label: "In story" },
  { value: "dismissed", label: "Dismissed" },
];
const LANG_LABEL: Record<string, string> = { en: "English", es: "Spanish", fr: "French", pt: "Portuguese" };

function primaryAction(it: ItemRow): { label: string; kind: "create" | "compare" | "open" | "restore" } {
  if (it.status === "dismissed") return { label: "Restore", kind: "restore" };
  if (it.status === "conflicting") return { label: "Compare", kind: "compare" };
  if (it.storyId) return { label: "Open story", kind: "open" };
  return { label: "Create story", kind: "create" };
}

export function Component() {
  const [sp, setSp] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const tz = useTz();
  const me = useUser();
  const canEdit = useCan("content.edit");
  const [asOf, setAsOf] = useState(() => nowIso());
  const [selected, setSelected] = useState<string[]>([]);
  const [actionError, setActionError] = useState<unknown>(null);
  const [kw, setKw] = useState(sp.get("q") ?? "");

  // First visit: apply the default view, kept in the URL.
  useEffect(() => {
    if ([...sp.keys()].length === 0) setSp(DEFAULTS, { replace: true });
  }, [sp, setSp]);

  // Debounce keyword into the URL.
  useEffect(() => {
    const t = setTimeout(() => {
      if ((sp.get("q") ?? "") !== kw) update({ q: kw || undefined });
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kw]);

  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, sp.get(k) ?? undefined]));
  const sort = sp.get("sort") ?? "received:desc";
  const page = Number(sp.get("page") ?? 1);
  const list = (k: string) => (sp.get(k) ? sp.get(k)!.split(",") : []);

  const update = (patch: Record<string, string | undefined>, keepPage = false) => {
    const next = new URLSearchParams(sp);
    next.delete("f");
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!keepPage) next.delete("page");
    if ([...next.keys()].length === 0) next.set("f", "all"); // explicit "no filters"
    setSp(next, { replace: true });
  };

  const key = ["items", filters, sort, page, asOf] as const;
  const q = useQuery({
    queryKey: key,
    queryFn: () => get<ItemsResponse>(`/items${qs({ ...filters, sort, page, asOf })}`),
    refetchInterval: 15_000,
    placeholderData: keepPreviousData,
  });
  const d = q.data;

  const invalidate = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["items"] }),
      qc.invalidateQueries({ queryKey: ["nav-counts"] }),
    ]);

  const showNew = async () => {
    setAsOf(nowIso());
    await post("/items/seen").catch(() => undefined);
    void qc.invalidateQueries({ queryKey: ["nav-counts"] });
  };

  const createStory = useMutation({
    mutationFn: (itemIds: string[]) => post<Story>("/stories", { itemIds }),
    onSuccess: async (s) => {
      await invalidate();
      navigate(`/stories/${s.id}`);
    },
    onError: setActionError,
  });
  const merge = useMutation({
    mutationFn: (itemIds: string[]) => post("/items/merge", { itemIds }),
    onSuccess: async () => {
      setSelected([]);
      await invalidate();
      toast({ title: "Items merged into one cluster" });
    },
    onError: setActionError,
  });
  const op = useMutation({
    mutationFn: ({
      id,
      op,
      userId,
    }: {
      id: string;
      op: "dismiss" | "restore" | "assign";
      userId?: string | null;
    }) => post(`/items/${id}/${op}`, op === "assign" ? { userId } : undefined),
    onSuccess: async (_r, v) => {
      await invalidate();
      if (v.op === "dismiss")
        toast({
          title: "Item dismissed",
          action: { label: "Undo", onClick: () => op.mutate({ id: v.id, op: "restore" }) },
        });
      if (v.op === "assign") toast({ title: v.userId ? "Item assigned" : "Assignment cleared" });
    },
    onError: setActionError,
  });

  const run = (it: ItemRow) => {
    const a = primaryAction(it);
    setActionError(null);
    if (a.kind === "restore") op.mutate({ id: it.id, op: "restore" });
    else if ((a.kind === "open" || a.kind === "compare") && it.storyId) navigate(`/stories/${it.storyId}`);
    else createStory.mutate([it.id]);
  };

  const rows = useMemo(() => d?.items ?? [], [d]);
  const pageIds = rows.map((r) => r.id);
  const allOn = pageIds.length > 0 && pageIds.every((id) => selected.includes(id));
  const someOn = !allOn && pageIds.some((id) => selected.includes(id));
  const pageCount = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;
  const [sortField, sortDir] = sort.split(":") as ["received" | "published", "asc" | "desc"];
  const setSort = (f: "received" | "published") =>
    update({ sort: `${f}:${sortField === f && sortDir === "desc" ? "asc" : "desc"}` }, true);
  const filtersActive = FILTER_KEYS.some((k) => sp.get(k));
  const assignees = [
    { value: "me", label: "Assigned to me" },
    { value: "unassigned", label: "Unassigned" },
    ...(d?.facets.assignees.filter((a) => a.id !== me.id).map((a) => ({ value: a.id, label: a.name })) ?? []),
  ];

  return (
    <div className="flex flex-col gap-[18px]">
      <PageHeader
        title="Live News"
        subtitle={`Incoming items from ${d?.sourceCount ?? 14} authorized sources · grouped into duplicate clusters`}
        actions={
          canEdit && (
            <div className={cx("flex flex-wrap gap-2", selected.length === 0 && "max-md:hidden")}>
              <Button
                size={44}
                disabled={selected.length < 2}
                disabledReason="Select two or more items to merge"
                loading={merge.isPending}
                onClick={() => merge.mutate(selected)}
              >
                Merge selected
              </Button>
              <Button
                variant="primary"
                size={44}
                disabled={selected.length === 0}
                disabledReason="Select items first"
                loading={createStory.isPending}
                onClick={() => createStory.mutate(selected)}
              >
                Create story from {selected.length || ""} selected
              </Button>
            </div>
          )
        }
      />

      <div aria-live="polite" className="empty:hidden">
        {!!d?.newCount && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-teal-border bg-teal-tint px-3.5 py-2.5 text-teal-ink"
          >
            <span className="flex items-center gap-2.5 font-semibold">
              <ArrowDown size={16} aria-hidden="true" />
              {d.newCount} new {d.newCount === 1 ? "item" : "items"} arrived · your selection is kept
            </span>
            <Button variant="primary" size={36} onClick={showNew}>
              Show new items
            </Button>
          </div>
        )}
      </div>

      {d?.failingSources.map((s) => (
        <Alert key={s.id} tone="warn" live="none" title={`${s.name} isn’t responding.`}>
          {s.lastError ? `${s.lastError}. ` : ""}Its items may be missing below
          {s.lastSuccessAt ? ` — last good fetch ${timeWithZone(s.lastSuccessAt, tz)}` : ""}. This is not the
          same as no news.
        </Alert>
      ))}

      <div role="group" aria-label="Filters" className="flex flex-wrap items-center gap-2">
        <label className="flex h-10 max-w-[320px] flex-[1_1_240px] items-center max-md:max-w-none max-md:basis-full gap-2 rounded-button border border-line-input bg-surface px-3 text-muted focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-teal-action">
          <Search size={15} aria-hidden="true" />
          <span className="sr-only">Filter by keyword</span>
          <input
            type="search"
            value={kw}
            onChange={(e) => setKw(e.target.value)}
            placeholder="Keyword"
            className="min-w-0 flex-1 border-0 bg-transparent text-base text-ink outline-none focus-visible:outline-none"
          />
        </label>
        <div className="flex gap-2 max-md:-mx-4 max-md:w-[calc(100%+32px)] max-md:overflow-x-auto max-md:px-4 max-md:pb-1 md:contents">
          <ChipSelect
            label="League"
            value={list("league")}
            onChange={(v) => update({ league: v.join(",") })}
            options={(d?.facets.leagues ?? (DEFAULTS.league ? [DEFAULTS.league] : [])).map((l) => ({
              value: l,
              label: l,
            }))}
          />
          <ChipSelect
            label="Freshness"
            single
            value={list("freshness")}
            onChange={(v) => update({ freshness: v[0] })}
            options={[
              { value: "1h", label: "Last 1 h" },
              { value: "2h", label: "Last 2 h" },
              { value: "6h", label: "Last 6 h" },
              { value: "24h", label: "Last 24 h" },
            ]}
          />
          <ChipSelect
            label="Source tier"
            value={list("tier")}
            onChange={(v) => update({ tier: v.join(",") })}
            options={[
              { value: "1", label: "Tier 1 · official & structured" },
              { value: "2", label: "Tier 2 · agencies" },
              { value: "3", label: "Tier 3 · reference" },
            ]}
          />
          <ChipSelect
            label="Language"
            value={list("lang")}
            onChange={(v) => update({ lang: v.join(",") })}
            options={(d?.facets.languages ?? ["en"]).map((l) => ({ value: l, label: LANG_LABEL[l] ?? l }))}
          />
          <ChipSelect
            label="Status"
            emptyLabel="Status: Open"
            value={list("status")}
            onChange={(v) => update({ status: v.join(",") })}
            options={STATUS_OPTIONS}
          />
          <ChipSelect
            label="Assignee"
            value={list("assignee")}
            onChange={(v) => update({ assignee: v.join(",") })}
            options={assignees}
          />
        </div>
        {filtersActive && (
          <button
            type="button"
            onClick={() => {
              setKw("");
              setSp({ f: "all" }, { replace: true });
            }}
            className="relative h-10 px-2.5 text-md font-semibold text-teal-ink after:absolute after:-inset-y-0.5 after:inset-x-0 after:content-[''] hover:underline"
          >
            Clear filters
          </button>
        )}
      </div>

      {!!actionError &&
        (actionError instanceof ApiError && actionError.isForbidden ? (
          <ForbiddenInline message={actionError.message} />
        ) : (
          <Alert tone="danger" live="alert">
            {errorMessage(actionError)}
          </Alert>
        ))}

      {q.isPending ? (
        <div className="flex flex-col gap-2">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : q.isError || !d ? (
        <ErrorState
          message="Live News didn't load. Sources keep ingesting in the background."
          onRetry={() => void q.refetch()}
        />
      ) : (
        <div className="rounded-panel border border-line bg-surface">
          {rows.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title={filtersActive ? "No items match these filters" : "No items yet"}
                action={
                  filtersActive ? (
                    <Button size={36} onClick={() => setSp({ f: "all" }, { replace: true })}>
                      Clear filters
                    </Button>
                  ) : undefined
                }
              >
                {d.failingSources.length
                  ? `${d.failingSources.map((s) => s.name).join(", ")} ${d.failingSources.length === 1 ? "is" : "are"} failing, so some items may be missing. Widen freshness or check Sources.`
                  : "Sources synced in the last few minutes. Widen freshness or clear filters."}
              </EmptyState>
            </div>
          ) : (
            <>
              {/* Table ≥ 768 px */}
              <div className="overflow-x-auto max-md:hidden">
                <table className="w-full min-w-[980px] border-collapse text-base">
                  <caption className="sr-only">
                    Incoming news items, {sortField === "received" ? "by received time" : "by published time"}
                  </caption>
                  <thead>
                    <tr className="text-left text-sm uppercase tracking-[0.06em] text-muted">
                      <th scope="col" className="w-7 py-3 pl-4 pr-2 font-semibold">
                        {canEdit && (
                          <Checkbox
                            ariaLabel={allOn ? "Deselect all on this page" : "Select all on this page"}
                            checked={allOn ? true : someOn ? "indeterminate" : false}
                            onCheckedChange={() =>
                              setSelected(
                                allOn
                                  ? selected.filter((id) => !pageIds.includes(id))
                                  : [...new Set([...selected, ...pageIds])],
                              )
                            }
                          />
                        )}
                      </th>
                      <th scope="col" className="px-2 py-3 font-semibold">
                        Headline · source
                      </th>
                      <th
                        scope="col"
                        aria-sort={sortDir === "asc" ? "ascending" : "descending"}
                        className="whitespace-nowrap px-2 py-3 font-semibold"
                      >
                        <span className="flex items-center gap-2">
                          <SortButton
                            label="Received"
                            active={sortField === "received"}
                            dir={sortDir}
                            onClick={() => setSort("received")}
                          />
                          <SortButton
                            label="Pub."
                            srLabel="Published"
                            active={sortField === "published"}
                            dir={sortDir}
                            onClick={() => setSort("published")}
                          />
                        </span>
                      </th>
                      <th scope="col" className="px-2 py-3 font-semibold">
                        Cluster
                      </th>
                      <th scope="col" className="px-2 py-3 font-semibold">
                        Evidence
                      </th>
                      <th scope="col" className="px-2 py-3 font-semibold">
                        Status
                      </th>
                      <th scope="col" className="py-3 pl-2 pr-4 text-right font-semibold">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((it) => {
                      const on = selected.includes(it.id);
                      const a = primaryAction(it);
                      return (
                        <tr
                          key={it.id}
                          className={cx(
                            "border-t border-line-soft align-top",
                            on && "bg-row-selected shadow-[inset_4px_0_0_var(--teal-action)]",
                          )}
                        >
                          <td className="py-3.5 pl-4 pr-2">
                            {canEdit && (
                              <Checkbox
                                ariaLabel={`Select “${it.headline}”`}
                                checked={on}
                                onCheckedChange={(v) =>
                                  setSelected(v ? [...selected, it.id] : selected.filter((x) => x !== it.id))
                                }
                              />
                            )}
                          </td>
                          <td className="px-2 py-3.5">
                            <ItemHeadline it={it} />
                          </td>
                          <td className="whitespace-nowrap px-2 py-3.5">
                            <span className="flex flex-col gap-[3px]">
                              <Time at={it.receivedAt} className="font-semibold" />
                              <span className="text-sm text-muted">
                                pub. <Time at={it.publishedAt} />
                              </span>
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-2 py-3.5 text-md">{it.clusterLabel}</td>
                          <td className="tabular whitespace-nowrap px-2 py-3.5 text-md">
                            {it.evidenceLabel}
                          </td>
                          <td className="px-2 py-3.5">
                            <StatusBadge domain="item" status={it.status} />
                            {it.assigneeName && (
                              <span className="mt-1 block text-sm text-muted">{it.assigneeName}</span>
                            )}
                          </td>
                          <td className="py-2.5 pl-2 pr-4">
                            <RowActions
                              it={it}
                              action={a}
                              canEdit={canEdit}
                              onRun={() => run(it)}
                              onOp={op.mutate}
                              assignees={d.facets.assignees}
                              meId={me.id}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {/* Cards < 768 px */}
              <ul className="m-0 flex list-none flex-col p-0 md:hidden">
                {rows.map((it) => {
                  const on = selected.includes(it.id);
                  const a = primaryAction(it);
                  return (
                    <li
                      key={it.id}
                      className={cx(
                        "flex flex-col gap-2.5 border-t border-line-soft p-4 first:border-t-0",
                        on && "bg-row-selected shadow-[inset_4px_0_0_var(--teal-action)]",
                      )}
                    >
                      <div className="flex items-start gap-3">
                        {canEdit && (
                          <span className="pt-0.5">
                            <Checkbox
                              ariaLabel={`Select “${it.headline}”`}
                              checked={on}
                              onCheckedChange={(v) =>
                                setSelected(v ? [...selected, it.id] : selected.filter((x) => x !== it.id))
                              }
                            />
                          </span>
                        )}
                        <ItemHeadline it={it} />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                        <StatusBadge domain="item" status={it.status} />
                        <span>
                          Received <Time at={it.receivedAt} className="font-semibold text-ink" />
                        </span>
                        <span>{it.clusterLabel}</span>
                        <span>{it.evidenceLabel}</span>
                      </div>
                      <RowActions
                        it={it}
                        action={a}
                        canEdit={canEdit}
                        onRun={() => run(it)}
                        onOp={op.mutate}
                        assignees={d.facets.assignees}
                        meId={me.id}
                      />
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft px-4 py-3 text-md text-muted">
            <span>
              Showing {rows.length ? (page - 1) * d.pageSize + 1 : 0}–{(page - 1) * d.pageSize + rows.length}{" "}
              of {d.total} clusters ({d.totalItems} items)
              {selected.length > 0 && ` · ${selected.length} selected`}
            </span>
            <Pagination
              page={page}
              pageCount={pageCount}
              onPage={(p) => update({ page: p > 1 ? String(p) : undefined }, true)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
Component.displayName = "LiveNewsPage";

function SortButton({
  label,
  srLabel,
  active,
  dir,
  onClick,
}: {
  label: string;
  srLabel?: string;
  active: boolean;
  dir: "asc" | "desc";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "relative inline-flex items-center gap-1 uppercase tracking-[0.06em] after:absolute after:-inset-3 after:content-[''] hover:text-ink",
        active ? "text-ink-2" : "font-medium text-muted",
      )}
    >
      <span className="sr-only">Sort by </span>
      {label}
      {srLabel && <span className="sr-only"> ({srLabel.toLowerCase()})</span>}
      <span className="sr-only">
        {" "}
        time{active ? (dir === "desc" ? ", newest first" : ", oldest first") : ""}
      </span>
      {active ? (
        dir === "desc" ? (
          <ArrowDown size={13} aria-hidden="true" />
        ) : (
          <ArrowUp size={13} aria-hidden="true" />
        )
      ) : (
        <ArrowUpDown size={13} aria-hidden="true" />
      )}
    </button>
  );
}

function ItemHeadline({ it }: { it: ItemRow }) {
  return (
    <div className="flex min-w-0 flex-col gap-[5px]">
      <span className="font-semibold leading-[1.35]">{it.headline}</span>
      <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <span>{it.sourceName}</span>
        <Tag>Tier {it.tier}</Tag>
        {it.league && <span>{it.league}</span>}
        {it.restricted && (
          <span className="inline-flex items-center gap-1 rounded-tag bg-warn-bg px-1.5 py-px font-semibold text-warn-fg">
            <Lock size={11} strokeWidth={2.4} aria-hidden="true" />
            Metadata only · text reuse blocked
          </span>
        )}
      </span>
    </div>
  );
}

const iconBtn =
  "relative flex h-9 w-9 items-center justify-center rounded-input text-ink-2 after:absolute after:-inset-1 after:content-[''] hover:bg-surface-2";

function RowActions({
  it,
  action,
  canEdit,
  onRun,
  onOp,
  assignees,
  meId,
}: {
  it: ItemRow;
  action: { label: string };
  canEdit: boolean;
  onRun: () => void;
  onOp: (v: { id: string; op: "dismiss" | "restore" | "assign"; userId?: string | null }) => void;
  assignees: Array<{ id: string; name: string }>;
  meId: string;
}) {
  return (
    <div className="flex items-center justify-end gap-1 max-md:justify-start">
      <a
        href={it.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open source link for “${it.headline}” (new tab)`}
        className={iconBtn}
      >
        <ExternalLink size={16} aria-hidden="true" />
      </a>
      {canEdit && (
        <>
          <Menu.Root>
            <Menu.Trigger aria-label={`Assign “${it.headline}”`} className={iconBtn}>
              <UserPlus size={16} aria-hidden="true" />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Content
                align="end"
                sideOffset={4}
                className="z-50 min-w-[200px] rounded-card border border-line bg-surface p-1.5 shadow-drawer"
              >
                <Menu.Label className="px-3 py-1 text-sm text-muted">Assign to</Menu.Label>
                {[{ id: meId, name: "Me" }, ...assignees.filter((a) => a.id !== meId)].map((a) => (
                  <Menu.Item
                    key={a.id}
                    onSelect={() => onOp({ id: it.id, op: "assign", userId: a.id })}
                    className="flex min-h-[40px] cursor-pointer items-center justify-between rounded-input px-3 text-base outline-none data-[highlighted]:bg-surface-2"
                  >
                    {a.name}
                    {it.assigneeId === a.id && <span className="text-sm text-muted">current</span>}
                  </Menu.Item>
                ))}
                {it.assigneeId && (
                  <Menu.Item
                    onSelect={() => onOp({ id: it.id, op: "assign", userId: null })}
                    className="flex min-h-[40px] cursor-pointer items-center rounded-input px-3 text-base text-danger-fg outline-none data-[highlighted]:bg-surface-2"
                  >
                    Clear assignment
                  </Menu.Item>
                )}
              </Menu.Content>
            </Menu.Portal>
          </Menu.Root>
          {it.status === "dismissed" ? (
            <span aria-hidden="true" className="w-9" />
          ) : (
            <button
              type="button"
              aria-label={`Dismiss “${it.headline}”`}
              onClick={() => onOp({ id: it.id, op: "dismiss" })}
              className={iconBtn}
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
          <button type="button" onClick={onRun} className={buttonClass("secondary", 36, "whitespace-nowrap")}>
            {action.label}
            <span className="sr-only"> for “{it.headline}”</span>
          </button>
        </>
      )}
    </div>
  );
}
