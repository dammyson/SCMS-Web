import * as RCheckbox from "@radix-ui/react-checkbox";
import * as RSwitch from "@radix-ui/react-switch";
import * as RRadio from "@radix-ui/react-radio-group";
import { Check, Minus } from "lucide-react";
import { useId, type ReactNode } from "react";
import { cx } from "@/lib/format";

export interface CheckboxProps {
  checked: boolean | "indeterminate";
  onCheckedChange?: (v: boolean) => void;
  label?: ReactNode;
  /** When there's no visible label. */
  ariaLabel?: string;
  disabled?: boolean;
  size?: 18 | 20;
  tone?: "teal" | "danger";
  className?: string;
  id?: string;
  description?: ReactNode;
}

export function Checkbox({
  checked,
  onCheckedChange,
  label,
  ariaLabel,
  disabled,
  size = 18,
  tone = "teal",
  className,
  id: idProp,
  description,
}: CheckboxProps) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const box = (
    <RCheckbox.Root
      id={id}
      checked={checked}
      disabled={disabled}
      aria-label={label ? undefined : ariaLabel}
      onCheckedChange={(v) => onCheckedChange?.(v === true)}
      className={cx(
        "relative flex shrink-0 items-center justify-center rounded-[4px] border-2 bg-surface transition-colors after:absolute after:-inset-3 after:content-['']",
        size === 20 ? "h-5 w-5" : "h-[18px] w-[18px]",
        tone === "teal"
          ? "border-line-strong data-[state=checked]:border-teal-action data-[state=checked]:bg-teal-action data-[state=indeterminate]:border-teal-action data-[state=indeterminate]:bg-teal-action"
          : "border-line-strong data-[state=checked]:border-danger-fg data-[state=checked]:bg-danger-fg",
        "disabled:border-line disabled:data-[state=checked]:border-line-strong disabled:data-[state=checked]:bg-line-strong",
      )}
    >
      <RCheckbox.Indicator className="text-white">
        {checked === "indeterminate" ? (
          <Minus size={14} strokeWidth={3} aria-hidden="true" />
        ) : (
          <Check size={14} strokeWidth={3} aria-hidden="true" />
        )}
      </RCheckbox.Indicator>
    </RCheckbox.Root>
  );
  if (!label) return box;
  return (
    <div className={cx("flex items-start gap-2.5", className)}>
      <span className="pt-[2px]">{box}</span>
      <label
        htmlFor={id}
        className={cx("cursor-pointer leading-snug", disabled && "cursor-not-allowed text-muted")}
      >
        {label}
        {description && <span className="block text-sm text-muted">{description}</span>}
      </label>
    </div>
  );
}

export interface SwitchProps {
  checked: boolean;
  onCheckedChange?: (v: boolean) => void;
  label: string;
  /** Visible "On / Off" text beside the switch (Sources table). */
  showState?: boolean;
  size?: "sm" | "md";
  disabled?: boolean;
}

export function Switch({ checked, onCheckedChange, label, showState, size = "md", disabled }: SwitchProps) {
  const sm = size === "sm";
  return (
    <span className="inline-flex items-center gap-1.5">
      <RSwitch.Root
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
        aria-label={label}
        className={cx(
          "relative shrink-0 rounded-full bg-line-dashed transition-colors data-[state=checked]:bg-teal-action disabled:opacity-60 after:absolute after:content-['']",
          sm ? "h-[18px] w-[30px] after:-inset-x-2 after:-inset-y-[13px]" : "h-7 w-[46px] after:-inset-2",
        )}
      >
        <RSwitch.Thumb
          className={cx(
            "block rounded-full bg-white shadow transition-transform",
            sm
              ? "h-3.5 w-3.5 translate-x-[2px] data-[state=checked]:translate-x-[14px]"
              : "h-[22px] w-[22px] translate-x-[3px] data-[state=checked]:translate-x-[21px]",
          )}
        />
      </RSwitch.Root>
      {showState && (
        <span
          className={cx("text-md font-semibold", checked ? "text-ok-fg" : "text-muted")}
          aria-hidden="true"
        >
          {checked ? "On" : "Off"}
        </span>
      )}
    </span>
  );
}

export interface RadioOption<T extends string> {
  value: T;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  preview?: ReactNode;
}

/** Radio group rendered as selectable cards (caption options, theme cards). */
export function RadioCards<T extends string>({
  value,
  onValueChange,
  options,
  label,
  className,
  itemClassName,
  disabled,
}: {
  value: T;
  onValueChange: (v: T) => void;
  options: RadioOption<T>[];
  label: string;
  className?: string;
  itemClassName?: string;
  disabled?: boolean;
}) {
  return (
    <RRadio.Root
      value={value}
      onValueChange={(v) => onValueChange(v as T)}
      aria-label={label}
      className={className}
      disabled={disabled}
    >
      {options.map((o) => {
        const sel = o.value === value;
        return (
          <RRadio.Item
            key={o.value}
            value={o.value}
            disabled={o.disabled}
            className={cx(
              "flex w-full gap-2.5 rounded-button border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60",
              sel ? "border-teal-action bg-row-selected" : "border-line bg-surface hover:border-line-strong",
              itemClassName,
            )}
          >
            <span
              className={cx(
                "mt-[3px] flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2",
                sel ? "border-teal-action" : "border-line-strong",
              )}
              aria-hidden="true"
            >
              <RRadio.Indicator className="h-2 w-2 rounded-full bg-teal-action" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              {o.preview}
              <span className="whitespace-pre-line leading-normal">{o.label}</span>
              {o.description && <span className="tabular text-sm text-muted">{o.description}</span>}
            </span>
          </RRadio.Item>
        );
      })}
    </RRadio.Root>
  );
}
