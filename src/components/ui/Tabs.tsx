import * as RTabs from "@radix-ui/react-tabs";
import type { ReactNode } from "react";
import { cx } from "@/lib/format";

export const Tabs = RTabs.Root;
export const TabsContent = ({ className, ...p }: RTabs.TabsContentProps) => (
  <RTabs.Content className={cx("focus-visible:outline-offset-4", className)} {...p} />
);

/** Underline tabs (platform tabs, mobile review panels). Arrow keys move between tabs. */
export function TabsList({
  label,
  items,
  className,
  grid,
}: {
  label: string;
  items: Array<{ value: string; label: ReactNode }>;
  className?: string;
  grid?: boolean;
}) {
  return (
    <RTabs.List
      aria-label={label}
      className={cx(grid ? "grid" : "flex gap-1", "border-b border-line", className)}
      style={grid ? { gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` } : undefined}
    >
      {items.map((t) => (
        <RTabs.Trigger
          key={t.value}
          value={t.value}
          className="h-11 px-3.5 text-base font-semibold text-muted data-[state=active]:text-teal-ink data-[state=active]:shadow-[inset_0_-3px_0_var(--teal-action)] hover:text-ink"
        >
          {t.label}
        </RTabs.Trigger>
      ))}
    </RTabs.List>
  );
}

/** Pill-style tab list (Notifications filters). */
export function PillTabsList({
  label,
  items,
}: {
  label: string;
  items: Array<{ value: string; label: ReactNode; count?: number }>;
}) {
  return (
    <RTabs.List aria-label={label} className="flex flex-wrap gap-1.5">
      {items.map((t) => (
        <RTabs.Trigger
          key={t.value}
          value={t.value}
          className="relative inline-flex h-[38px] items-center gap-1.5 rounded-full border border-line-input bg-surface px-3.5 text-md font-semibold text-ink after:absolute after:-inset-[3px] after:content-[''] hover:bg-surface-2 data-[state=active]:border-graphite-900 data-[state=active]:bg-graphite-900 data-[state=active]:text-white"
        >
          {t.label}
          {t.count !== undefined && <span className="tabular opacity-75">{t.count}</span>}
        </RTabs.Trigger>
      ))}
    </RTabs.List>
  );
}
