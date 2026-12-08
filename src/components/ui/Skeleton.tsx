import { cx } from "@/lib/format";

export function Skeleton({ className, w, h = 12 }: { className?: string; w?: string; h?: number }) {
  return (
    <span
      aria-hidden="true"
      className={cx("block animate-shimmer rounded-[6px] bg-skeleton", className)}
      style={{ width: w, height: h }}
    />
  );
}

/** Card-shaped loading block with an accessible label. */
export function SkeletonCard({
  lines = 3,
  className,
  label = "Loading",
}: {
  lines?: number;
  className?: string;
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-label={label}
      className={cx("flex flex-col gap-2.5 rounded-card border border-line-card bg-surface p-4", className)}
    >
      <Skeleton w="70%" h={14} />
      {Array.from({ length: lines - 1 }, (_, i) => (
        <Skeleton key={i} w={`${55 - i * 10}%`} />
      ))}
    </div>
  );
}

export function PageSkeleton({ label = "Loading page" }: { label?: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-4">
      <Skeleton w="240px" h={40} className="rounded-button" />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} h={110} className="rounded-card bg-surface" />
        ))}
      </div>
      <Skeleton h={380} className="rounded-panel bg-surface" />
    </div>
  );
}
