import type { ReactNode } from "react";
import { cx } from "@/lib/format";

export function EmptyState({
  title,
  children,
  action,
  className,
  center,
}: {
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
  center?: boolean;
}) {
  return (
    <div
      className={cx(
        "flex flex-col gap-1.5 rounded-card border border-dashed border-line-strong bg-surface p-5",
        center ? "items-center p-10 text-center" : "items-start",
        className,
      )}
    >
      <strong className="font-bold">{title}</strong>
      {children && <span className="text-md leading-snug text-muted">{children}</span>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
