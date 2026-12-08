import { Check } from "lucide-react";
import { useRef, type ClipboardEvent, type KeyboardEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { cx } from "@/lib/format";

export function Mark({ size = 34, dark = true }: { size?: 34 | 40; dark?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex items-center justify-center",
        size === 40 ? "h-10 w-10 rounded-[11px]" : "h-[34px] w-[34px] rounded-[10px]",
        dark ? "bg-graphite-900" : "bg-teal-brand",
      )}
    >
      <svg width={size === 40 ? 24 : 20} height={size === 40 ? 24 : 20} viewBox="0 0 24 24">
        <path d="M4 4h7v16H4z" className={dark ? "fill-teal-brand" : "fill-graphite-900"} />
        <path d="M14 4h6v7h-6z" className="fill-gfx-white" />
      </svg>
    </span>
  );
}

/** Centered single-card auth layout (Register, 2FA, Forgot). */
export function AuthCardLayout({ children, width = 460 }: { children: ReactNode; width?: number }) {
  return (
    <div className="flex min-h-dvh flex-col items-center gap-7 bg-canvas px-5 pb-16 pt-10">
      <Link
        to="/login"
        className="flex items-center gap-2.5 font-display text-h2 font-extrabold text-ink no-underline hover:text-ink"
      >
        <Mark />
        Sports Media
      </Link>
      <main className="w-full" style={{ maxWidth: width }}>
        {children}
      </main>
    </div>
  );
}

/** Six single-digit inputs: auto-advance, paste fills all, Backspace moves back. */
export function CodeInput({
  value,
  onChange,
  invalid,
  label = "Verification code",
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  label?: string;
  autoFocus?: boolean;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");
  const setAt = (i: number, d: string) => {
    const next = digits.slice();
    next[i] = d;
    onChange(next.join("").slice(0, 6));
  };
  const onKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[i] && i > 0) {
      e.preventDefault();
      setAt(i - 1, "");
      refs.current[i - 1]?.focus();
    } else if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
    else if (e.key === "ArrowRight" && i < 5) refs.current[i + 1]?.focus();
  };
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const d = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!d) return;
    e.preventDefault();
    onChange(d);
    refs.current[Math.min(d.length, 5)]?.focus();
  };
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="sr-only">{label}</legend>
      <div className="grid grid-cols-6 gap-2">
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            autoFocus={autoFocus && i === 0}
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={1}
            autoComplete={i === 0 ? "one-time-code" : "off"}
            aria-label={`Digit ${i + 1}`}
            aria-invalid={invalid || undefined}
            value={d}
            onPaste={onPaste}
            onKeyDown={(e) => onKey(i, e)}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "");
              if (v.length > 1) {
                onChange((digits.slice(0, i).join("") + v).slice(0, 6));
                refs.current[Math.min(i + v.length, 5)]?.focus();
                return;
              }
              setAt(i, v);
              if (v && i < 5) refs.current[i + 1]?.focus();
            }}
            className={cx(
              "tabular h-[60px] min-w-0 rounded-[12px] bg-surface text-center font-display text-[26px] font-extrabold text-ink",
              invalid
                ? "border-2 border-danger-fg"
                : d
                  ? "border-2 border-teal-action"
                  : "border border-line-strong",
            )}
          />
        ))}
      </div>
    </fieldset>
  );
}

export const PASSWORD_RULES = [
  { t: "12+ characters", test: (p: string) => p.length >= 12 },
  { t: "Upper & lower case", test: (p: string) => /[a-z]/.test(p) && /[A-Z]/.test(p) },
  { t: "A number", test: (p: string) => /\d/.test(p) },
  { t: "A symbol", test: (p: string) => /[^A-Za-z0-9]/.test(p) },
];

const STRENGTH = ["very weak", "weak", "fair", "good", "strong"];
const BAR = ["bg-danger-fg", "bg-danger-fg", "bg-warn-fg", "bg-teal-action", "bg-ok-fg"];

export function PasswordStrength({ password, id }: { password: string; id: string }) {
  const n = PASSWORD_RULES.filter((r) => r.test(password)).length;
  return (
    <div className="flex flex-col gap-2">
      <div role="img" aria-label={`Password strength: ${STRENGTH[n]}`} className="grid grid-cols-4 gap-1">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={cx("h-[5px] rounded-full", i < n ? BAR[n] : "bg-line")} />
        ))}
      </div>
      <ul id={id} className="m-0 grid list-none grid-cols-2 gap-1.5 p-0 text-md">
        {PASSWORD_RULES.map((r) => {
          const ok = r.test(password);
          return (
            <li key={r.t} className={cx("flex items-center gap-2", ok ? "text-ok-fg" : "text-muted")}>
              <span
                aria-hidden="true"
                className={cx(
                  "flex h-4 w-4 items-center justify-center rounded-full text-white",
                  ok ? "bg-ok-fg" : "bg-line-strong",
                )}
              >
                {ok && <Check size={10} strokeWidth={4} />}
              </span>
              {r.t}
              <span className="sr-only">{ok ? ", met" : ", not met"}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Steps({ current }: { current: 1 | 2 | 3 }) {
  const names = ["Account", "Two-step setup", "Preferences"];
  return (
    <ol aria-label="Steps" className="m-0 flex list-none gap-2 p-0 text-sm font-semibold">
      {names.map((n, i) => {
        const done = i + 1 < current;
        const on = i + 1 === current;
        return (
          <li
            key={n}
            aria-current={on ? "step" : undefined}
            className={cx("flex flex-1 flex-col gap-1.5", on || done ? "text-teal-ink" : "text-muted")}
          >
            <span
              aria-hidden="true"
              className={cx("h-1 rounded-full", on || done ? "bg-teal-action" : "bg-line")}
            />
            {i + 1} · {n}
            {done && <span className="sr-only"> (done)</span>}
          </li>
        );
      })}
    </ol>
  );
}

export const authPrimary =
  "flex h-[50px] w-full items-center justify-center gap-2 rounded-button bg-teal-action text-lg font-bold text-on-action hover:bg-teal-hover disabled:bg-teal-disabled";
