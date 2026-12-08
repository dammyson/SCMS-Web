import { ArrowUpRight } from "lucide-react";
import { Tag } from "@/components/ui/Tag";
import { Time } from "@/components/ui/Time";
import { cx, rightsAllowReuse, RIGHTS_REUSE_LABEL } from "@/lib/format";
import type { Evidence } from "@/types/domain";

export function EvidenceItem({ ev }: { ev: Evidence }) {
  return (
    <li className="flex flex-col gap-1.5 border-t border-line-soft py-4 first:border-t-0 first:pt-0">
      <div className="flex items-start justify-between gap-3">
        <a
          href={ev.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-lg font-semibold"
        >
          {ev.sourceName}
          <ArrowUpRight size={14} aria-hidden="true" />
          <span className="sr-only"> (opens source in a new tab)</span>
        </a>
        <Tag>Tier {ev.tier}</Tag>
      </div>
      <p className="m-0 leading-normal text-ink">{ev.note}</p>
      <p className="m-0 flex flex-wrap gap-x-3 gap-y-1 text-md text-muted">
        <span>
          Published <Time at={ev.publishedAt} />
        </span>
        <span>
          Fetched <Time at={ev.fetchedAt} />
        </span>
        <span className={cx("font-semibold", rightsAllowReuse(ev.rights) ? "text-ok-fg" : "text-warn-fg")}>
          {RIGHTS_REUSE_LABEL[ev.rights]}
        </span>
      </p>
    </li>
  );
}
