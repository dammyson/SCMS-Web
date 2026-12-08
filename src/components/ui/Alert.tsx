import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, WifiOff } from "lucide-react";
import { cx } from "@/lib/format";
import { Button } from "./Button";

type Tone = "info" | "warn" | "danger" | "ok" | "teal";

const TONE: Record<Tone, string> = {
  info: "bg-info-bg text-info-fg border-info-tint-border",
  warn: "bg-warn-bg text-warn-ink-2 border-warn-border",
  danger: "bg-danger-bg text-danger-ink border-danger-border",
  ok: "bg-ok-tint text-ok-fg border-ok-tint-border",
  teal: "bg-teal-tint text-teal-ink border-teal-border",
};
const ICON: Record<Tone, ReactNode> = {
  info: <Info size={20} aria-hidden="true" />,
  warn: <AlertTriangle size={20} aria-hidden="true" />,
  danger: <AlertTriangle size={20} aria-hidden="true" />,
  ok: <CheckCircle2 size={20} aria-hidden="true" />,
  teal: <Info size={20} aria-hidden="true" />,
};

export function Alert({
  tone = "info",
  title,
  children,
  action,
  icon = true,
  live = "status",
  className,
}: {
  tone?: Tone;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  icon?: boolean;
  /** "alert" interrupts screen readers; "status" is polite; "none" for static notes. */
  live?: "alert" | "status" | "none";
  className?: string;
}) {
  return (
    <div
      role={live === "none" ? undefined : live}
      className={cx(
        "flex flex-wrap items-start gap-3 rounded-[12px] border px-4 py-3.5 text-md leading-normal",
        TONE[tone],
        className,
      )}
    >
      {icon && <span className="mt-px shrink-0">{ICON[tone]}</span>}
      <div className="min-w-[200px] flex-1">
        {title && <strong className="font-bold">{title} </strong>}
        {children}
      </div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}

/** 403 handled inline, as in the brand sheet. */
export function ForbiddenInline({ message, className }: { message?: string; className?: string }) {
  return (
    <div
      role="alert"
      className={cx(
        "flex gap-3 rounded-card bg-danger-bg px-4 py-3.5 text-md leading-normal text-danger-ink",
        className,
      )}
    >
      <ShieldAlert size={18} aria-hidden="true" className="mt-px shrink-0" />
      <p className="m-0">
        <strong>You don’t have permission to do that.</strong>{" "}
        {message ?? "The server refused (403). Ask an Owner to change your role."}
      </p>
    </div>
  );
}

export function ErrorState({
  title = "This didn’t load",
  message,
  onRetry,
  className,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cx(
        "flex flex-col items-start gap-2 rounded-card border border-danger-border bg-danger-tint p-5",
        className,
      )}
    >
      <strong className="text-danger-ink">{title}</strong>
      <span className="text-md text-ink-2">{message ?? "The server had a problem. Your work is safe."}</span>
      {onRetry && (
        <Button size={36} onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function OfflineBanner() {
  return (
    <div
      role="status"
      className="flex items-center gap-2 bg-warn-bg px-4 py-2 text-md font-semibold text-warn-ink-2"
    >
      <WifiOff size={16} aria-hidden="true" />
      You’re offline — changes will sync when you reconnect.
    </div>
  );
}
