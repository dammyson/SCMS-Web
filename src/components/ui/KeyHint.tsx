import type { ReactNode } from "react";
import { cx } from "@/lib/format";

export function KeyHint({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cx(
        "rounded-tag border border-line-input bg-surface px-1.5 py-0.5 font-body text-xs font-semibold text-ink-2",
        className,
      )}
    >
      {children}
    </kbd>
  );
}
