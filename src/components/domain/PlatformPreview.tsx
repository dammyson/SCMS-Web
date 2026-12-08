import { useEffect, useRef, useState, type ReactNode } from "react";
import { ScaledTemplate, type Fields } from "@/features/templates/templates";
import { cx } from "@/lib/format";
import type { Ratio, TemplateId } from "@/types/domain";

/** Tracks an element's content width (for scaling previews to fit a column). */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e!.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/**
 * The branded graphic at preview size. Uses the same template component as /render, so what's
 * previewed is what renders. Announced as one image with a text summary.
 */
export function ScoreCardPreview({
  templateId,
  ratio,
  fields,
  imageUrl,
  label,
  className,
}: {
  templateId: TemplateId;
  ratio: Ratio;
  fields: Fields;
  imageUrl?: string;
  label: string;
  className?: string;
}) {
  const [ref, w] = useWidth<HTMLDivElement>();
  return (
    <div
      ref={ref}
      role="img"
      aria-label={label}
      className={cx("w-full overflow-hidden rounded-[10px]", className)}
    >
      {w > 0 && (
        <ScaledTemplate width={w} templateId={templateId} ratio={ratio} fields={fields} imageUrl={imageUrl} />
      )}
    </div>
  );
}

/** A post as it would appear on a platform: account identity, caption, media, meta line. */
export function PlatformPreview({
  name,
  handle,
  caption,
  media,
  meta,
  metaTone = "muted",
}: {
  name: string;
  handle: string;
  caption: string;
  media?: ReactNode;
  meta?: ReactNode;
  metaTone?: "muted" | "danger";
}) {
  return (
    <div className="flex flex-col gap-2.5 rounded-card border border-line p-3.5">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-graphite-900"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path d="M4 4h7v16H4z" className="fill-teal-brand" />
            <path d="M14 4h6v7h-6z" className="fill-gfx-white" />
          </svg>
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-md font-bold text-ink">{name}</span>
          <span className="truncate text-sm text-muted">{handle}</span>
        </span>
      </div>
      <p className="m-0 whitespace-pre-line break-words text-base leading-[1.5] text-ink">
        {caption || <span className="text-muted">No caption yet</span>}
      </p>
      {media}
      {meta && (
        <span
          className={cx("text-sm", metaTone === "danger" ? "font-semibold text-danger-fg" : "text-muted")}
        >
          {meta}
        </span>
      )}
    </div>
  );
}
