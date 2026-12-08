import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { cx, PLATFORM_SHORT, plural } from "@/lib/format";
import { useCan } from "@/lib/session";
import { dayLabel, daysUntil, timeWithZone } from "@/lib/time";
import type { SocialAccount } from "@/types/domain";

type Account = SocialAccount & { failedCount: number; waitingCount: number };

export function accountHealth(a: Account) {
  if (a.tokenHealth === "rejected" || a.tokenHealth === "expired")
    return { label: "Action needed", tone: "danger", dot: "square" } as const;
  if (a.paused) return { label: "Paused", tone: "warn", dot: "rsquare" } as const;
  if (a.tokenHealth === "expiring") return { label: "Expiring soon", tone: "warn", dot: "rsquare" } as const;
  return { label: "Healthy", tone: "ok", dot: "circle" } as const;
}

/** One social account: identity, health, token (never the secret), last test, publishing summary, actions by role. */
export function AccountCard({
  account: a,
  tz,
  highlighted,
  result,
  busy,
  onTest,
  onReconnect,
  onPause,
  onDisconnect,
}: {
  account: Account;
  tz: string;
  highlighted?: boolean;
  result?: { ok: boolean; message: string };
  busy?: string;
  onTest: () => void;
  onReconnect: () => void;
  onPause: () => void;
  onDisconnect: () => void;
}) {
  const isOwner = useCan("admin.accounts");
  const canManage = useCan("publish.manage");
  const canPause = useCan("publish.pause");
  const health = accountHealth(a);
  const bad = health.tone === "danger";
  const days = a.tokenExpiresAt ? daysUntil(a.tokenExpiresAt) : undefined;
  const token = bad
    ? `${a.tokenHealth === "rejected" ? "Rejected" : "Expired"}${a.lastTestAt ? ` at ${timeWithZone(a.lastTestAt, tz)}` : ""}${days !== undefined && days >= 0 ? ` · expires in ${plural(days, "day")}` : ""}`
    : a.tokenHealth === "expiring"
      ? `Expiring · ${plural(Math.max(days ?? 0, 0), "day")} left`
      : `Valid${days !== undefined ? ` · renews in ${plural(days, "day")}` : ""}`;
  const test = a.lastTestAt
    ? `${dayLabel(a.lastTestAt, tz)} ${timeWithZone(a.lastTestAt, tz)} · ${a.lastTestResult === "failed" ? `failed${a.lastTestError ? ` (${a.lastTestError.replace(/^code /, "")})` : ""}` : "passed"}`
    : "Never tested";
  const publishing = a.paused
    ? `Paused · ${plural(a.scheduledCount, "delivery", "deliveries")} held`
    : bad && a.waitingCount
      ? `Failing · ${plural(a.waitingCount, "job")} waiting`
      : `Active · ${a.scheduledCount} scheduled`;
  const handle = a.handle;
  const name = a.platform === "instagram" ? a.displayName : a.displayName;

  return (
    <article
      id={`acc-${a.id}`}
      aria-labelledby={`acc-h-${a.id}`}
      className={cx(
        "flex flex-col gap-3.5 rounded-[16px] border bg-surface p-5",
        bad ? "border-danger-border" : "border-line",
        highlighted && "ring-2 ring-teal-action ring-offset-2",
      )}
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex h-11 w-11 flex-none items-center justify-center rounded-[12px] bg-graphite-900 font-display text-[15px] font-extrabold text-white"
        >
          {PLATFORM_SHORT[a.platform]}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 id={`acc-h-${a.id}`} className="m-0 text-h3 font-bold">
            {name}
          </h2>
          <span className="text-md text-muted">{handle}</span>
        </div>
        <StatusBadge meta={health} />
      </div>
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-2 text-md">
        <dt className="text-muted">Environment</dt>
        <dd className="m-0 font-semibold">{a.environment === "production" ? "Production" : "Sandbox"}</dd>
        <dt className="text-muted">Capabilities</dt>
        <dd className="m-0">
          {a.capabilities.join(", ").replace(/, ([A-Z])/g, (_m, c: string) => `, ${c.toLowerCase()}`)}
        </dd>
        <dt className="text-muted">Token</dt>
        <dd
          className={cx(
            "m-0 font-semibold",
            bad ? "text-danger-fg" : a.tokenHealth === "expiring" ? "text-warn-fg" : "text-ok-fg",
          )}
        >
          {token}
        </dd>
        <dt className="text-muted">Last test</dt>
        <dd className="tabular m-0">{test}</dd>
        <dt className="text-muted">Publishing</dt>
        <dd className="m-0">{publishing}</dd>
      </dl>
      <p
        role="status"
        aria-live="polite"
        className={cx("m-0 text-md font-semibold empty:hidden", result?.ok ? "text-ok-fg" : "text-danger-fg")}
      >
        {result?.message ?? ""}
      </p>
      {(isOwner || canManage || canPause) && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line-soft pt-3">
          {isOwner && (
            <Button
              size={40}
              variant={bad ? "primary" : "secondary"}
              onClick={onReconnect}
              loading={busy === "reconnect"}
            >
              {bad ? "Reconnect now" : "Reconnect"}
            </Button>
          )}
          {canManage && (
            <Button size={40} onClick={onTest} loading={busy === "test"}>
              Test connection
            </Button>
          )}
          {canPause && (
            <Button size={40} onClick={onPause} loading={busy === "pause" || busy === "resume"}>
              {a.paused ? "Resume" : "Pause"}
            </Button>
          )}
          {isOwner && (
            <Button size={40} variant="ghost-danger" className="ml-auto" onClick={onDisconnect}>
              Disconnect…
            </Button>
          )}
          {!isOwner && bad && (
            <span className="w-full text-md text-muted">Ask an Owner to reconnect this account.</span>
          )}
        </div>
      )}
    </article>
  );
}
