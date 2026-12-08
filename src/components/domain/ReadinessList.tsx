import { Check } from "lucide-react";
import type { ReadinessCheck } from "@/types/domain";
import { cx } from "@/lib/format";

/**
 * Pre-submit checks. Mark shape carries the meaning as well as colour:
 * circle ✓ = passed, square ! = blocking failure, circle i = information only.
 */
export function ReadinessList({ checks, className }: { checks: ReadinessCheck[]; className?: string }) {
  return (
    <ul className={cx("m-0 flex list-none flex-col gap-2 p-0", className)}>
      {checks.map((c) => {
        const state = c.passed ? (c.blocking ? "ok" : "info") : c.blocking ? "fail" : "info";
        return (
          <li key={c.key} className="flex items-start gap-2.5 text-md">
            <span
              aria-hidden="true"
              className={cx(
                "mt-px flex h-[18px] w-[18px] flex-none items-center justify-center text-xs font-extrabold text-white",
                state === "ok" && "rounded-full bg-ok-fg",
                state === "fail" && "rounded-[3px] bg-danger-fg",
                state === "info" && "rounded-full bg-info-fg",
              )}
            >
              {state === "ok" ? <Check size={12} strokeWidth={3.2} /> : state === "fail" ? "!" : "i"}
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-semibold text-ink">
                {c.label}
                <span className="sr-only">
                  {state === "ok" ? ": passed" : state === "fail" ? ": not ready" : ": note"}
                </span>
              </span>
              <span className={state === "fail" ? "text-danger-fg" : "text-muted"}>{c.detail}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
