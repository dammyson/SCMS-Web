import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Link, type LinkProps } from "react-router-dom";
import { cx } from "@/lib/format";
import { Spinner } from "./Spinner";

export type ButtonVariant =
  | "primary" // teal fill
  | "secondary" // white, input border
  | "outline" // white, teal border + text ("Approve & publish now", "Render")
  | "destructive" // white, red outline ("Cancel post…", "Pause all")
  | "danger" // solid red (confirm in AlertDialog)
  | "dark" // graphite fill ("It was posted — link it", "Retry Instagram")
  | "ghost" // transparent
  | "ghost-danger" // red text only ("Reject…", "Disconnect…")
  | "warn-outline"; // amber outline ("Mark as rumor")
export type ButtonSize = 32 | 36 | 40 | 44 | 46 | 50;

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-teal-action text-on-action hover:bg-teal-hover border border-transparent",
  secondary: "bg-surface text-ink border border-line-input hover:bg-surface-2",
  outline: "bg-surface text-teal-action border border-teal-action hover:bg-teal-tint",
  destructive: "bg-surface text-danger-fg border border-danger-outline hover:bg-danger-tint",
  danger: "bg-danger-fg text-on-action border border-transparent hover:opacity-90",
  dark: "bg-graphite-900 text-white border border-transparent hover:bg-graphite-700",
  ghost: "bg-transparent text-ink border border-transparent hover:bg-surface-2",
  "ghost-danger": "bg-transparent text-danger-fg border border-transparent hover:bg-danger-tint",
  "warn-outline": "bg-surface text-warn-fg border border-warn-border hover:bg-warn-tint",
};

// Disabled looks: neutral grey for most, pale red / pale teal where the design shows it.
const DISABLED: Record<ButtonVariant, string> = {
  primary: "disabled:bg-teal-disabled disabled:hover:bg-teal-disabled",
  danger: "disabled:bg-danger-disabled disabled:hover:opacity-100",
  secondary: "disabled:bg-disabled disabled:text-muted disabled:border-transparent",
  outline: "disabled:bg-disabled disabled:text-muted disabled:border-transparent",
  destructive: "disabled:bg-disabled disabled:text-muted disabled:border-transparent",
  dark: "disabled:bg-disabled disabled:text-muted",
  ghost: "disabled:text-muted disabled:hover:bg-transparent",
  "ghost-danger": "disabled:text-muted disabled:hover:bg-transparent",
  "warn-outline": "disabled:bg-disabled disabled:text-muted disabled:border-transparent",
};

const SIZE: Record<ButtonSize, string> = {
  32: "h-8 px-3 text-sm rounded-input after:-inset-[6px]",
  36: "h-9 px-3 text-md rounded-input after:-inset-1",
  40: "h-10 px-3.5 text-md rounded-input after:-inset-[2px]",
  44: "h-11 px-4 text-base rounded-button",
  46: "h-[46px] px-4 text-base rounded-button",
  50: "h-[50px] px-5 text-lg rounded-button",
};

export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = 44, extra?: string) {
  return cx(
    "relative inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold no-underline transition-colors",
    "after:absolute after:content-['']", // invisible hit-area extension to 44 px
    VARIANT[variant],
    DISABLED[variant],
    SIZE[size],
    variant === "primary" && size >= 46 && "font-bold",
    extra,
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
  /** Shown to everyone (visible text) when disabled — "Disabled · reason shown". */
  disabledReason?: string;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = "secondary",
    size = 44,
    loading,
    icon,
    children,
    className,
    disabled,
    type = "button",
    disabledReason,
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={buttonClass(variant, size, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      title={disabled && disabledReason ? disabledReason : rest.title}
      {...rest}
    >
      {loading ? <Spinner size={16} /> : icon}
      {children}
    </button>
  );
});

export interface ButtonLinkProps extends LinkProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
}

export const ButtonLink = forwardRef<HTMLAnchorElement, ButtonLinkProps>(function ButtonLink(
  { variant = "secondary", size = 44, icon, children, className, ...rest },
  ref,
) {
  const hover =
    variant === "dark"
      ? "hover:text-white"
      : variant === "primary" || variant === "danger"
        ? "hover:text-on-action"
        : "";
  return (
    <Link
      ref={ref}
      className={buttonClass(
        variant,
        size,
        cx(
          hover,
          variant === "dark"
            ? "text-white"
            : variant === "primary" || variant === "danger"
              ? "text-on-action"
              : "",
          className,
        ),
      )}
      {...rest}
    >
      {icon}
      {children}
    </Link>
  );
});

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  size?: 36 | 40 | 44;
  variant?: "ghost" | "secondary" | "dark-ghost";
  children: ReactNode;
}

/** Icon-only button. Always labelled; 36/40 px sizes keep a 44 px hit area. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, size = 36, variant = "ghost", className, children, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      className={cx(
        "relative inline-flex shrink-0 items-center justify-center rounded-input transition-colors after:absolute after:content-['']",
        size === 36 && "h-9 w-9 after:-inset-1",
        size === 40 && "h-10 w-10 after:-inset-[2px]",
        size === 44 && "h-11 w-11 rounded-button",
        variant === "ghost" && "text-ink-2 hover:bg-surface-2",
        variant === "secondary" && "border border-line-input bg-surface text-ink hover:bg-surface-2",
        variant === "dark-ghost" && "text-muted-dark hover:bg-graphite-700 hover:text-white",
        "disabled:text-muted disabled:opacity-60",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
});
