import type { ReactNode } from "react";
import { cx } from "@/lib/format";

/** Eyebrow · H1 (Archivo 800 34) · subtitle · actions right, wrapping under on narrow widths. */
export function PageHeader({
  title,
  eyebrow,
  subtitle,
  actions,
  breadcrumb,
  size = "h1",
  align = "end",
  className,
}: {
  title: ReactNode;
  eyebrow?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  breadcrumb?: ReactNode;
  size?: "h1" | "studio";
  align?: "end" | "center";
  className?: string;
}) {
  return (
    <div
      className={cx(
        "flex flex-wrap justify-between gap-4",
        align === "end" ? "items-end" : "items-center",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-1.5">
        {breadcrumb}
        {eyebrow && <p className="eyebrow m-0">{eyebrow}</p>}
        <h1
          className={cx(
            "m-0 font-display font-extrabold tracking-[-0.01em]",
            size === "h1" ? "text-[28px] leading-tight md:text-h1" : "text-[26px] leading-tight",
          )}
        >
          {title}
        </h1>
        {subtitle && <p className="m-0 text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Breadcrumb({ children }: { children: ReactNode }) {
  return (
    <nav aria-label="Breadcrumb" className="text-md text-muted">
      {children}
    </nav>
  );
}
