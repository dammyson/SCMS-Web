import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Alert, ErrorState } from "@/components/ui/Alert";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { PageHeader } from "@/components/ui/PageHeader";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Table, type Column } from "@/components/ui/Table";
import { Time } from "@/components/ui/Time";
import { useToast } from "@/components/ui/Toast";
import { errorMessage, get, post } from "@/lib/api";
import { channelName, cx, PLATFORM_LABEL, plural } from "@/lib/format";
import { qk } from "@/lib/queries";
import { useCan, useTz } from "@/lib/session";
import { age, dayKey, timeWithZone } from "@/lib/time";
import { now } from "@/lib/clock";
import { useIsMobile } from "@/lib/useMedia";
import { PausedBanner } from "@/features/incident/PauseDialogs";
import { useShell } from "@/app/shell/ShellContext";
import type { SocialAccount } from "@/types/domain";
import { queueKey, tokenBad, type JobView, type PartialPost, type QueueResponse } from "./api";
import { CancelUnsentDialog, CorrectionDialog, LinkPostDialog, PauseAccountDialog } from "./dialogs";

type Dlg =
  | null
  | { kind: "correction" | "link" | "cancel" | "notPosted"; job: JobView }
  | { kind: "pauseAccount" | "cancelUnsent" };

const TILES = [
  { key: "scheduled", label: "Scheduled", fg: "text-info-fg" },
  { key: "publishing", label: "Publishing", fg: "text-teal-ink" },
  { key: "publishedToday", label: "Published today", fg: "text-ok-fg" },
  { key: "failed", label: "Failed", fg: "text-danger-fg" },
  { key: "unknown", label: "Unknown", fg: "text-warn-fg" },
] as const;

const reconnectHref = (accountId: string) => `/accounts?reconnect=${accountId}`;

function detail(j: JobView): { text: React.ReactNode; tone: "muted" | "danger" | "warn" } {
  if (j.correction)
    return { text: `Correction: ${j.correction.outcome ?? j.correction.issue}`, tone: "warn" };
  if (j.status === "published")
    return {
      text: (
        <>
          Post {j.externalPostId ?? "linked"}
          {j.externalUrl && (
            <>
              {" · "}
              <a href={j.externalUrl} target="_blank" rel="noreferrer">
                View<span className="sr-only"> {PLATFORM_LABEL[j.platform]} post (opens in a new tab)</span>
              </a>
            </>
          )}
          {j.reconciled && <span className="block text-sm text-muted">{j.lastError}</span>}
        </>
      ),
      tone: "muted",
    };
  if (j.status === "publishing") return { text: "Uploading media…", tone: "muted" };
  if (j.status === "retry_wait")
    return { text: j.lastError ?? "Waiting to retry automatically", tone: "warn" };
  if (j.status === "failed") return { text: j.lastError ?? "Failed", tone: "danger" };
  if (j.status === "unknown")
    return { text: j.lastError ?? "Result unknown · reconcile before retrying", tone: "warn" };
  if (j.accountPaused && (j.status === "scheduled" || j.status === "queued"))
    return { text: "Held · account paused", tone: "warn" };
  return {
    text: j.lastError ?? (j.status === "queued" ? "Queued to send" : "Waiting for its slot"),
    tone: "muted",
  };
}

export function Component() {
  const tz = useTz();
  const qc = useQueryClient();
  const toast = useToast();
  const mobile = useIsMobile();
  const canManage = useCan("publish.manage");
  const canPause = useCan("publish.pause");
  const { openResume } = useShell();
  const [dlg, setDlg] = useState<Dlg>(null);
  const q = useQuery({
    queryKey: queueKey,
    queryFn: () => get<QueueResponse>("/deliveries"),
    refetchInterval: 5_000,
  });
  const accounts =
    useQuery({
      queryKey: ["accounts"],
      queryFn: () => get<{ items: SocialAccount[] }>("/accounts"),
      staleTime: 30_000,
    }).data?.items ?? [];

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: queueKey });
    void qc.invalidateQueries({ queryKey: ["schedule"] });
    void qc.invalidateQueries({ queryKey: ["accounts"] });
    void qc.invalidateQueries({ queryKey: qk.navCounts });
  };
  const act = useMutation({
    mutationFn: ({ job, op, body }: { job: JobView; op: string; body?: unknown }) =>
      post<JobView>(`/deliveries/${job.id}/${op}`, body),
    onSuccess: (r, { op }) => {
      setDlg(null);
      refresh();
      const name = PLATFORM_LABEL[r.platform];
      toast({
        title:
          op === "retry"
            ? `Retrying ${name}`
            : op === "cancel"
              ? `${name} delivery cancelled`
              : op === "correction"
                ? "Correction recorded"
                : r.status === "published"
                  ? `${name} marked as posted`
                  : `Retrying ${name}`,
        body: `“${r.postTitle}”`,
      });
    },
    onError: (e) => {
      if (!dlg) toast({ title: "That didn’t work", body: errorMessage(e), tone: "error" });
    },
  });
  const retryFailed = useMutation({
    mutationFn: (p: PartialPost) => post<{ retried: string[] }>(`/posts/${p.postId}/retry-failed`),
    onSuccess: (r, p) => {
      refresh();
      toast({
        title: `Retrying ${plural(r.retried.length, "failed target")}`,
        body: `Only the failed targets of “${p.title}” are sent again. Published ones are left alone.`,
      });
    },
    onError: (e) => toast({ title: "Couldn’t retry", body: errorMessage(e), tone: "error" }),
  });
  const bulk = useMutation({
    mutationFn: (x: { kind: "pause"; id: string } | { kind: "cancel"; accountId?: string }) =>
      x.kind === "pause"
        ? post(`/accounts/${x.id}/pause`)
        : post<{ cancelled: number }>("/deliveries/cancel-unsent", { accountId: x.accountId }),
    onSuccess: (r, x) => {
      setDlg(null);
      refresh();
      toast({
        title:
          x.kind === "pause"
            ? "Account paused · its deliveries are held"
            : `${plural((r as { cancelled: number }).cancelled, "unsent job")} cancelled`,
      });
    },
  });

  if (q.isPending) return <PageSkeleton />;
  if (q.isError) return <ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} />;
  const d = q.data;
  const actErr = act.error ? errorMessage(act.error) : undefined;
  const dlgJob = dlg && "job" in dlg ? dlg.job : null;

  const actionFor = (j: JobView) => {
    if (!canManage) return null;
    if (j.status === "published")
      return j.correction ? (
        <span className="text-sm font-semibold text-muted">Correction recorded</span>
      ) : (
        <Button size={36} onClick={() => setDlg({ kind: "correction", job: j })}>
          Flag correction
          <span className="sr-only">
            {" "}
            for {PLATFORM_LABEL[j.platform]} · {j.postTitle}
          </span>
        </Button>
      );
    if (j.status === "failed") {
      const bad = tokenBad(j.accountTokenHealth);
      return (
        <Button
          size={36}
          disabled={bad}
          disabledReason={`Reconnect ${PLATFORM_LABEL[j.platform]} first`}
          loading={act.isPending && act.variables?.job.id === j.id}
          onClick={() => act.mutate({ job: j, op: "retry" })}
        >
          {bad ? "Retry · after reconnect" : "Retry"}
          <span className="sr-only">
            {" "}
            {PLATFORM_LABEL[j.platform]} · {j.postTitle}
          </span>
        </Button>
      );
    }
    if (j.status === "unknown")
      return (
        <ButtonLink to={`#dup-${j.id}`} size={36}>
          Reconcile
          <span className="sr-only">
            {" "}
            {PLATFORM_LABEL[j.platform]} · {j.postTitle}
          </span>
        </ButtonLink>
      );
    if (j.status === "scheduled" || j.status === "queued")
      return (
        <Button size={36} onClick={() => setDlg({ kind: "cancel", job: j })}>
          Cancel
          <span className="sr-only">
            {" "}
            {PLATFORM_LABEL[j.platform]} · {j.postTitle}
          </span>
        </Button>
      );
    return null;
  };

  const columns: Column<JobView>[] = [
    {
      key: "post",
      header: "Post · target",
      cell: (j) => (
        <span className="flex flex-col gap-[3px]">
          <span className="font-semibold">{j.postTitle}</span>
          <span className="text-sm text-muted">
            {channelName({ platform: j.platform, displayName: j.accountName, handle: j.accountHandle })}
          </span>
        </span>
      ),
    },
    { key: "planned", header: "Planned", cell: (j) => <Time at={j.plannedAt} zoneClassName="text-muted" /> },
    { key: "attempts", header: "Attempts", cell: (j) => <span className="tabular">{j.attempts}</span> },
    { key: "status", header: "Status", cell: (j) => <StatusBadge domain="delivery" status={j.status} /> },
    {
      key: "detail",
      header: "External post / last error",
      cell: (j) => {
        const x = detail(j);
        return (
          <span
            className={cx(
              "block max-w-[340px] text-md",
              x.tone === "danger" ? "text-danger-fg" : x.tone === "warn" ? "text-warn-fg" : "text-ink-2",
            )}
          >
            {x.text}
          </span>
        );
      },
    },
    { key: "action", header: "Action", align: "right", cell: actionFor },
  ];

  const partials = d.partials.map((p) => {
    const bad = p.failed.filter((f) => tokenBad(f.tokenHealth));
    const failedNames = p.failed.map((f) => PLATFORM_LABEL[f.platform]).join(", ");
    return (
      <section
        key={p.postId}
        aria-labelledby={`pp-${p.postId}`}
        className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-danger-border bg-danger-bg px-5 py-[18px]"
      >
        <div className="flex flex-col gap-1">
          <h2 id={`pp-${p.postId}`} className="m-0 text-h3 font-bold text-danger-ink">
            Partial publish · “{p.title}”
          </h2>
          <span className="text-md text-danger-ink-2">
            {p.published.length} of {p.total} targets published.{" "}
            {p.failed
              .map((f) => `${PLATFORM_LABEL[f.platform]} failed: ${f.error ?? "unknown error"}`)
              .join(" ")}
          </span>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            {bad.map((f) => (
              <ButtonLink key={f.accountId} to={reconnectHref(f.accountId)} size={40}>
                Reconnect {PLATFORM_LABEL[f.platform]}
              </ButtonLink>
            ))}
            <Button
              size={40}
              variant={bad.length ? "secondary" : "dark"}
              disabled={bad.length > 0}
              disabledReason={`Reconnect ${failedNames} first`}
              loading={retryFailed.isPending}
              onClick={() => retryFailed.mutate(p)}
            >
              {p.failed.length === 1 ? "Retry failed target only" : "Retry failed targets only"}
              {bad.length > 0 && " · after reconnect"}
            </Button>
          </div>
        )}
      </section>
    );
  });

  const unknownPanels = d.unknown.map((j) => (
    <section
      key={j.id}
      id={`dup-${j.id}`}
      tabIndex={-1}
      aria-labelledby={`dup-h-${j.id}`}
      className="flex flex-wrap items-center justify-between gap-4 rounded-[16px] border border-warn-border bg-surface px-5 py-[18px]"
    >
      <div className="flex max-w-[760px] flex-col gap-1">
        <h2 id={`dup-h-${j.id}`} className="m-0 text-h3 font-bold text-warn-ink">
          Duplicate-uncertain · {PLATFORM_LABEL[j.platform]} delivery for “{j.postTitle}”
        </h2>
        <span className="text-md leading-[1.5] text-ink-2">
          The request timed out after {PLATFORM_LABEL[j.platform]} may have accepted it. Automatic retries are
          stopped so it can’t post twice. Check the account, then record what happened.
        </span>
      </div>
      {canManage && (
        <div className="flex flex-wrap gap-2">
          <Link
            to={`/accounts?id=${j.accountId}`}
            className="inline-flex h-10 items-center rounded-input border border-line-input px-3.5 text-md font-semibold text-ink no-underline hover:bg-surface-2 hover:text-ink"
          >
            Open {j.accountHandle.split(" · ")[0]}
          </Link>
          <Button size={40} variant="dark" onClick={() => setDlg({ kind: "link", job: j })}>
            It was posted — link it
          </Button>
          <Button size={40} onClick={() => setDlg({ kind: "notPosted", job: j })}>
            Not posted — retry
          </Button>
        </div>
      )}
    </section>
  ));

  const dialogs = (
    <>
      <CorrectionDialog
        job={dlg?.kind === "correction" ? dlgJob : null}
        onOpenChange={() => setDlg(null)}
        pending={act.isPending}
        error={actErr}
        onSubmit={(b) => dlgJob && act.mutate({ job: dlgJob, op: "correction", body: b })}
      />
      <LinkPostDialog
        job={dlg?.kind === "link" ? dlgJob : null}
        onOpenChange={() => setDlg(null)}
        pending={act.isPending}
        error={actErr}
        onSubmit={(externalUrl) =>
          dlgJob && act.mutate({ job: dlgJob, op: "reconcile", body: { posted: true, externalUrl } })
        }
      />
      <ConfirmDialog
        open={dlg?.kind === "notPosted"}
        onOpenChange={(o) => !o && setDlg(null)}
        title="Not posted — retry?"
        description={
          dlgJob
            ? `Only do this after checking ${dlgJob.accountHandle.split(" · ")[0]}: if it was posted, retrying makes a duplicate.`
            : undefined
        }
        consequences={[
          "The delivery is recorded as not posted.",
          `${dlgJob ? PLATFORM_LABEL[dlgJob.platform] : "It"} is sent again now.`,
        ]}
        confirmLabel="I checked · retry"
        confirmVariant="primary"
        cancelLabel="Go back"
        onConfirm={() => dlgJob && act.mutate({ job: dlgJob, op: "reconcile", body: { posted: false } })}
        pending={act.isPending}
        error={actErr}
      />
      <ConfirmDialog
        open={dlg?.kind === "cancel"}
        onOpenChange={(o) => !o && setDlg(null)}
        title={dlgJob ? `Cancel the ${PLATFORM_LABEL[dlgJob.platform]} delivery?` : "Cancel delivery?"}
        consequences={
          dlgJob
            ? [
                `“${dlgJob.postTitle}” won’t go to ${PLATFORM_LABEL[dlgJob.platform]}.`,
                "Other platforms for this post are not affected.",
                "To send it later, schedule it again from Approvals.",
              ]
            : []
        }
        confirmLabel="Cancel delivery"
        onConfirm={() => dlgJob && act.mutate({ job: dlgJob, op: "cancel" })}
        pending={act.isPending}
        error={actErr}
      />
      <PauseAccountDialog
        open={dlg?.kind === "pauseAccount"}
        onOpenChange={(o) => !o && setDlg(null)}
        accounts={accounts}
        pending={bulk.isPending}
        error={bulk.error ? errorMessage(bulk.error) : undefined}
        onConfirm={(id) => bulk.mutate({ kind: "pause", id })}
      />
      <CancelUnsentDialog
        open={dlg?.kind === "cancelUnsent"}
        onOpenChange={(o) => !o && setDlg(null)}
        jobs={d.items}
        accounts={accounts}
        pending={bulk.isPending}
        error={bulk.error ? errorMessage(bulk.error) : undefined}
        onConfirm={(accountId) => bulk.mutate({ kind: "cancel", accountId })}
      />
    </>
  );

  if (mobile)
    return (
      <MobileStatus
        d={d}
        tz={tz}
        canManage={canManage}
        onRetryFailed={(p) => retryFailed.mutate(p)}
        onDlg={setDlg}
        dialogs={dialogs}
      />
    );

  return (
    <div className="flex flex-col gap-[18px]">
      <PageHeader
        title="Publish Queue"
        subtitle="One row per account delivery · each target has its own status"
        actions={
          <>
            {canPause && (
              <Button size={44} onClick={() => setDlg({ kind: "pauseAccount" })}>
                Pause an account…
              </Button>
            )}
            {canManage && (
              <Button size={44} onClick={() => setDlg({ kind: "cancelUnsent" })}>
                Cancel unsent jobs…
              </Button>
            )}
          </>
        }
      />
      <PausedBanner onResume={canPause ? openResume : undefined} />
      <ul
        aria-label="Delivery summary"
        className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5 p-0"
      >
        {TILES.map((t) => (
          <li
            key={t.key}
            className="flex items-center justify-between rounded-card border border-line bg-surface px-3.5 py-3"
          >
            <span className={cx("font-semibold", t.fg)}>{t.label}</span>
            <span className="tabular font-display text-h2-lg font-extrabold">{d.tiles[t.key]}</span>
          </li>
        ))}
      </ul>
      {partials}
      <div className="overflow-x-auto rounded-[16px] border border-line bg-surface">
        <Table
          caption="Delivery jobs"
          columns={columns}
          rows={d.items}
          rowKey={(j) => j.id}
          className="min-w-[920px]"
        />
      </div>
      {unknownPanels}
      {dialogs}
    </div>
  );
}
Component.displayName = "QueuePage";

// ─── Mobile status (shot 12): one card per post, a row per target ────────
function MobileStatus({
  d,
  tz,
  canManage,
  onRetryFailed,
  onDlg,
  dialogs,
}: {
  d: QueueResponse;
  tz: string;
  canManage: boolean;
  onRetryFailed: (p: PartialPost) => void;
  onDlg: (x: Dlg) => void;
  dialogs: React.ReactNode;
}) {
  const today = dayKey(now(), tz);
  const groups = new Map<string, JobView[]>();
  for (const j of d.items)
    if (j.status !== "cancelled" && dayKey(j.plannedAt, tz) === today)
      groups.set(j.postId, [...(groups.get(j.postId) ?? []), j]);
  const posts = [...groups.entries()].sort((a, b) => b[1][0]!.plannedAt.localeCompare(a[1][0]!.plannedAt));
  return (
    <div className="flex flex-col gap-3">
      <div className="-mx-4 -mt-5 flex flex-col gap-0.5 border-b border-line bg-surface px-4 pb-3 pt-4">
        <p className="eyebrow m-0">Publishing status</p>
        <h1 className="m-0 font-display text-[24px] font-extrabold">
          Today · {plural(posts.length, "post")}
        </h1>
      </div>
      <PausedBanner />
      {posts.map(([postId, jobs]) => {
        const first = jobs[0]!;
        const published = jobs.filter((j) => j.status === "published").length;
        const failed = jobs.filter((j) => j.status === "failed");
        const unknown = jobs.filter((j) => j.status === "unknown");
        const partial = d.partials.find((p) => p.postId === postId);
        const summary = failed.length
          ? {
              text: published ? `Partial · ${failed.length} failed` : `${failed.length} failed`,
              cls: "text-danger-fg",
              card: "border-danger-border",
            }
          : unknown.length
            ? {
                text: `Needs check · ${unknown.map((j) => PLATFORM_LABEL[j.platform]).join(", ")} result unknown`,
                cls: "text-warn-fg",
                card: "border-warn-border",
              }
            : published === jobs.length
              ? { text: `Published · ${published} of ${jobs.length}`, cls: "text-ok-fg", card: "border-line" }
              : jobs.some((j) => j.status === "publishing" || j.status === "retry_wait")
                ? {
                    text: `In progress · ${published} of ${jobs.length} published`,
                    cls: "text-teal-ink",
                    card: "border-line",
                  }
                : {
                    text: `Scheduled · ${jobs.length} ${jobs.length === 1 ? "target" : "targets"}`,
                    cls: "text-info-fg",
                    card: "border-line",
                  };
        const badToken = failed.find((j) => tokenBad(j.accountTokenHealth));
        return (
          <article
            key={postId}
            aria-labelledby={`ms-${postId}`}
            className={cx("flex flex-col gap-2.5 rounded-[16px] border bg-surface p-4", summary.card)}
          >
            <span className="text-md text-muted">
              {timeWithZone(first.plannedAt, tz)}
              {Date.parse(first.plannedAt) <= now().getTime()
                ? ` · ${age(first.plannedAt) === "just now" ? "just now" : `${age(first.plannedAt)} ago`}`
                : ""}
            </span>
            <h2 id={`ms-${postId}`} className="m-0 text-[17px] font-bold leading-snug">
              {first.postTitle}
            </h2>
            <span className={cx("text-md font-bold", summary.cls)}>{summary.text}</span>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {jobs.map((j) => (
                <li
                  key={j.id}
                  className="flex min-h-[40px] items-center justify-between gap-2 rounded-[10px] bg-surface-2 px-2.5"
                >
                  <span className="text-md font-semibold">{PLATFORM_LABEL[j.platform]}</span>
                  <StatusBadge domain="delivery" status={j.status} />
                </li>
              ))}
            </ul>
            {failed.length > 0 && (
              <p className="m-0 text-md text-ink-2">
                {badToken
                  ? `${PLATFORM_LABEL[badToken.platform]} token rejected. Reconnect, then retry only the failed target.`
                  : failed[0]!.lastError}
              </p>
            )}
            {canManage && partial && (
              <div className="grid grid-cols-2 gap-2">
                <Button
                  size={44}
                  variant="dark"
                  disabled={!!badToken}
                  disabledReason="Reconnect first"
                  onClick={() => onRetryFailed(partial)}
                >
                  Retry {partial.failed.length === 1 ? PLATFORM_LABEL[partial.failed[0]!.platform] : "failed"}
                </Button>
                {badToken ? (
                  <ButtonLink to={reconnectHref(badToken.accountId)} size={44}>
                    Reconnect
                  </ButtonLink>
                ) : (
                  <ButtonLink to="/accounts" size={44}>
                    Accounts
                  </ButtonLink>
                )}
              </div>
            )}
            {canManage &&
              unknown.map((j) => (
                <div key={j.id} className="flex flex-col gap-2">
                  <p className="m-0 text-md text-ink-2">
                    Timed out after sending. Retries are stopped so it can’t post twice. Check{" "}
                    {j.accountHandle.split(" · ")[0]}, then:
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button size={44} variant="dark" onClick={() => onDlg({ kind: "link", job: j })}>
                      It was posted
                    </Button>
                    <Button size={44} onClick={() => onDlg({ kind: "notPosted", job: j })}>
                      Not posted
                    </Button>
                  </div>
                </div>
              ))}
          </article>
        );
      })}
      {posts.length === 0 && (
        <p className="m-0 rounded-card border border-dashed border-line-strong bg-surface p-5 text-muted">
          Nothing is due to publish today.
        </p>
      )}
      <Alert tone="info" live="none">
        The full queue with every delivery is easier on a larger screen.{" "}
        <Link to="/calendar?view=list">Open the schedule list</Link>.
      </Alert>
      {dialogs}
    </div>
  );
}
