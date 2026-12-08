import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "@/lib/format";

export function Card({
  className,
  radius = "panel",
  padding = "p-5",
  ...rest
}: HTMLAttributes<HTMLElement> & {
  radius?: "card" | "panel" | "sheet";
  padding?: string;
  as?: "section" | "div" | "article" | "aside";
}) {
  const { as: As = "section", ...props } = rest as { as?: "section" } & HTMLAttributes<HTMLElement>;
  return (
    <As
      className={cx(
        "flex flex-col border border-line bg-surface",
        radius === "card" ? "rounded-card" : radius === "sheet" ? "rounded-sheet" : "rounded-panel",
        padding,
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({
  title,
  id,
  action,
  level = 2,
  className,
  size = "h2",
}: {
  title: ReactNode;
  id?: string;
  action?: ReactNode;
  level?: 2 | 3;
  className?: string;
  size?: "h2" | "h3";
}) {
  const H = level === 2 ? "h2" : "h3";
  return (
    <div className={cx("flex items-center justify-between gap-3", className)}>
      <H id={id} className={cx("m-0 font-display font-extrabold", size === "h2" ? "text-h2" : "text-h3")}>
        {title}
      </H>
      {action}
    </div>
  );
}
