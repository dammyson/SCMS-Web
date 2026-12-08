import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Lock } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ClaimCard } from "@/components/domain/ClaimCard";
import { EvidenceItem } from "@/components/domain/EvidenceItem";
import { PlatformPreview, ScoreCardPreview } from "@/components/domain/PlatformPreview";
import { XPostPreview } from "@/components/domain/XPostPreview";
import { Alert, ErrorState, ForbiddenInline } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { chipClass } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Field";
import { MobileBand } from "@/components/ui/MobileBand";
import { PageHeader } from "@/components/ui/PageHeader";
import { BulkApproveButton } from "./BulkApprove";
import { PageSkeleton, SkeletonCard } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs, TabsContent, TabsList } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { ApiError, errorMessage, get, patch, post } from "@/lib/api";
import { captionCount, CATEGORY_LABEL, channelName, cx, PLATFORM_LABEL } from "@/lib/format";
import { qk, usePublishing } from "@/lib/queries";
import { useCan, useMe, useTz } from "@/lib/session";
import { age, timeWithZone } from "@/lib/time";
import { useIsMobile } from "@/lib/useMedia";
import { TEMPLATES } from "@/features/templates/templates";
import type { Platform, Revision } from "@/types/domain";
import {
  approvalKey,
  inboxKey,
  targetsShort,
  type AccountView,
  type ApprovalDetail,
  type ApprovalFilter,
  type ApprovalTile,
  type InboxResponse,
  type InboxRow,
} from "./api";
import { PublishNowDialog, RejectDialog, RequestChangesDialog, ScheduleDialog } from "./DecisionDialogs";

const FILTERS: Array<{ value: ApprovalFilter; label: string; short: string }> = [
  { value: "mine", label: "Assigned to me", short: "Mine" },
  { value: "all", label: "All", short: "All" },
  { value: "changes", label: "Changes requested", short: "Changes" },
];
const MOBILE_FILTERS: ApprovalFilter[] = ["mine", "all", "high"];
const PRIORITY_LABEL = { high: "High", normal: "Normal", low: "Low" } as const;
const PRIORITY_CLS = { high: "text-danger-fg", normal: "text-ink", low: "text-ink-2" } as const;

const useAccounts = () =>
  useQuery({
    queryKey: ["accounts"],
    queryFn: () => get<{ items: AccountView[] }>("/accounts"),
    staleTime: 30_000,
  });

export function Component() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const filter = (params.get("f") as ApprovalFilter | null) ?? "mine";
  const mobile = useIsMobile();
  const q = useQuery({
    queryKey: inboxKey(filter),
    queryFn: () => get<InboxResponse>(`/approvals?filter=${filter}`),
    refetchInterval: 30_000,
  });
  const setFilter = (f: ApprovalFilter) => {
    const next = new URLSearchParams(params);
    next.set("f", f);
    setParams(next, { replace: true });
  };
  const suffix = filter === "mine" ? "" : `?f=${filter}`;
  const canDecide = useCan("approval.decide");

  // Desktop shows inbox + detail together; open the first item when none is chosen.
  if (!mobile && !id && q.data?.items[0])
    return <Navigate to={`/approvals/${q.data.items[0].id}${suffix}`} replace />;

  const items = q.data?.items ?? [];
  const idx = items.findIndex((x) => x.id === id);
  const nextId = idx >= 0 ? (items[idx + 1] ?? items[idx - 1])?.id : items[0]?.id;
  const onDecided = () => (nextId && nextId !== id ? `/approvals/${nextId}${suffix}` : `/approvals${suffix}`);

  if (mobile && id) return <MobileReview id={id} back={`/approvals${suffix}`} afterDecision={onDecided} />;

  const counts = q.data?.counts;
  const chips = (dark: boolean, list: ApprovalFilter[]) =>
    list.map((f) => {
      const meta = FILTERS.find((x) => x.value === f) ?? { label: "High", short: "High" };
      const n = counts?.[f];
      const text = dark ? meta.short : meta.label;
      return (
        <button
          key={f}
          type="button"
          aria-pressed={filter === f}
          onClick={() => setFilter(f)}
          className={chipClass(filter === f, 40, dark)}
        >
          {text}
          {n !== undefined && f !== "high" ? ` · ${n}` : ""}
        </button>
      );
    });

  const inbox = q.isPending ? (
    <div className="flex flex-col gap-2">
      <SkeletonCard />
      <SkeletonCard />
    </div>
  ) : q.isError ? (
    <ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} />
  ) : items.length === 0 ? (
    <EmptyState title={filter === "mine" ? "Nothing waiting for you" : "Nothing here"}>
      {filter === "mine"
        ? "New submissions assigned to you appear here. Check All for the rest of the desk."
        : "No reviews match this filter."}
    </EmptyState>
  ) : (
    <InboxList items={items} currentId={id} suffix={suffix} mobile={mobile} />
  );

  return (
    <div className="flex flex-col gap-[18px]">
      <MobileBand>
        <h1 className="m-0 font-display text-[28px] font-extrabold">
          Approvals <span className="text-teal-brand">{counts?.all ?? ""}</span>
        </h1>
        <div role="group" aria-label="Filter" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
          {chips(true, MOBILE_FILTERS)}
        </div>
      </MobileBand>
      <div className="max-md:hidden">
        <PageHeader
          title="Approvals"
          subtitle={counts ? `${counts.all} waiting · sorted by priority, then age` : " "}
          actions={
            <div className="flex flex-wrap items-center gap-3">
              <div role="group" aria-label="Filter" className="flex flex-wrap gap-1.5">
                {chips(false, ["mine", "all", "changes"])}
              </div>
              {canDecide && <BulkApproveButton disabled={(counts?.all ?? 0) < 2} />}
            </div>
          }
        />
      </div>
      {mobile ? (
        inbox
      ) : (
        <div className="flex flex-wrap items-start gap-[18px]">
          <section aria-label="Approval inbox" className="min-w-0 max-w-[400px] flex-[1_1_320px]">
            {inbox}
          </section>
          <div className="min-w-0 flex-[3_1_520px]">
            {id ? (
              <ReviewPanel key={id} id={id} afterDecision={onDecided} />
            ) : !q.isPending && items.length === 0 ? null : (
              <SkeletonCard />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
Component.displayName = "ApprovalsPage";

// ─── Inbox ───────────────────────────────────────────────────────────────
function InboxList({
  items,
  currentId,
  suffix,
  mobile,
}: {
  items: InboxRow[];
  currentId?: string;
  suffix: string;
  mobile: boolean;
}) {
  if (mobile)
    return (
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {items.map((i) => (
          <li key={i.id}>
            <Link
              to={`/approvals/${i.id}${suffix}`}
              className="flex flex-col gap-1.5 rounded-card border border-line bg-surface p-3.5 text-ink no-underline hover:bg-surface-2 hover:text-ink"
            >
              <span className="flex justify-between gap-2 text-sm">
                <span className={cx("font-bold", PRIORITY_CLS[i.priority])}>
                  {PRIORITY_LABEL[i.priority]} · {CATEGORY_LABEL[i.category]}
                </span>
                <span className="tabular text-muted">{age(i.submittedAt)}</span>
              </span>
              <span className="text-[17px] font-bold leading-snug">{i.title}</span>
              <span className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
                <InboxBadge row={i} />
                <span>
                  {targetsShort(i.targets)} · {i.submittedByName}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    );
  return (
    <ul className="m-0 list-none overflow-hidden rounded-[16px] border border-line bg-surface p-0">
      {items.map((i) => {
        const cur = i.id === currentId;
        return (
          <li key={i.id} className="border-b border-line-soft last:border-b-0">
            <Link
              to={`/approvals/${i.id}${suffix}`}
              aria-current={cur ? "page" : undefined}
              className={cx(
                "flex flex-col gap-1.5 px-4 py-3.5 text-ink no-underline hover:text-ink",
                cur ? "bg-teal-tint shadow-[inset_3px_0_0_var(--teal-action)]" : "hover:bg-surface-2",
              )}
            >
              <span className="flex justify-between gap-2 text-sm text-muted">
                <span className={cx("font-bold", PRIORITY_CLS[i.priority])}>
                  {PRIORITY_LABEL[i.priority]}
                </span>
                <span className="tabular">{age(i.submittedAt)}</span>
              </span>
              <span className="font-semibold leading-[1.35]">{i.title}</span>
              <span className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
                <span className="rounded-[5px] bg-chip px-[7px] py-px font-semibold text-ink-2">
                  {CATEGORY_LABEL[i.category]}
                </span>
                <span>{targetsShort(i.targets)}</span>
                <span>· {i.submittedByName}</span>
                {i.status === "changes_requested" && (
                  <StatusBadge domain="draft" status="changes_requested" />
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function InboxBadge({ row }: { row: InboxRow }) {
  if (row.status === "changes_requested") return <StatusBadge domain="draft" status="changes_requested" />;
  if (row.storyHasDispute)
    return <StatusBadge meta={{ label: row.dispute ?? "Disputed claim", tone: "danger", dot: "square" }} />;
  if (row.storyStatus) return <StatusBadge domain="story" status={row.storyStatus} />;
  return null;
}

// ─── Decisions ───────────────────────────────────────────────────────────
type Dlg = null | "schedule" | "now" | "changes" | "reject";

function useDecisions(d: ApprovalDetail | undefined, afterDecision: () => string) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const [dlg, setDlg] = useState<Dlg>(null);
  const m = useMutation({
    mutationFn: ({
      op,
      body,
    }: {
      op: "approve" | "reject" | "request-changes";
      body: Record<string, unknown>;
    }) => post<ApprovalDetail>(`/approvals/${d!.id}/${op}`, body),
    onSuccess: (r, { op, body }) => {
      setDlg(null);
      void qc.invalidateQueries({ queryKey: ["approvals"] });
      void qc.invalidateQueries({ queryKey: qk.navCounts });
      void qc.invalidateQueries({ queryKey: ["schedule"] });
      void qc.invalidateQueries({ queryKey: ["queue"] });
      void qc.invalidateQueries({ queryKey: ["draft"] });
      qc.setQueryData(approvalKey(r.id), r);
      const title =
        op === "approve"
          ? body.mode === "now"
            ? "Approved · publishing now"
            : `Approved · scheduled for ${timeWithZone(String(body.at))}`
          : op === "reject"
            ? "Rejected"
            : "Changes requested";
      toast({
        title,
        body:
          op === "approve"
            ? `“${r.title}” · one delivery per platform`
            : `${r.submittedByName} has been told.`,
        action:
          op === "approve"
            ? {
                label: body.mode === "now" ? "Open queue" : "Open calendar",
                onClick: () => navigate(body.mode === "now" ? "/queue" : "/calendar"),
              }
            : undefined,
      });
      navigate(afterDecision(), { replace: true });
    },
  });
  const open = (x: Dlg) => {
    m.reset();
    setDlg(x);
  };
  const err = m.error ? errorMessage(m.error) : undefined;
  return { dlg, setDlg: open, m, err };
}

function DecisionDialogs({
  d,
  dec,
  accounts,
  tz,
}: {
  d: ApprovalDetail;
  dec: ReturnType<typeof useDecisions>;
  accounts?: AccountView[];
  tz: string;
}) {
  const paused = !!usePublishing().data?.globalPaused;
  const close = (o: boolean) => !o && dec.setDlg(null);
  return (
    <>
      <ScheduleDialog
        open={dec.dlg === "schedule"}
        onOpenChange={close}
        detail={d}
        accounts={accounts}
        tz={tz}
        pending={dec.m.isPending}
        error={dec.err}
        onSubmit={(at, targets) => dec.m.mutate({ op: "approve", body: { mode: "schedule", at, targets } })}
      />
      <PublishNowDialog
        open={dec.dlg === "now"}
        onOpenChange={close}
        detail={d}
        accounts={accounts}
        paused={paused}
        pending={dec.m.isPending}
        error={dec.err}
        onConfirm={() => dec.m.mutate({ op: "approve", body: { mode: "now" } })}
      />
      <RequestChangesDialog
        open={dec.dlg === "changes"}
        onOpenChange={close}
        submitter={d.submittedByName}
        pending={dec.m.isPending}
        error={dec.err}
        onSubmit={(note) => dec.m.mutate({ op: "request-changes", body: { note } })}
      />
      <RejectDialog
        open={dec.dlg === "reject"}
        onOpenChange={close}
        detail={d}
        pending={dec.m.isPending}
        error={dec.err}
        onSubmit={(reason, note) => dec.m.mutate({ op: "reject", body: { reason, note } })}
      />
    </>
  );
}

/** Why this person can't decide (or null if they can). */
function useDecisionGate(d?: ApprovalDetail) {
  const me = useMe().data;
  const canDecide = useCan("approval.decide");
  if (!d) return { allowed: false, why: null as string | null };
  if (!canDecide) return { allowed: false, why: null };
  if (d.status !== "pending") return { allowed: false, why: null };
  if (me?.id === d.submittedBy)
    return { allowed: false, why: "You submitted this revision. Another approver has to review it." };
  return { allowed: true, why: null };
}

// ─── Desktop review panel ────────────────────────────────────────────────
function ReviewPanel({ id, afterDecision }: { id: string; afterDecision: () => string }) {
  const tz = useTz();
  const qc = useQueryClient();
  const me = useMe().data;
  const q = useQuery({ queryKey: approvalKey(id), queryFn: () => get<ApprovalDetail>(`/approvals/${id}`) });
  const accounts = useAccounts().data?.items;
  const users = useQuery({
    queryKey: ["users"],
    queryFn: () => get<{ items: Array<{ id: string; name: string; role: string }> }>("/users"),
    staleTime: 300_000,
  }).data?.items;
  const canDecide = useCan("approval.decide");
  const dec = useDecisions(q.data, afterDecision);
  const gate = useDecisionGate(q.data);
  const reassign = useMutation({
    mutationFn: (assigneeId: string) => patch<ApprovalDetail>(`/approvals/${id}`, { assigneeId }),
    onSuccess: (r) => {
      qc.setQueryData(approvalKey(id), r);
      void qc.invalidateQueries({ queryKey: ["approvals"] });
    },
  });

  if (q.isPending) return <SkeletonCard />;
  if (q.isError) {
    const e = q.error as ApiError;
    return e.status === 403 ? (
      <ForbiddenInline message={e.message} />
    ) : (
      <ErrorState
        title={e.status === 404 ? "This review doesn’t exist" : undefined}
        message={e.message}
        onRetry={() => void q.refetch()}
      />
    );
  }
  const d = q.data;
  const rev = d.revision;
  const blockers = d.checks.filter((c) => c.blocking && !c.passed);
  const approvers = (users ?? []).filter(
    (u) => (u.role === "approver" || u.role === "owner") && u.id !== d.submittedBy,
  );

  return (
    <section
      aria-labelledby="rv-h"
      className="flex flex-col gap-[18px] rounded-[16px] border border-line bg-surface p-[22px]"
    >
      <div className="flex flex-wrap justify-between gap-3">
        <div className="flex min-w-[240px] flex-1 flex-col gap-1.5">
          <span className="flex flex-wrap gap-2">
            <DecisionBadge d={d} />
            <span className="inline-flex items-center gap-[5px] rounded-full bg-chip px-2.5 py-[3px] text-sm font-semibold text-ink-2">
              <Lock size={11} strokeWidth={2.6} aria-hidden="true" />
              Revision {d.revisionNumber} · locked for review
            </span>
          </span>
          <h2 id="rv-h" className="m-0 font-display text-[24px] font-extrabold leading-tight">
            {d.title}
          </h2>
          <span className="text-md text-muted">
            Submitted by {d.submittedByName} at {timeWithZone(d.submittedAt, tz)}
            {d.story && (
              <>
                {" · "}
                <Link to={`/stories/${d.story.id}`}>Story {d.story.id}</Link>
              </>
            )}{" "}
            · {CATEGORY_LABEL[d.category]}
          </span>
        </div>
        {canDecide && d.status === "pending" && (
          <label className="flex flex-col gap-1.5 text-md font-semibold">
            Assignee
            <Select
              className="min-w-[160px]"
              value={d.assigneeId ?? ""}
              disabled={reassign.isPending}
              onChange={(e) => reassign.mutate(e.target.value)}
            >
              {!d.assigneeId && <option value="">Unassigned</option>}
              {approvers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                  {u.id === me?.id ? " (you)" : ""}
                </option>
              ))}
            </Select>
            {reassign.error && (
              <span role="alert" className="text-sm font-semibold text-danger-fg">
                {errorMessage(reassign.error)}
              </span>
            )}
          </label>
        )}
      </div>

      <DecisionOutcome d={d} tz={tz} />
      {gate.why && <Alert tone="info">{gate.why}</Alert>}

      <Tiles tiles={d.tiles} />

      {rev && (
        <div className="flex flex-col gap-2.5">
          <h3 className="m-0 text-lg font-bold">Platform previews</h3>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
            {d.targets.map((p) => (
              <PreviewCard key={p} p={p} rev={rev} accounts={accounts} />
            ))}
          </div>
        </div>
      )}

      {gate.allowed && (
        <>
          {blockers.length > 0 && (
            <Alert tone="danger" title="Can’t approve yet">
              {blockers.map((b) => `${b.label}: ${b.detail}`).join(" · ")}. Request changes so the editor can
              fix it.
            </Alert>
          )}
          {dec.err && !dec.dlg && (
            <Alert tone="danger" live="alert">
              {dec.err}
            </Alert>
          )}
          <div className="flex flex-wrap gap-2 border-t border-line-soft pt-3.5">
            <Button
              variant="primary"
              size={46}
              className="rounded-[10px] px-5"
              disabled={blockers.length > 0}
              onClick={() => dec.setDlg("schedule")}
            >
              Approve & schedule
            </Button>
            <Button
              variant="outline"
              size={46}
              className="rounded-[10px] font-bold"
              disabled={blockers.length > 0}
              onClick={() => dec.setDlg("now")}
            >
              Approve & publish now
            </Button>
            <Button size={46} className="rounded-[10px]" onClick={() => dec.setDlg("changes")}>
              Request changes
            </Button>
            <Button
              variant="ghost-danger"
              size={46}
              className="ml-auto rounded-[10px]"
              onClick={() => dec.setDlg("reject")}
            >
              Reject…
            </Button>
          </div>
          <DecisionDialogs d={d} dec={dec} accounts={accounts} tz={tz} />
        </>
      )}
    </section>
  );
}

function DecisionBadge({ d }: { d: ApprovalDetail }) {
  if (d.status === "pending") return <StatusBadge domain="draft" status="in_review" />;
  if (d.status === "approved")
    return (
      <StatusBadge domain="draft" status={d.revision?.status === "superseded" ? "superseded" : "approved"} />
    );
  if (d.status === "rejected")
    return <StatusBadge meta={{ label: "Rejected", tone: "danger", dot: "square" }} />;
  return <StatusBadge domain="draft" status="changes_requested" />;
}

function DecisionOutcome({ d, tz }: { d: ApprovalDetail; tz: string }) {
  if (d.status === "pending" || !d.decision) return null;
  const by = `${d.decidedByName ?? "An approver"} at ${timeWithZone(d.decision.at, tz)}`;
  if (d.status === "approved")
    return (
      <Alert tone={d.decision.note ? "warn" : "ok"} title={`Approved by ${by}`}>
        {d.decision.note
          ? `${d.decision.note}.`
          : d.scheduled
            ? `Scheduled for ${timeWithZone(d.scheduled.at, tz)}.`
            : "Deliveries are in the Publish Queue."}
      </Alert>
    );
  return (
    <Alert
      tone={d.status === "rejected" ? "danger" : "warn"}
      title={`${d.status === "rejected" ? "Rejected" : "Changes requested"} by ${by}`}
    >
      {[d.decision.reason, d.decision.note && `“${d.decision.note}”`].filter(Boolean).join(" · ") ||
        "No note."}
    </Alert>
  );
}

const TILE_FG = { ok: "text-ok-fg", warn: "text-warn-fg", danger: "text-danger-fg" } as const;
function Tiles({ tiles, only, compact }: { tiles: ApprovalTile[]; only?: string[]; compact?: boolean }) {
  const shown = only ? tiles.filter((t) => only.includes(t.key)) : tiles;
  return (
    <ul
      className={cx(
        "m-0 grid list-none gap-2.5 p-0",
        compact ? "grid-cols-2" : "grid-cols-[repeat(auto-fit,minmax(200px,1fr))]",
      )}
    >
      {shown.map((t) => (
        <li
          key={t.key}
          className={cx(
            "flex flex-col gap-1 rounded-card",
            compact ? "border border-line bg-surface px-3 py-2.5" : "bg-surface-2 px-3.5 py-3",
          )}
        >
          <span className="text-sm font-semibold text-muted">{t.label}</span>
          <span className={cx("font-bold", TILE_FG[t.tone], compact && "text-md")}>
            {t.tone === "ok" ? "✓ " : t.tone === "danger" ? "■ " : ""}
            {t.value}
          </span>
          {!compact && <span className="text-sm text-muted">{t.detail}</span>}
        </li>
      ))}
    </ul>
  );
}

function previewMeta(p: Revision["platforms"][number], rev: Revision) {
  const count = captionCount(p.platform, p.caption);
  const media = rev.creative?.render?.status === "ready";
  if (p.platform === "facebook") return `${media ? "Photo post" : "Text post"} · ${count.label}`;
  return [
    count.label,
    p.platform === "instagram" ? (media ? "media ✓" : "no media") : null,
    p.altText?.trim() ? "alt text ✓" : "no alt text",
  ]
    .filter(Boolean)
    .join(" · ");
}

function PreviewCard({
  p,
  rev,
  accounts,
  full,
}: {
  p: Platform;
  rev: Revision;
  accounts?: AccountView[];
  full?: boolean;
}) {
  const pv = rev.platforms.find((x) => x.platform === p);
  const acc = accounts?.find((a) => a.platform === p);
  const creative = rev.creative;
  const graphic = creative && (
    <ScoreCardPreview
      templateId={creative.templateId}
      ratio={creative.render?.ratio ?? "4:5"}
      fields={creative.fields}
      label={`${TEMPLATES[creative.templateId]?.name ?? "Graphic"}: ${Object.values(creative.fields).filter(Boolean).join(", ")}`}
      className="rounded-[8px]"
    />
  );
  if (p === "x")
    return (
      <div className="flex flex-col gap-2 rounded-card border border-line p-3">
        <XPostPreview
          name={acc?.profileName ?? "Sports Media"}
          handle={(acc?.handle.split(" · ")[0] ?? "account").replace(/^@/, "")}
          avatarUrl={acc?.avatarUrl}
          verified={!!acc?.verifiedType}
          caption={pv?.caption ?? ""}
          altText={pv?.altText}
          notConnected={!acc}
          imageUrl={pv?.mediaUrl}
          imageFallback={
            creative && !pv?.mediaCount ? (
              <ScoreCardPreview
                templateId={creative.templateId}
                ratio="16:9"
                fields={creative.fields}
                label={`Draft of the ${TEMPLATES[creative.templateId]?.name ?? "graphic"} for X`}
                className="rounded-none"
              />
            ) : undefined
          }
        />
        {pv?.problems.length ? (
          <span className="text-sm font-semibold text-danger-fg">{pv.problems.join(" · ")}</span>
        ) : null}
      </div>
    );
  if (full)
    return (
      <PlatformPreview
        name="Sports Media"
        handle={acc ? channelName(acc) : `${PLATFORM_LABEL[p]} · not connected`}
        caption={pv?.caption ?? ""}
        media={graphic}
        meta={
          pv
            ? pv.problems.length
              ? pv.problems.join(" · ")
              : previewMeta(pv, rev)
            : "No version for this platform"
        }
        metaTone={pv?.problems.length ? "danger" : "muted"}
      />
    );
  return (
    <div className="flex flex-col gap-2 rounded-card border border-line p-3">
      <span className="text-md font-bold">
        {acc ? channelName(acc) : `${PLATFORM_LABEL[p]} · not connected`}
      </span>
      {graphic}
      <span className="line-clamp-3 text-md leading-[1.45] text-ink-2">{pv?.caption}</span>
      {pv && (
        <span className={cx("text-sm", pv.problems.length ? "font-semibold text-danger-fg" : "text-muted")}>
          {pv.problems.length ? pv.problems.join(" · ") : previewMeta(pv, rev)}
        </span>
      )}
    </div>
  );
}

// ─── Mobile review (shot 11) ─────────────────────────────────────────────
function MobileReview({
  id,
  back,
  afterDecision,
}: {
  id: string;
  back: string;
  afterDecision: () => string;
}) {
  const tz = useTz();
  const q = useQuery({ queryKey: approvalKey(id), queryFn: () => get<ApprovalDetail>(`/approvals/${id}`) });
  const accounts = useAccounts().data?.items;
  const dec = useDecisions(q.data, afterDecision);
  const gate = useDecisionGate(q.data);
  const [tab, setTab] = useState("preview");
  const [platform, setPlatform] = useState<Platform | null>(null);
  if (q.isPending) return <PageSkeleton />;
  if (q.isError) return <ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} />;
  const d = q.data;
  const rev = d.revision;
  const p = platform ?? d.targets[0] ?? "x";
  const blocked = d.checks.some((c) => c.blocking && !c.passed);
  return (
    <div className="-mx-4 -mt-5 flex min-h-full flex-col">
      <div className="flex items-start gap-1 bg-surface px-2 pb-1 pt-2">
        <Link
          to={back}
          aria-label="Back to approvals"
          className="flex h-11 w-11 flex-none items-center justify-center rounded-button text-ink hover:bg-surface-2"
        >
          <ChevronLeft size={22} aria-hidden="true" />
        </Link>
        <div className="flex min-w-0 flex-col py-1">
          <span className="text-sm text-muted">
            Revision {d.revisionNumber} · {d.submittedByName} · {age(d.submittedAt)} ago
          </span>
          <h1 className="m-0 font-display text-h2 font-extrabold leading-tight">{d.title}</h1>
        </div>
      </div>
      <Tabs value={tab} onValueChange={setTab} className="flex flex-1 flex-col">
        <TabsList
          label="Review panels"
          grid
          className="bg-surface"
          items={[
            { value: "evidence", label: "Evidence" },
            { value: "draft", label: "Draft" },
            { value: "preview", label: "Preview" },
          ]}
        />
        <div className="flex flex-1 flex-col gap-3 px-4 pb-4 pt-3">
          <DecisionOutcome d={d} tz={tz} />
          {gate.why && <Alert tone="info">{gate.why}</Alert>}
          <TabsContent value="evidence" className="flex flex-col gap-3">
            {d.story ? (
              <>
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {d.story.claims.map((c) => (
                    <ClaimCard key={c.id} claim={c} compact />
                  ))}
                </ul>
                <h2 className="m-0 mt-1 text-lg font-bold">Sources</h2>
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {d.story.evidence.map((e) => (
                    <EvidenceItem key={e.id} ev={e} />
                  ))}
                </ul>
              </>
            ) : (
              <p className="m-0 text-muted">No story linked.</p>
            )}
          </TabsContent>
          <TabsContent value="draft" className="flex flex-col gap-3">
            {rev && (
              <div className="flex flex-col gap-3 rounded-card border border-line bg-surface p-3.5">
                <span className="text-sm font-semibold text-muted">Headline</span>
                <span className="font-semibold">{rev.headline}</span>
                {rev.platforms.map((pv) => (
                  <div key={pv.platform} className="flex flex-col gap-1 border-t border-line-soft pt-2.5">
                    <span className="text-sm font-semibold text-muted">
                      {PLATFORM_LABEL[pv.platform]} caption
                    </span>
                    <span className="whitespace-pre-line">{pv.caption}</span>
                    <span className="text-sm text-muted">{captionCount(pv.platform, pv.caption).label}</span>
                  </div>
                ))}
                <span className="border-t border-line-soft pt-2.5 text-md text-muted">
                  {rev.hashtags.join(" ")} · {rev.attribution}
                </span>
              </div>
            )}
            <Tiles tiles={d.tiles} compact />
          </TabsContent>
          <TabsContent value="preview" className="flex flex-col gap-3">
            <div role="group" aria-label="Platform" className="flex gap-1.5">
              {d.targets.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={t === p}
                  onClick={() => setPlatform(t)}
                  className={chipClass(t === p, 40)}
                >
                  {PLATFORM_LABEL[t]}
                </button>
              ))}
            </div>
            {rev && <PreviewCard p={p} rev={rev} accounts={accounts} full />}
            <Tiles tiles={d.tiles} only={["rights", "duplicate"]} compact />
          </TabsContent>
        </div>
      </Tabs>
      {gate.allowed && (
        <div className="sticky bottom-[calc(56px+env(safe-area-inset-bottom))] z-20 flex flex-col gap-2 border-t border-line bg-surface px-4 py-3">
          {dec.err && !dec.dlg && (
            <p role="alert" className="m-0 text-md font-semibold text-danger-fg">
              {dec.err}
            </p>
          )}
          <Button
            variant="primary"
            size={50}
            className="w-full rounded-[12px]"
            disabled={blocked}
            onClick={() => dec.setDlg("now")}
          >
            Approve & publish now
          </Button>
          <div className="grid grid-cols-3 gap-2">
            <Button size={44} disabled={blocked} onClick={() => dec.setDlg("schedule")}>
              Schedule
            </Button>
            <Button size={44} onClick={() => dec.setDlg("changes")}>
              Changes
            </Button>
            <Button size={44} variant="destructive" onClick={() => dec.setDlg("reject")}>
              Reject
            </Button>
          </div>
          {blocked && (
            <span className="text-center text-sm font-semibold text-danger-fg">
              Readiness checks failed · request changes instead
            </span>
          )}
          <DecisionDialogs d={d} dec={dec} accounts={accounts} tz={tz} />
        </div>
      )}
    </div>
  );
}
