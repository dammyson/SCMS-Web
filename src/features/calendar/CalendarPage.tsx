import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState, type DragEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  scheduleError,
  scheduleFromIso,
  ScheduleFields,
  scheduleToIso,
  type ScheduleValue,
} from "@/components/domain/ScheduleFields";
import { Alert, ErrorState } from "@/components/ui/Alert";
import { Button, IconButton } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/Chip";
import { ConfirmDialog, Drawer } from "@/components/ui/Dialog";
import { Select } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { Dot, StatusBadge, POST_META } from "@/components/ui/StatusBadge";
import { Time } from "@/components/ui/Time";
import { useToast } from "@/components/ui/Toast";
import { errorMessage, get, patch, post, qs } from "@/lib/api";
import { now } from "@/lib/clock";
import { channelName, cx, PLATFORM_LABEL, PLATFORMS, plural } from "@/lib/format";
import { qk } from "@/lib/queries";
import { useCan, useTz } from "@/lib/session";
import { daysUntil, dayKey, fmt, timeWithZone, zoneAbbr, zoneOffset, zonedToUtcIso } from "@/lib/time";
import { useIsDesktop, useIsMobile } from "@/lib/useMedia";
import type { DeliveryJob, DraftStatus, Platform, ScheduledPost, SocialAccount } from "@/types/domain";

type View = "week" | "month" | "list";
interface ScheduleItem extends ScheduledPost {
  revisionNumber?: number;
  revisionStatus?: DraftStatus;
  league: string;
  draftId?: string;
  failedTargets: Platform[];
  warnings: Array<{
    accountId: string;
    platform: Platform;
    tokenHealth: SocialAccount["tokenHealth"];
    tokenExpiresAt?: string;
  }>;
  jobs: Array<DeliveryJob & { accountHandle: string; accountName: string }>;
}

// Day keys ("yyyy-MM-dd") are calendar days in the user's zone; arithmetic on them is zone-free.
const addDays = (key: string, n: number) => {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const weekday = (key: string) => new Date(`${key}T12:00:00Z`).getUTCDay(); // 0 = Sunday
const startOfWeek = (key: string) => addDays(key, -weekday(key));
const keyLabel = (key: string, pattern: string) => fmt(`${key}T12:00:00Z`, pattern, "UTC");
const SHORT: Record<Platform, string> = { x: "X", instagram: "IG", facebook: "FB" };
const isEditable = (s: ScheduleItem) => !["published", "cancelled", "partial"].includes(s.status);

const CARD_TONE: Record<string, string> = {
  published: "border-ok-tint-border bg-ok-tint",
  partial: "border-danger-border bg-danger-tint",
  failed: "border-danger-border bg-danger-tint",
  unknown: "border-warn-tint-border bg-warn-tint",
  cancelled: "border-line bg-surface-2",
};
const STATUS_FG: Record<string, string> = {
  ok: "text-ok-fg",
  danger: "text-danger-fg",
  warn: "text-warn-fg",
  info: "text-info-fg",
  active: "text-active-fg",
  neutral: "text-ink-2",
};

function statusText(s: ScheduleItem) {
  const meta = POST_META[s.status] ?? POST_META.scheduled!;
  if (s.status === "partial") return { ...meta, label: `Partial · ${s.failedTargets.length} failed` };
  if (s.status === "scheduled" && s.revisionStatus && s.revisionStatus !== "approved")
    return { ...meta, label: "Scheduled · editing" };
  return meta;
}

export function Component() {
  const tz = useTz();
  const mobile = useIsMobile();
  const desktop = useIsDesktop();
  const [params, setParams] = useSearchParams();
  const today = dayKey(now(), tz);
  const view = (params.get("view") as View | null) ?? (mobile ? "list" : "week");
  const anchor = params.get("date") ?? today;
  const account = (params.get("account") as Platform | null) ?? "";
  const league = params.get("league") ?? "";
  const selectedId = params.get("post");
  const set = (patchParams: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patchParams)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };

  const range = useMemo(() => {
    if (view === "month") {
      const first = `${anchor.slice(0, 8)}01`;
      const start = startOfWeek(first);
      return { start, days: 42 };
    }
    return { start: startOfWeek(anchor), days: view === "list" ? 14 : 7 };
  }, [view, anchor]);
  const end = addDays(range.start, range.days);
  const q = useQuery({
    queryKey: ["schedule", range.start, end, account],
    queryFn: () =>
      get<{ items: ScheduleItem[] }>(
        `/schedule${qs({ from: zonedToUtcIso(range.start, "00:00", tz), to: zonedToUtcIso(end, "00:00", tz), account })}`,
      ),
    refetchInterval: 30_000,
  });
  const accounts = useQuery({
    queryKey: ["accounts"],
    queryFn: () => get<{ items: SocialAccount[] }>("/accounts"),
    staleTime: 30_000,
  }).data?.items;
  const items = (q.data?.items ?? []).filter((s) => !league || s.league === league);
  const leagues = [...new Set((q.data?.items ?? []).map((s) => s.league))];
  const byDay = useMemo(() => {
    const m = new Map<string, ScheduleItem[]>();
    for (const s of items) m.set(dayKey(s.at, tz), [...(m.get(dayKey(s.at, tz)) ?? []), s]);
    return m;
  }, [items, tz]);
  const selected = items.find((s) => s.id === selectedId) ?? q.data?.items.find((s) => s.id === selectedId);

  const step = (dir: -1 | 1) => {
    if (view === "month") {
      const d = new Date(`${anchor.slice(0, 8)}01T12:00:00Z`);
      d.setUTCMonth(d.getUTCMonth() + dir);
      set({ date: d.toISOString().slice(0, 10) });
    } else set({ date: addDays(anchor, dir * 7) });
  };
  const unit = view === "month" ? "month" : "week";
  const lastDay = addDays(range.start, range.days - 1);
  const rangeLabel =
    view === "month"
      ? keyLabel(anchor, "MMMM yyyy")
      : `${keyLabel(range.start, "d")}${keyLabel(range.start, "MMM") !== keyLabel(lastDay, "MMM") ? ` ${keyLabel(range.start, "MMM")}` : ""} – ${keyLabel(lastDay, "d MMM yyyy")}`;

  // Optional drag sugar: dropping on a day keeps the time. The form in the panel is the primary path.
  const qc = useQueryClient();
  const toast = useToast();
  const canManage = useCan("publish.manage");
  const move = useMutation({
    mutationFn: ({ id, at }: { id: string; at: string }) => patch<ScheduledPost>(`/schedule/${id}`, { at }),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["schedule"] });
      toast({ title: `Rescheduled to ${fmt(r.at, "EEE d MMM", tz)}, ${timeWithZone(r.at, tz)}` });
    },
    onError: (e) => toast({ title: "Couldn’t reschedule", body: errorMessage(e), tone: "error" }),
  });
  const onDrop = (day: string) => (e: DragEvent) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/x-post");
    const s = items.find((x) => x.id === id);
    if (!s || dayKey(s.at, tz) === day) return;
    move.mutate({ id, at: zonedToUtcIso(day, fmt(s.at, "HH:mm", tz), tz) });
  };

  const card = (s: ScheduleItem, compact = false) => {
    const meta = statusText(s);
    const sel = s.id === selectedId;
    return (
      <button
        key={s.id}
        type="button"
        draggable={canManage && isEditable(s)}
        onDragStart={(e) => e.dataTransfer.setData("text/x-post", s.id)}
        aria-expanded={sel}
        aria-controls={sel ? "post-panel" : undefined}
        onClick={() => set({ post: sel ? null : s.id })}
        className={cx(
          "flex w-full flex-col gap-1 rounded-[10px] border text-left text-sm text-ink",
          compact ? "px-2 py-1" : "px-2.5 py-2",
          sel
            ? "border-teal-action bg-teal-tint shadow-[0_0_0_1px_var(--teal-action)]"
            : (CARD_TONE[s.status] ?? "border-info-tint-border bg-info-bg"),
        )}
      >
        <Time at={s.at} className="font-bold" zoneClassName="text-muted" />
        <span className={cx("font-semibold leading-[1.3]", compact ? "line-clamp-1 text-sm" : "text-md")}>
          {s.title}
        </span>
        {!compact && (
          <>
            <span className="text-muted">
              <span className="sr-only">Targets: </span>
              {s.targets.map((t) => (s.targets.length === 1 ? PLATFORM_LABEL[t] : SHORT[t])).join(" · ")}
            </span>
            <span className={cx("inline-flex items-start gap-1.5 font-bold", STATUS_FG[meta.tone])}>
              <Dot tone={meta.tone} shape={meta.dot} size={6} className="mt-[5px]" />
              {meta.label}
            </span>
          </>
        )}
      </button>
    );
  };

  const header = (
    <PageHeader
      title="Calendar"
      subtitle={`${rangeLabel} · times in ${tz} (${zoneAbbr(tz)}, ${zoneOffset(tz)})`}
      actions={
        <>
          <IconButton label={`Previous ${unit}`} size={40} variant="secondary" onClick={() => step(-1)}>
            <ChevronLeft size={16} aria-hidden="true" />
          </IconButton>
          <Button size={40} onClick={() => set({ date: null })}>
            Today
          </Button>
          <IconButton label={`Next ${unit}`} size={40} variant="secondary" onClick={() => step(1)}>
            <ChevronRight size={16} aria-hidden="true" />
          </IconButton>
          <SegmentedControl<View>
            label="View"
            value={view}
            onChange={(v) => set({ view: v })}
            size={34}
            options={[
              { value: "week", label: "Week" },
              { value: "month", label: "Month" },
              { value: "list", label: "List" },
            ]}
          />
          <Select
            aria-label="Account filter"
            className="w-auto font-medium"
            value={account}
            onChange={(e) => set({ account: e.target.value || null })}
          >
            <option value="">All accounts</option>
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {PLATFORM_LABEL[p]}
              </option>
            ))}
          </Select>
          <Select
            aria-label="League filter"
            className="w-auto font-medium"
            value={league}
            onChange={(e) => set({ league: e.target.value || null })}
          >
            <option value="">All leagues</option>
            {(leagues.length ? leagues : ["Continental League"]).map((l) => (
              <option key={l}>{l}</option>
            ))}
          </Select>
        </>
      }
    />
  );

  const body = q.isPending ? (
    <SkeletonCard />
  ) : q.isError ? (
    <ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} />
  ) : view === "week" ? (
    <div className="min-w-0 overflow-x-auto rounded-[16px] border border-line bg-surface">
      <div
        role="list"
        aria-label={`Week of ${keyLabel(range.start, "d MMMM")}`}
        className="grid min-w-[840px] grid-cols-7"
      >
        {Array.from({ length: 7 }, (_, i) => addDays(range.start, i)).map((day) => {
          const isToday = day === today;
          const posts = byDay.get(day) ?? [];
          return (
            <div
              role="listitem"
              key={day}
              aria-label={`${keyLabel(day, "EEEE d MMMM")}${isToday ? ", today" : ""}, ${plural(posts.length, "post")}`}
              onDragOver={(e) => canManage && e.preventDefault()}
              onDrop={onDrop(day)}
              className={cx(
                "flex min-h-[640px] flex-col border-r border-line-soft last:border-r-0",
                isToday && "bg-today",
              )}
            >
              <div className="flex flex-col gap-0.5 border-b border-line-soft p-3" aria-hidden="true">
                <span className="text-sm font-semibold uppercase tracking-[0.06em] text-muted">
                  {keyLabel(day, "EEE")}
                </span>
                <span
                  className={cx(
                    "tabular font-display text-h2-lg font-extrabold",
                    isToday ? "text-teal-action" : "text-ink",
                  )}
                >
                  {keyLabel(day, "d")}
                </span>
              </div>
              <div className="flex flex-col gap-2 p-2">{posts.map((s) => card(s))}</div>
            </div>
          );
        })}
      </div>
    </div>
  ) : view === "month" ? (
    <div className="min-w-0 overflow-x-auto rounded-[16px] border border-line bg-surface">
      <div className="grid min-w-[720px] grid-cols-7 border-b border-line-soft" aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className="p-2 text-sm font-semibold uppercase tracking-[0.06em] text-muted">
            {keyLabel(addDays(range.start, i), "EEE")}
          </span>
        ))}
      </div>
      <div role="list" aria-label={keyLabel(anchor, "MMMM yyyy")} className="grid min-w-[720px] grid-cols-7">
        {Array.from({ length: 42 }, (_, i) => addDays(range.start, i)).map((day) => {
          const posts = byDay.get(day) ?? [];
          const other = day.slice(0, 7) !== anchor.slice(0, 7);
          return (
            <div
              role="listitem"
              key={day}
              aria-label={`${keyLabel(day, "EEEE d MMMM")}, ${plural(posts.length, "post")}`}
              onDragOver={(e) => canManage && e.preventDefault()}
              onDrop={onDrop(day)}
              className={cx(
                "flex min-h-[112px] flex-col gap-1 border-b border-r border-line-soft p-1.5",
                day === today && "bg-today",
                other && "bg-surface-2",
              )}
            >
              <span
                aria-hidden="true"
                className={cx(
                  "tabular px-1 text-md font-bold",
                  day === today ? "text-teal-action" : other ? "text-muted" : "text-ink",
                )}
              >
                {keyLabel(day, "d")}
              </span>
              {posts.slice(0, 3).map((s) => card(s, true))}
              {posts.length > 3 && (
                <button
                  type="button"
                  onClick={() => set({ view: "week", date: day })}
                  className="min-h-[32px] rounded-input px-1 text-left text-sm font-semibold text-teal-ink hover:bg-surface-2"
                >
                  +{posts.length - 3} more<span className="sr-only"> on {keyLabel(day, "d MMMM")}</span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  ) : (
    <ListView
      days={Array.from({ length: range.days }, (_, i) => addDays(range.start, i))}
      byDay={byDay}
      today={today}
      selectedId={selectedId}
      onSelect={(id) => set({ post: id === selectedId ? null : id })}
    />
  );

  const panel = selected && (
    <PostPanel
      key={selected.id}
      s={selected}
      accounts={accounts}
      tz={tz}
      onClose={() => set({ post: null })}
    />
  );

  return (
    <div className="flex flex-col gap-[18px]">
      {header}
      <div className="flex flex-wrap items-start gap-[18px]">
        <div className="min-w-0 flex-[3_1_640px]">{body}</div>
        {desktop && panel && <div className="min-w-[300px] max-w-[360px] flex-[1_1_300px]">{panel}</div>}
      </div>
      {!desktop && (
        <Drawer
          open={!!selected}
          onOpenChange={(o) => !o && set({ post: null })}
          title={selected?.title ?? "Scheduled post"}
          hideTitle
          side="right"
          width={420}
        >
          {panel}
        </Drawer>
      )}
    </div>
  );
}
Component.displayName = "CalendarPage";

function ListView({
  days,
  byDay,
  today,
  selectedId,
  onSelect,
}: {
  days: string[];
  byDay: Map<string, ScheduleItem[]>;
  today: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const withPosts = days.filter((d) => (byDay.get(d) ?? []).length > 0);
  if (!withPosts.length)
    return (
      <p className="m-0 rounded-card border border-dashed border-line-strong bg-surface p-5 text-muted">
        Nothing scheduled in these two weeks.
      </p>
    );
  return (
    <div className="flex flex-col gap-4">
      {withPosts.map((day) => (
        <section key={day} aria-labelledby={`d-${day}`} className="flex flex-col gap-2">
          <h2 id={`d-${day}`} className="m-0 text-md font-bold uppercase tracking-[0.06em] text-muted">
            {keyLabel(day, "EEEE d MMMM")}
            {day === today ? " · Today" : ""}
          </h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {byDay.get(day)!.map((s) => {
              const meta = statusText(s);
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    aria-expanded={s.id === selectedId}
                    onClick={() => onSelect(s.id)}
                    className={cx(
                      "flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-card border bg-surface p-3 text-left",
                      s.id === selectedId ? "border-teal-action" : "border-line hover:bg-surface-2",
                    )}
                  >
                    <Time at={s.at} className="w-[84px] font-bold" zoneClassName="text-muted" />
                    <span className="min-w-[160px] flex-1 font-semibold">{s.title}</span>
                    <span className="text-sm text-muted">{s.targets.map((t) => SHORT[t]).join(" · ")}</span>
                    <StatusBadge meta={meta} />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

// ─── Side panel: reschedule without drag ─────────────────────────────────
function warningText(w: ScheduleItem["warnings"][number], at: string, tz: string): string {
  const name = PLATFORM_LABEL[w.platform];
  if (w.tokenHealth === "rejected")
    return `${name} token was rejected. Reconnect it in Social Accounts or this target will fail.`;
  if (w.tokenHealth === "expired") return `${name} token has expired. Reconnect before this slot.`;
  if (w.tokenExpiresAt) {
    const d = daysUntil(w.tokenExpiresAt);
    const fine = Date.parse(w.tokenExpiresAt) > Date.parse(at);
    return `${name} token expires in ${plural(Math.max(d, 0), "day")}. ${fine ? `This slot is fine; reconnect before ${fmt(w.tokenExpiresAt, "EEEE", tz)}.` : "That’s before this slot: reconnect first."}`;
  }
  return `${name} token needs attention.`;
}

function PostPanel({
  s,
  accounts,
  tz,
  onClose,
}: {
  s: ScheduleItem;
  accounts?: SocialAccount[];
  tz: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const canManage = useCan("publish.manage");
  const editable = canManage && isEditable(s);
  const initial = scheduleFromIso(s.at, tz, s.targets);
  const [v, setV] = useState<ScheduleValue>(initial);
  const [confirmCancel, setConfirmCancel] = useState(false);
  useEffect(() => setV(scheduleFromIso(s.at, tz, s.targets)), [s.at, s.targets, tz]);
  const changed =
    v.date !== initial.date || v.time !== initial.time || v.targets.join() !== initial.targets.join();
  const problem = changed ? scheduleError(v, tz) : undefined;
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["schedule"] });
    void qc.invalidateQueries({ queryKey: ["queue"] });
    void qc.invalidateQueries({ queryKey: qk.navCounts });
  };
  const save = useMutation({
    mutationFn: () =>
      patch<ScheduledPost>(`/schedule/${s.id}`, { at: scheduleToIso(v, tz), targets: v.targets }),
    onSuccess: (r) => {
      invalidate();
      toast({
        title: "Schedule saved",
        body: `${fmt(r.at, "EEE d MMM", tz)}, ${timeWithZone(r.at, tz)} · ${r.targets.map((t) => PLATFORM_LABEL[t]).join(", ")}`,
      });
    },
  });
  const cancel = useMutation({
    mutationFn: () => post<{ cancelled: number }>(`/schedule/${s.id}/cancel`),
    onSuccess: (r) => {
      setConfirmCancel(false);
      invalidate();
      toast({
        title: "Post cancelled",
        body: `${plural(r.cancelled, "delivery", "deliveries")} won’t go out.`,
      });
      onClose();
    },
  });
  const pending = s.jobs.filter((j) => j.status === "scheduled" || j.status === "queued").length;
  const revOk = s.revisionStatus === "approved";

  return (
    <section
      id="post-panel"
      aria-labelledby="post-panel-h"
      className="flex flex-col gap-3.5 rounded-[16px] border border-line bg-surface p-[18px] shadow-drawer"
    >
      <div className="flex flex-col gap-1">
        <span className="text-sm font-semibold text-muted">Scheduled post</span>
        <h2 id="post-panel-h" className="m-0 font-display text-h2 font-extrabold">
          {s.title}
        </h2>
        <span className={cx("text-md font-semibold", revOk ? "text-ok-fg" : "text-warn-fg")}>
          {s.revisionStatus
            ? `${s.revisionStatus === "approved" ? "Approved" : s.revisionStatus === "in_review" ? "In review" : s.revisionStatus.replace("_", " ")} · revision ${s.revisionNumber}`
            : "Revision unavailable"}
        </span>
        {s.draftId && (
          <Link to={`/studio/${s.draftId}`} className="text-md font-semibold">
            Open draft
          </Link>
        )}
      </div>

      {!isEditable(s) ? (
        <>
          <StatusBadge meta={statusText(s)} size="md" />
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {s.jobs
              .filter((j) => s.targets.includes(j.platform))
              .map((j) => (
                <li key={j.id} className="flex items-center justify-between gap-2 text-md">
                  <span>
                    {PLATFORM_LABEL[j.platform]}
                    {j.lastError && <span className="block text-sm text-danger-fg">{j.lastError}</span>}
                  </span>
                  <StatusBadge domain="delivery" status={j.status} />
                </li>
              ))}
          </ul>
          <Link to="/queue" className="text-md font-semibold">
            Open in Publish Queue
          </Link>
        </>
      ) : (
        <>
          <fieldset disabled={!editable} className="m-0 min-w-0 border-0 p-0">
            <legend className="sr-only">Reschedule</legend>
            <ScheduleFields
              value={v}
              onChange={setV}
              tz={tz}
              available={PLATFORMS}
              targetNote={(p) => {
                const a = accounts?.find((x) => x.platform === p);
                return a ? channelName(a) : "Not connected";
              }}
              error={problem}
            />
          </fieldset>
          {s.warnings.map((w) => (
            <p
              key={w.accountId}
              className="m-0 rounded-[10px] bg-warn-bg px-3 py-2.5 text-md leading-[1.45] text-warn-ink-2"
            >
              {warningText(w, s.at, tz)}
            </p>
          ))}
          {(save.error || cancel.error) && (
            <Alert tone="danger" live="alert">
              {errorMessage(save.error ?? cancel.error)}
            </Alert>
          )}
          {editable ? (
            <div className="flex gap-2">
              <Button
                variant="primary"
                size={44}
                className="flex-1 rounded-[10px] font-bold"
                disabled={!changed || !!problem}
                loading={save.isPending}
                onClick={() => save.mutate()}
              >
                Save schedule
              </Button>
              <Button
                variant="destructive"
                size={44}
                className="rounded-[10px]"
                onClick={() => setConfirmCancel(true)}
              >
                Cancel post…
              </Button>
            </div>
          ) : (
            <p className="m-0 text-md text-muted">Only Approvers and Owners can reschedule.</p>
          )}
        </>
      )}
      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title={`Cancel “${s.title}”?`}
        consequences={[
          `${plural(pending, "scheduled delivery", "scheduled deliveries")} (${s.targets.map((t) => PLATFORM_LABEL[t]).join(", ")}) won’t go out.`,
          "The approved revision stays in the draft’s history.",
          "To publish it later, it has to be scheduled again from Approvals.",
        ]}
        confirmLabel="Cancel post"
        onConfirm={() => cancel.mutate()}
        pending={cancel.isPending}
        error={cancel.error ? errorMessage(cancel.error) : undefined}
      />
    </section>
  );
}
