import { cx, initials } from "@/lib/format";

export function Avatar({
  name,
  size = 32,
  className,
}: {
  name: string;
  size?: 28 | 32 | 44 | 72;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-avatar font-bold text-white",
        size === 28 && "h-7 w-7 text-xs",
        size === 32 && "h-8 w-8 text-sm",
        size === 44 && "h-11 w-11 text-base",
        size === 72 && "h-[72px] w-[72px] font-display text-h2-lg font-extrabold",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
