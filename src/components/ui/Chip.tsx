import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "@/lib/format";

export const chipClass = (on: boolean, size: 32 | 36 | 38 | 40 = 40, dark = false) =>
  cx(
    "relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-md font-semibold transition-colors after:absolute after:content-['']",
    size === 40 && "h-10 after:-inset-[2px]",
    size === 38 && "h-[38px] px-3.5 after:-inset-[3px]",
    size === 36 && "h-9 after:-inset-1",
    size === 32 && "h-8 after:-inset-[6px]",
    dark
      ? on
        ? "border-transparent bg-white text-graphite-900"
        : "border-on-dark-line bg-transparent text-nav-text hover:bg-graphite-700"
      : on
        ? "border-graphite-900 bg-graphite-900 text-white"
        : "border-line-input bg-surface text-ink hover:bg-surface-2",
  );

/** Toggle chip (aria-pressed). */
export function FilterChip({
  pressed,
  onPressedChange,
  children,
  size,
  dark,
  count,
}: {
  pressed: boolean;
  onPressedChange: (v: boolean) => void;
  children: ReactNode;
  size?: 32 | 36 | 38 | 40;
  dark?: boolean;
  count?: number;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={() => onPressedChange(!pressed)}
      className={chipClass(pressed, size, dark)}
    >
      {children}
      {count !== undefined && <span className="tabular opacity-75">{count}</span>}
    </button>
  );
}

export interface ChipOption {
  value: string;
  label: string;
}

/** Filter chip that opens a Popover multi-select. Shows "Label: value" when set. */
export function ChipSelect({
  label,
  options,
  value,
  onChange,
  single,
  emptyLabel,
}: {
  label: string;
  options: ChipOption[];
  value: string[];
  onChange: (v: string[]) => void;
  single?: boolean;
  /** Label when nothing is selected (e.g. "Status: Open"). */
  emptyLabel?: string;
}) {
  const active = value.length > 0;
  const shown = active
    ? `${label}: ${value.length === 1 ? (options.find((o) => o.value === value[0])?.label ?? value[0]) : `${value.length} selected`}`
    : (emptyLabel ?? label);
  return (
    <Popover.Root>
      <Popover.Trigger
        className={chipClass(active)}
        aria-label={`${shown}. Change ${label.toLowerCase()} filter`}
      >
        {shown}
        <ChevronDown size={16} aria-hidden="true" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          className="z-50 min-w-[220px] rounded-card border border-line bg-surface p-1.5 shadow-drawer"
        >
          <div role="group" aria-label={`${label} filter`} className="flex flex-col">
            {options.map((o) => {
              const on = value.includes(o.value);
              return (
                <button
                  key={o.value}
                  type="button"
                  role={single ? "menuitemradio" : "menuitemcheckbox"}
                  aria-checked={on}
                  onClick={() =>
                    onChange(
                      single
                        ? on
                          ? []
                          : [o.value]
                        : on
                          ? value.filter((v) => v !== o.value)
                          : [...value, o.value],
                    )
                  }
                  className="flex min-h-[40px] items-center justify-between gap-3 rounded-input px-3 text-left text-base hover:bg-surface-2"
                >
                  {o.label}
                  <span
                    aria-hidden="true"
                    className={cx(
                      "flex h-[18px] w-[18px] items-center justify-center rounded-[4px] border-2",
                      on ? "border-teal-action bg-teal-action text-on-action" : "border-line-strong",
                    )}
                  >
                    {on && <Check size={12} strokeWidth={3} />}
                  </span>
                </button>
              );
            })}
          </div>
          {active && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="mt-1 h-9 w-full rounded-input text-md font-semibold text-teal-action hover:bg-teal-tint"
            >
              Clear {label.toLowerCase()}
            </button>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Segmented control (Today / 24 h / 7 days; Week / Month / List). aria-pressed buttons in a group. */
export function SegmentedControl<T extends string>({
  label,
  value,
  onChange,
  options,
  size = 36,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string }>;
  size?: 34 | 36;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex rounded-button border border-line-input bg-surface p-[3px]"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            "relative rounded-[7px] px-3.5 text-md font-semibold after:absolute after:-inset-y-1 after:inset-x-0 after:content-['']",
            size === 36 ? "h-9" : "h-[34px] px-3",
            o.value === value ? "bg-graphite-900 text-white" : "bg-transparent text-ink-2 hover:bg-surface-2",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
