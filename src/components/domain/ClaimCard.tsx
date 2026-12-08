import * as Menu from "@radix-ui/react-dropdown-menu";
import { Check, MoreHorizontal } from "lucide-react";
import type { Claim, ClaimState } from "@/types/domain";
import { cx } from "@/lib/format";

const META: Record<
  ClaimState,
  { label: string; mark: string; card: string; markCls: string; labelCls: string }
> = {
  verified: {
    label: "Verified",
    mark: "✓",
    card: "border-line-soft bg-surface",
    markCls: "bg-ok-fg",
    labelCls: "text-ok-fg",
  },
  disputed: {
    label: "Disputed",
    mark: "!",
    card: "border-danger-border bg-danger-tint",
    markCls: "bg-danger-fg rounded-[4px]",
    labelCls: "text-danger-fg",
  },
  single_source: {
    label: "Single source",
    mark: "?",
    card: "border-warn-tint-border bg-warn-tint",
    markCls: "bg-warn-fg rounded-[7px]",
    labelCls: "text-warn-fg",
  },
};

/** One fact with its verification mark. The mark's shape and symbol carry meaning, not only colour. */
export function ClaimCard({
  claim,
  onSetState,
  compact,
}: {
  claim: Claim;
  onSetState?: (s: ClaimState) => void;
  compact?: boolean;
}) {
  const m = META[claim.state];
  return (
    <li className={cx("flex items-start gap-3 rounded-[12px] border", compact ? "p-3" : "p-3.5", m.card)}>
      <span
        aria-hidden="true"
        className={cx(
          "mt-px flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full text-md font-extrabold text-white",
          m.markCls,
        )}
      >
        {claim.state === "verified" ? <Check size={15} strokeWidth={3} /> : m.mark}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-semibold leading-[1.4] text-ink">{claim.text}</span>
        {claim.note && <span className="text-md text-ink-2">{claim.note}</span>}
        {claim.state !== "verified" && (
          <span className="text-sm font-semibold text-ink-2">Excluded from drafts</span>
        )}
      </span>
      <span className={cx("shrink-0 text-md font-bold", m.labelCls)}>{m.label}</span>
      {onSetState && (
        <Menu.Root>
          <Menu.Trigger
            aria-label={`Change state of “${claim.text}”`}
            className="relative -my-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-input text-ink-2 after:absolute after:-inset-1 after:content-[''] hover:bg-surface-2"
          >
            <MoreHorizontal size={18} aria-hidden="true" />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              align="end"
              sideOffset={4}
              className="z-50 min-w-[220px] rounded-card border border-line bg-surface p-1.5 shadow-drawer"
            >
              <Menu.Label className="px-3 py-1 text-sm text-muted">Mark this fact as</Menu.Label>
              {(Object.keys(META) as ClaimState[]).map((s) => (
                <Menu.Item
                  key={s}
                  disabled={s === claim.state}
                  onSelect={() => onSetState(s)}
                  className="flex min-h-[40px] cursor-pointer items-center justify-between rounded-input px-3 text-base outline-none data-[disabled]:cursor-default data-[disabled]:text-muted data-[highlighted]:bg-surface-2"
                >
                  {META[s].label}
                  {s === claim.state && <span className="text-sm">current</span>}
                </Menu.Item>
              ))}
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      )}
    </li>
  );
}
