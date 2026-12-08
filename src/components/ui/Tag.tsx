import type { ReactNode } from "react";
import { cx } from "@/lib/format";

/** Small 5px-radius label ("Tier 1", "Result"). */
export function Tag({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "warn" | "teal";
  className?: string;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-tag px-1.5 py-px text-sm font-semibold",
        tone === "neutral" && "bg-neutral-bg text-ink-2",
        tone === "warn" && "bg-warn-bg text-warn-fg",
        tone === "teal" && "bg-teal-tint text-teal-ink",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Rounded pill label ("Football · Continental League", "Draft · Revision 2"). */
export function Pill({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "info" | "teal" | "ok" | "danger" | "warn";
  className?: string;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-[3px] text-sm font-semibold",
        tone === "neutral" && "bg-neutral-bg text-ink-2",
        tone === "info" && "bg-info-bg text-info-fg",
        tone === "teal" && "bg-teal-tint text-teal-ink",
        tone === "ok" && "bg-ok-bg text-ok-fg",
        tone === "danger" && "bg-danger-bg text-danger-fg",
        tone === "warn" && "bg-warn-bg text-warn-fg",
        className,
      )}
    >
      {children}
    </span>
  );
}
