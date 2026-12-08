import type { ActivityEntry } from "@/types/domain";
import { cx } from "@/lib/format";
import { timeWithZone } from "@/lib/time";

/** Ring colour hints the kind of event; the verb in the text carries the meaning. */
function ring(action: string) {
  if (/fail|unreachable|reject/i.test(action))
    return /unreachable/i.test(action) ? "border-warn-fg" : "border-danger-fg";
  if (/approved|published|resumed/i.test(action)) return "border-ok-fg";
  if (/submitted|created|signed/i.test(action)) return "border-teal-action";
  if (/paused/i.test(action)) return "border-danger-fg";
  return "border-neutral-fg";
}

export function ActivityList({ items, tz }: { items: ActivityEntry[]; tz: string }) {
  return (
    <ol className="m-0 flex list-none flex-col p-0">
      {items.map((a) => (
        <li key={a.id} className="relative flex gap-3 pb-3.5">
          <span
            aria-hidden="true"
            className={cx("mt-1 h-2.5 w-2.5 flex-none rounded-full border-2 bg-surface", ring(a.action))}
          />
          <span className="flex flex-col gap-0.5">
            <span className="leading-[1.4]">
              <strong className="font-semibold">{a.actorLabel}</strong> {a.action}
            </span>
            <span className="tabular text-sm text-muted">{timeWithZone(a.at, tz)}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
