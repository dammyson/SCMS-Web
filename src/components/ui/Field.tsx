import {
  forwardRef,
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { Eye, EyeOff, Lock } from "lucide-react";
import { cx } from "@/lib/format";

export interface FieldControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  "aria-required"?: true;
}

export interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  /** Extra content on the label row (e.g. "Forgot password?"). */
  labelAside?: ReactNode;
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
}

/**
 * Label + control + hint + error. Errors are linked with aria-describedby and announced.
 * Label is 13/600 as in the designs; error turns the label red (Brand: "Alt text (required)").
 */
export function Field({ label, hint, error, required, labelAside, className, children }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const describedBy = [errId, hintId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className={cx("text-md font-semibold", error ? "text-danger-fg" : "text-ink")}>
          {label}
          {required && (
            <>
              <span aria-hidden="true" className="text-muted">
                {" "}
                *
              </span>
              <span className="sr-only"> (required)</span>
            </>
          )}
        </label>
        {labelAside}
      </div>
      {children({
        id,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : undefined,
        "aria-required": required ? true : undefined,
      })}
      {error && (
        <span id={errId} className="text-sm font-medium text-danger-fg" role="alert">
          {error}
        </span>
      )}
      {hint && (
        <span id={hintId} className="text-sm text-muted">
          {hint}
        </span>
      )}
    </div>
  );
}

type InputSize = 40 | 42 | 44 | 46;
const H: Record<InputSize, string> = {
  40: "h-10",
  42: "h-[42px]",
  44: "h-11 rounded-button",
  46: "h-[46px] rounded-button text-lg",
};

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  inputSize?: InputSize;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, inputSize = 40, ...rest },
  ref,
) {
  return <input ref={ref} className={cx("field-input", H[inputSize], className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, rows = 3, ...rest }, ref) {
    return (
      <textarea
        ref={ref}
        rows={rows}
        className={cx("field-input h-auto resize-y py-2 leading-normal", className)}
        {...rest}
      />
    );
  },
);

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> {
  inputSize?: InputSize;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className, inputSize = 40, children, ...rest },
  ref,
) {
  return (
    <select ref={ref} className={cx("field-input px-2", H[inputSize], className)} {...rest}>
      {children}
    </select>
  );
});

export const PasswordInput = forwardRef<HTMLInputElement, InputProps>(function PasswordInput(
  { className, inputSize = 46, ...rest },
  ref,
) {
  const [show, setShow] = useState(false);
  return (
    <span
      className={cx(
        "flex items-center rounded-button border bg-surface pl-3 pr-1 focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-teal-action",
        rest["aria-invalid"] ? "border-2 border-danger-fg" : "border-line-strong",
        H[inputSize],
        className,
      )}
    >
      <input
        ref={ref}
        type={show ? "text" : "password"}
        className="min-w-0 flex-1 border-0 bg-transparent text-lg text-ink outline-none focus-visible:outline-none"
        {...rest}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
        className="relative flex h-10 w-10 items-center justify-center rounded-input text-muted hover:bg-surface-2 after:absolute after:-inset-[2px] after:content-['']"
      >
        {show ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </span>
  );
});

/** Read-only value shown like an input with a lock (invite email). */
export function LockedValue({ id, value, describedBy }: { id: string; value: string; describedBy?: string }) {
  return (
    <span className="flex h-[46px] items-center justify-between rounded-button border border-line bg-surface-2 px-3 text-lg text-ink-2">
      <input
        id={id}
        readOnly
        value={value}
        aria-describedby={describedBy}
        className="min-w-0 flex-1 bg-transparent outline-none"
      />
      <Lock size={16} aria-hidden="true" className="text-muted" />
    </span>
  );
}
