import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, AtSign, Check, CheckSquare, Info } from "lucide-react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { ErrorState } from "@/components/ui/Alert";
import { Button, ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { Tabs, TabsContent, PillTabsList } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { errorMessage, get, patch, post } from "@/lib/api";
import { cx } from "@/lib/format";
import { qk } from "@/lib/queries";
import { useTz } from "@/lib/session";
import { dayKey, dayLabel, fmt, timeWithZone } from "@/lib/time";
import { now } from "@/lib/clock";
import type { AppNotification, NotificationKind } from "@/types/domain";

type Filter = "all" | NotificationKind;
interface Resp {
  items: AppNotification[];
  counts: Record<Filter, number>;
  unread: number;
}
const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: "all", label: "All" },
  { value: "approvals", label: "Approvals" },
  { value: "mentions", label: "Mentions" },
  { value: "failures", label: "Failures" },
  { value: "system", label: "System" },
];

/** Icon, tint and action style by kind; "You approved" reads as a done state. */
function look(n: AppNotification) {
  if (n.kind === "failures")
    return { Icon: AlertTriangle, tile: "bg-danger-tint text-danger-fg", action: "danger" as const };
  if (n.kind === "approvals")
    return n.title.startsWith("You approved")
      ? { Icon: Check, tile: "bg-teal-tint text-teal-ink", action: "secondary" as const }
      : { Icon: CheckSquare, tile: "bg-teal-tint text-teal-ink", action: "primary" as const };
  if (n.kind === "mentions")
    return { Icon: AtSign, tile: "bg-info-bg text-info-fg", action: "secondary" as const };
  return /unreachable|failed|error/i.test(n.title)
    ? { Icon: AlertTriangle, tile: "bg-warn-bg text-warn-fg", action: "secondary" as const }
    : { Icon: Info, tile: "bg-warn-bg text-warn-fg", action: "secondary" as const };
}

export function Component() {
  const tz = useTz();
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const filter = (params.get("kind") as Filter | null) ?? "all";
  const q = useQuery({
    queryKey: ["notifications", filter],
    queryFn: () => get<Resp>(`/notifications?kind=${filter}`),
    refetchInterval: 30_000,
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["notifications"] });
    void qc.invalidateQueries({ queryKey: qk.navCounts });
  };
  const readAll = useMutation({
    mutationFn: () => post("/notifications/read-all"),
    onSuccess: () => {
      refresh();
      toast({ title: "All notifications marked as read" });
    },
    onError: (e) => toast({ title: "Couldn’t mark them read", body: errorMessage(e), tone: "error" }),
  });
  const open = useMutation({
    mutationFn: (n: AppNotification) =>
      n.read ? Promise.resolve(n) : patch<AppNotification>(`/notifications/${n.id}`, { read: true }),
    onSettled: (_r, _e, n) => {
      refresh();
      if (n.action?.href) navigate(n.action.href);
    },
  });

  const items = q.data?.items ?? [];
  const groups: Array<[string, AppNotification[]]> = [];
  for (const n of items) {
    const k = dayKey(n.createdAt, tz);
    const g = groups.find(([key]) => key === k);
    if (g) g[1].push(n);
    else groups.push([k, [n]]);
  }
  const today = dayKey(now(), tz);

  return (
    <div className="flex w-full max-w-[940px] flex-col gap-[18px]">
      <PageHeader
        title="Notifications"
        subtitle={q.data ? `${q.data.unread} unread · newest first` : " "}
        actions={
          <>
            <Button
              size={40}
              disabled={!q.data?.unread}
              loading={readAll.isPending}
              onClick={() => readAll.mutate()}
            >
              Mark all as read
            </Button>
            <ButtonLink to="/settings/notifications" size={40}>
              Preferences
            </ButtonLink>
          </>
        }
      />
      <Tabs
        value={filter}
        onValueChange={(v) => {
          const next = new URLSearchParams(params);
          if (v === "all") next.delete("kind");
          else next.set("kind", v);
          setParams(next, { replace: true });
        }}
      >
        <PillTabsList
          label="Filter notifications"
          items={FILTERS.map((f) => ({ ...f, count: q.data?.counts[f.value] ?? undefined }))}
        />
        {FILTERS.map((f) => (
          <TabsContent key={f.value} value={f.value} className="mt-[22px] flex flex-col gap-[18px]">
            {q.isPending ? (
              <SkeletonCard />
            ) : q.isError ? (
              <ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} />
            ) : items.length === 0 ? (
              <EmptyState center title="Nothing here">
                {filter === "all"
                  ? "You’re all caught up. New alerts appear here and in the bell."
                  : `No ${FILTERS.find((f) => f.value === filter)!.label.toLowerCase()} notifications.`}
              </EmptyState>
            ) : (
              groups.map(([key, list]) => (
                <section key={key} aria-labelledby={`ng-${key}`} className="flex flex-col gap-2">
                  <h2
                    id={`ng-${key}`}
                    className="m-0 text-sm font-semibold uppercase tracking-[0.08em] text-muted"
                  >
                    {dayLabel(`${key}T18:00:00Z`, tz)}
                  </h2>
                  <ul className="m-0 list-none overflow-hidden rounded-[16px] border border-line bg-surface p-0">
                    {list.map((n) => {
                      const l = look(n);
                      return (
                        <li
                          key={n.id}
                          className={cx(
                            "flex items-start gap-3.5 border-t border-line-soft px-[18px] py-4 first:border-t-0",
                            !n.read && "bg-row-unread",
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className={cx(
                              "flex h-[38px] w-[38px] flex-none items-center justify-center rounded-[11px]",
                              l.tile,
                            )}
                          >
                            <l.Icon size={18} strokeWidth={2} />
                          </span>
                          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                            <span className="leading-[1.45]">
                              <strong className="font-bold">{n.title}</strong>{" "}
                              <span className="text-ink-2">{n.body}</span>
                            </span>
                            <span className="flex flex-wrap items-center gap-2">
                              <time dateTime={n.createdAt} className="tabular text-sm text-muted">
                                {key === today
                                  ? timeWithZone(n.createdAt, tz)
                                  : `${fmt(n.createdAt, "EEE", tz)} ${timeWithZone(n.createdAt, tz)}`}
                              </time>
                              {n.action && (
                                <Button
                                  size={32}
                                  variant={l.action}
                                  className="text-sm"
                                  onClick={() => open.mutate(n)}
                                >
                                  {n.action.label}
                                </Button>
                              )}
                            </span>
                          </div>
                          {!n.read && (
                            <>
                              <span
                                aria-hidden="true"
                                className="mt-1.5 h-2.5 w-2.5 flex-none rounded-full bg-teal-action"
                              />
                              <span className="sr-only">Unread</span>
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))
            )}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
Component.displayName = "NotificationsPage";
