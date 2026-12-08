import { ChevronLeft, ChevronRight } from "lucide-react";
import { cx } from "@/lib/format";

export function Pagination({
  page,
  pageCount,
  onPage,
  label = "Pagination",
}: {
  page: number;
  pageCount: number;
  onPage: (p: number) => void;
  label?: string;
}) {
  if (pageCount <= 1) return null;
  const pages = Array.from({ length: pageCount }, (_, i) => i + 1).filter(
    (p) => p === 1 || p === pageCount || Math.abs(p - page) <= 1,
  );
  const btn =
    "relative h-9 min-w-9 rounded-input px-2 text-md after:absolute after:-inset-1 after:content-['']";
  return (
    <nav aria-label={label} className="flex gap-1">
      <button
        type="button"
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        className={cx(
          btn,
          "flex items-center justify-center border border-line-input bg-surface text-ink-2 disabled:opacity-50",
        )}
      >
        <ChevronLeft size={16} aria-hidden="true" />
      </button>
      {pages.map((p, i) => (
        <span key={p} className="flex gap-1">
          {i > 0 && p - pages[i - 1]! > 1 && (
            <span className="flex h-9 items-center px-1 text-muted" aria-hidden="true">
              …
            </span>
          )}
          <button
            type="button"
            aria-current={p === page ? "page" : undefined}
            aria-label={`Page ${p}`}
            onClick={() => onPage(p)}
            className={cx(
              btn,
              p === page
                ? "bg-graphite-900 font-semibold text-white"
                : "border border-line-input bg-surface text-ink hover:bg-surface-2",
            )}
          >
            {p}
          </button>
        </span>
      ))}
      <button
        type="button"
        aria-label="Next page"
        disabled={page >= pageCount}
        onClick={() => onPage(page + 1)}
        className={cx(
          btn,
          "flex items-center justify-center border border-line-input bg-surface text-ink-2 disabled:opacity-50",
        )}
      >
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </nav>
  );
}
