import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ErrorState } from "@/components/ui/Alert";
import { Button, ButtonLink } from "@/components/ui/Button";
import { FilterChip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { MobileBand } from "@/components/ui/MobileBand";
import { PageHeader } from "@/components/ui/PageHeader";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { sortRows, Table, type SortState } from "@/components/ui/Table";
import { Time } from "@/components/ui/Time";
import { get } from "@/lib/api";
import { CATEGORY_LABEL } from "@/lib/format";
import type { StoryStatus } from "@/types/domain";
import { confidenceLabel, type StoryListItem } from "./api";
import { BulkPostsDialog, RoundupDialog } from "./BulkActions";
import { useCan } from "@/lib/session";

const STATUSES: Array<StoryStatus | "open"> = [
  "open",
  "new",
  "researching",
  "verified",
  "disputed",
  "rejected",
];
const LABEL: Record<StoryStatus | "open", string> = {
  open: "Open",
  new: "New",
  researching: "Researching",
  verified: "Verified",
  disputed: "Disputed",
  rejected: "Rejected",
};

export function Component() {
  const [sp, setSp] = useSearchParams();
  const navigate = useNavigate();
  const status = (sp.get("status") ?? "open") as StoryStatus | "open";
  const [kw, setKw] = useState("");
  const [sort, setSort] = useState<SortState>({ key: "created", dir: "desc" });
  const [selected, setSelected] = useState<string[]>([]);
  const [dialog, setDialog] = useState<"roundup" | "each" | null>(null);
  const canDraft = useCan("content.edit");
  const q = useQuery({ queryKey: ["stories"], queryFn: () => get<{ items: StoryListItem[] }>("/stories") });

  const rows = useMemo(() => {
    const all = q.data?.items ?? [];
    const f = all
      .filter((s) => (status === "open" ? s.status !== "rejected" : s.status === status))
      .filter((s) => !kw || `${s.title} ${s.id} ${s.league}`.toLowerCase().includes(kw.toLowerCase()));
    return sortRows(f, sort, (s, k) =>
      k === "created" ? s.createdAt : k === "confidence" ? s.confidence : s.title,
    );
  }, [q.data, status, kw, sort]);
  const picked = useMemo(
    () =>
      (q.data?.items ?? []).filter((s) => selected.includes(s.id)).map((s) => ({ id: s.id, title: s.title })),
    [q.data, selected],
  );
  const counts = useMemo(
    () =>
      Object.fromEntries(
        STATUSES.map((st) => [
          st,
          (q.data?.items ?? []).filter((s) => (st === "open" ? s.status !== "rejected" : s.status === st))
            .length,
        ]),
      ),
    [q.data],
  );

  const chips = (dark?: boolean) =>
    STATUSES.map((st) => (
      <FilterChip
        key={st}
        dark={dark}
        size={dark ? 36 : 38}
        pressed={status === st}
        onPressedChange={() => setSp(st === "open" ? {} : { status: st }, { replace: true })}
        count={counts[st]}
      >
        {LABEL[st]}
      </FilterChip>
    ));

  return (
    <div className="flex flex-col gap-5">
      <MobileBand>
        <h1 className="m-0 font-display text-[28px] font-extrabold">
          Stories <span className="text-teal-brand">{counts.open ?? ""}</span>
        </h1>
        <div
          role="group"
          aria-label="Filter by status"
          className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1"
        >
          {chips(true)}
        </div>
      </MobileBand>
      <div className="max-md:hidden">
        <PageHeader
          title="Stories"
          subtitle="Clusters of items about one event, with their facts and evidence"
          actions={
            <ButtonLink to="/news" variant="secondary" size={44}>
              Open Live News
            </ButtonLink>
          }
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1.5 max-md:hidden">
          {chips()}
        </div>
        <label className="ml-auto flex h-10 w-full max-w-[320px] items-center gap-2 rounded-button border border-line-input bg-surface px-3 text-muted focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-teal-action max-md:ml-0 max-md:max-w-none">
          <Search size={15} aria-hidden="true" />
          <span className="sr-only">Search stories</span>
          <input
            type="search"
            value={kw}
            onChange={(e) => setKw(e.target.value)}
            placeholder="Search stories"
            className="min-w-0 flex-1 border-0 bg-transparent text-base text-ink outline-none focus-visible:outline-none"
          />
        </label>
      </div>

      {canDraft && picked.length > 0 && (
        <div
          role="region"
          aria-label="Selected stories"
          className="sticky top-2 z-10 flex flex-wrap items-center gap-2.5 rounded-card border border-teal-action bg-teal-tint px-4 py-2.5 max-md:hidden"
        >
          <span className="text-md font-semibold">{picked.length} selected</span>
          <Button size={36} variant="primary" onClick={() => setDialog("each")}>
            Make a post for each
          </Button>
          <Button
            size={36}
            onClick={() => setDialog("roundup")}
            disabled={picked.length < 2}
            title={picked.length < 2 ? "Pick at least two games" : undefined}
          >
            Make one roundup post
          </Button>
          <Button size={36} variant="ghost" className="ml-auto" onClick={() => setSelected([])}>
            Clear
          </Button>
        </div>
      )}
      <RoundupDialog
        open={dialog === "roundup"}
        onOpenChange={(o) => setDialog(o ? "roundup" : null)}
        stories={picked}
      />
      <BulkPostsDialog
        open={dialog === "each"}
        onOpenChange={(o) => {
          setDialog(o ? "each" : null);
          if (!o) setSelected([]);
        }}
        stories={picked}
      />

      {q.isPending ? (
        <SkeletonCard lines={4} />
      ) : q.isError ? (
        <ErrorState onRetry={() => void q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title={`No ${status === "open" ? "open" : LABEL[status].toLowerCase()} stories`}>
          New stories are created from Live News items.
        </EmptyState>
      ) : (
        <>
          <div className="rounded-panel border border-line bg-surface max-md:hidden">
            <Table
              caption="Stories"
              rows={rows}
              rowKey={(s) => s.id}
              rowLabel={(s) => `${s.title}, ${LABEL[s.status]}`}
              selection={canDraft ? selected : undefined}
              onSelectionChange={canDraft ? setSelected : undefined}
              onRowOpen={(s) => navigate(`/stories/${s.id}`)}
              sort={sort}
              onSort={setSort}
              columns={[
                {
                  key: "title",
                  header: "Story",
                  sortable: true,
                  cell: (s) => (
                    <span className="flex flex-col gap-1">
                      <Link to={`/stories/${s.id}`} className="font-semibold text-ink">
                        {s.title}
                      </Link>
                      <span className="text-sm text-muted">
                        {s.id} · {s.league} · {CATEGORY_LABEL[s.category]}
                      </span>
                    </span>
                  ),
                },
                {
                  key: "status",
                  header: "Status",
                  cell: (s) =>
                    s.isRumor ? (
                      <StatusBadge meta={{ label: "Rumor", tone: "warn", dot: "rsquare" }} />
                    ) : (
                      <StatusBadge domain="story" status={s.status} />
                    ),
                },
                {
                  key: "facts",
                  header: "Facts",
                  cell: (s) => (
                    <span className="tabular text-md">
                      {s.claims.filter((c) => c.state === "verified").length} of {s.claims.length} verified
                    </span>
                  ),
                },
                {
                  key: "confidence",
                  header: "Confidence",
                  sortable: true,
                  cell: (s) => (
                    <span className="tabular text-md">
                      {confidenceLabel(s.confidence)} · {Math.round(s.confidence * 100)}%
                    </span>
                  ),
                },
                {
                  key: "assignee",
                  header: "Assignee",
                  cell: (s) => <span className="text-md">{s.assigneeName ?? "—"}</span>,
                },
                {
                  key: "created",
                  header: "Created",
                  sortable: true,
                  cell: (s) => <Time at={s.createdAt} className="text-md" />,
                },
                {
                  key: "draft",
                  header: "Draft",
                  cell: (s) =>
                    s.draftId ? (
                      <Link to={`/studio/${s.draftId}`} className="text-md font-semibold">
                        Open draft<span className="sr-only"> for {s.title}</span>
                      </Link>
                    ) : (
                      <span className="text-md text-muted">None</span>
                    ),
                },
              ]}
            />
          </div>
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0 md:hidden">
            {rows.map((s) => (
              <li key={s.id}>
                <Link
                  to={`/stories/${s.id}`}
                  className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3.5 text-ink no-underline hover:text-ink hover:no-underline"
                >
                  <span className="flex justify-between text-sm">
                    <span className="font-bold text-ink-2">
                      {CATEGORY_LABEL[s.category]} · {s.league}
                    </span>
                    <Time at={s.createdAt} className="text-muted" />
                  </span>
                  <span className="text-lg font-bold leading-[1.35]">{s.title}</span>
                  <span className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
                    <StatusBadge domain="story" status={s.status} />
                    {s.claims.filter((c) => c.state === "verified").length} of {s.claims.length} facts
                    verified
                    {s.assigneeName ? ` · ${s.assigneeName}` : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
Component.displayName = "StoriesPage";
