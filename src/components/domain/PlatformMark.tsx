import { cx } from "@/lib/format";
import type { Platform } from "@/types/domain";

const SHORT: Record<Platform, string> = { x: "X", instagram: "IG", facebook: "FB" };

/** Square platform identity tile (graphite, Archivo 800). */
export function PlatformMark({
  platform,
  size = 36,
  className,
}: {
  platform: Platform;
  size?: 28 | 32 | 36 | 44;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex shrink-0 items-center justify-center bg-graphite-900 font-display font-extrabold text-white",
        size === 28 && "h-7 w-7 rounded-[7px] text-xs",
        size === 32 && "h-8 w-8 rounded-input text-sm",
        size === 36 && "h-9 w-9 rounded-button text-md",
        size === 44 && "h-11 w-11 rounded-[12px] text-base",
        className,
      )}
    >
      {SHORT[platform]}
    </span>
  );
}
