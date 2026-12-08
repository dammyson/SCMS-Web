import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Building2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { z } from "zod";
import { Checkbox } from "@/components/ui/Checkbox";
import { Field, Input, PasswordInput } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import { ApiError, post } from "@/lib/api";
import { meKey, useMe } from "@/lib/session";
import type { User } from "@/types/domain";
import { authPrimary, Mark } from "./parts";

const schema = z.object({
  email: z.string().trim().min(1, "Enter your work email.").email("That doesn't look like an email address."),
  password: z.string().min(1, "Enter your password."),
  remember: z.boolean(),
});
type Form = z.infer<typeof schema>;

type Problem =
  | { kind: "wrong"; attemptsLeft: number }
  | { kind: "locked" }
  | { kind: "sso" | "other"; message: string }
  | null;

/** Only allow same-origin relative paths as `next`. */
export const safeNext = (n: string | null) => (n && n.startsWith("/") && !n.startsWith("//") ? n : "/");

export function Component() {
  const me = useMe();
  const [sp] = useSearchParams();
  const next = safeNext(sp.get("next"));
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [problem, setProblem] = useState<Problem>(null);
  const [ssoPending, setSsoPending] = useState(false);
  const { register, handleSubmit, formState, setValue, watch } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "", remember: false },
  });

  if (me.data) return <Navigate to={next} replace />;

  const onSubmit = handleSubmit(async (v) => {
    setProblem(null);
    try {
      const r = await post<{ requires2fa: boolean; user?: User }>("/auth/login", v);
      if (r.requires2fa) navigate(`/verify${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`);
      else {
        qc.setQueryData(meKey, r.user ?? null);
        navigate(next, { replace: true });
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 423) setProblem({ kind: "locked" });
      else if (e instanceof ApiError && e.status === 401)
        setProblem({ kind: "wrong", attemptsLeft: (e.body as { attemptsLeft?: number })?.attemptsLeft ?? 0 });
      else setProblem({ kind: "other", message: e instanceof Error ? e.message : "Sign-in failed." });
    }
  });

  const sso = async () => {
    setSsoPending(true);
    setProblem(null);
    try {
      const r = await post<{ redirectUrl: string }>("/auth/sso/start");
      window.location.assign(r.redirectUrl);
    } catch (e) {
      setProblem({ kind: "sso", message: e instanceof Error ? e.message : "SSO is unavailable." });
    } finally {
      setSsoPending(false);
    }
  };

  const wrong = problem?.kind === "wrong";
  const emailErr = formState.errors.email?.message;
  const pwErr = formState.errors.password?.message;

  return (
    <div className="flex min-h-dvh flex-wrap bg-canvas text-base">
      <section
        aria-hidden="true"
        className="relative flex flex-[1_1_520px] flex-col justify-between gap-12 overflow-hidden bg-graphite-900 p-14 text-white max-[899px]:hidden"
      >
        <div className="absolute right-0 top-0 h-[420px] w-[180px] bg-teal-brand" />
        <div className="absolute right-0 top-[440px] h-[110px] w-[110px] bg-gfx-white" />
        <span className="relative flex items-center gap-3 font-display text-[20px] font-extrabold">
          <Mark size={40} dark={false} />
          Sports Media
        </span>
        <div className="relative flex max-w-[520px] flex-col gap-5">
          <span className="font-display text-[64px] font-black leading-[0.95] tracking-[-0.025em]">
            Verified first.
            <br />
            Posted fast.
          </span>
          <span className="text-[17px] leading-[1.55] text-nav-fg">
            The newsroom for checking sports facts, building original posts and publishing to every channel
            from one place.
          </span>
        </div>
        <div className="relative flex max-w-[420px] flex-col gap-2.5">
          <div className="flex items-center gap-3 rounded-card border border-on-dark-card-border bg-on-dark-card px-4 py-3.5">
            <span className="rounded-full bg-on-dark-ok-bg px-[9px] py-[3px] text-sm font-semibold text-on-dark-ok-fg">
              Verified
            </span>
            <span className="font-semibold">North City 2–1 East United</span>
          </div>
          <div className="ml-8 flex items-center gap-3 rounded-card border border-on-dark-card-border bg-on-dark-card px-4 py-3.5">
            <span className="rounded-full bg-on-dark-warn-bg px-[9px] py-[3px] text-sm font-semibold text-on-dark-warn-fg">
              Developing
            </span>
            <span className="font-semibold">Harbor Athletic manager news</span>
          </div>
        </div>
      </section>

      <main className="flex flex-[1_1_460px] items-center justify-center px-6 py-12">
        <form
          noValidate
          onSubmit={onSubmit}
          aria-labelledby="li-h"
          className="flex w-full max-w-[400px] flex-col gap-[18px]"
        >
          <div className="flex flex-col gap-2">
            <span className="mb-4 flex items-center gap-2.5 font-display text-h2 font-extrabold min-[900px]:hidden">
              <Mark />
              Sports Media
            </span>
            <h1 id="li-h" className="m-0 font-display text-h1 font-extrabold">
              Sign in
            </h1>
            <p className="m-0 text-muted">Newsroom staff only. Accounts are created by invitation.</p>
          </div>

          {wrong && (
            <div
              role="alert"
              className="rounded-button border border-danger-border bg-danger-bg px-3.5 py-3 text-md leading-[1.45] text-danger-ink"
            >
              <strong>Email or password is wrong.</strong>{" "}
              {problem.attemptsLeft > 0
                ? `${problem.attemptsLeft} ${problem.attemptsLeft === 1 ? "try" : "tries"} left before a 15-minute lock.`
                : ""}
            </div>
          )}
          {problem?.kind === "locked" && (
            <div
              role="alert"
              className="rounded-button border border-warn-border bg-warn-bg px-3.5 py-3 text-md leading-[1.45] text-warn-ink-2"
            >
              <strong>Account locked for 15 minutes</strong> after too many attempts.{" "}
              <Link to="/forgot">Reset your password</Link> or ask an Owner to unlock it.
            </div>
          )}
          {(problem?.kind === "sso" || problem?.kind === "other") && (
            <div
              role="alert"
              className="rounded-button border border-info-tint-border bg-info-bg px-3.5 py-3 text-md leading-[1.45] text-info-fg"
            >
              {problem.message}
            </div>
          )}

          <button
            type="button"
            onClick={sso}
            disabled={ssoPending}
            className="flex h-12 items-center justify-center gap-2.5 rounded-button border border-line-strong bg-surface text-base font-semibold text-ink hover:bg-surface-2"
          >
            {ssoPending ? <Spinner size={16} /> : <Building2 size={18} aria-hidden="true" />}
            Continue with company SSO
          </button>

          <div className="flex items-center gap-3 text-sm text-muted">
            <span className="h-px flex-1 bg-line-input" />
            or with email
            <span className="h-px flex-1 bg-line-input" />
          </div>

          <Field label="Work email" error={emailErr}>
            {(p) => (
              <Input
                {...p}
                {...register("email")}
                type="email"
                autoComplete="username"
                inputSize={46}
                aria-invalid={wrong || p["aria-invalid"] || undefined}
              />
            )}
          </Field>
          <Field
            label="Password"
            error={pwErr}
            labelAside={
              <Link to="/forgot" className="text-md font-semibold">
                Forgot password?
              </Link>
            }
          >
            {(p) => (
              <PasswordInput
                {...p}
                {...register("password")}
                autoComplete="current-password"
                aria-invalid={wrong || p["aria-invalid"] || undefined}
              />
            )}
          </Field>
          <Checkbox
            checked={watch("remember")}
            onCheckedChange={(v) => setValue("remember", v)}
            label="Keep me signed in on this device for 14 days"
          />

          <button
            type="submit"
            disabled={formState.isSubmitting}
            aria-busy={formState.isSubmitting || undefined}
            className={authPrimary}
          >
            {formState.isSubmitting && <Spinner size={16} />}
            Sign in
          </button>
          <p className="m-0 text-center text-md text-muted">
            Got an invitation?{" "}
            <Link to="/register" className="font-semibold">
              Set up your account
            </Link>
          </p>
        </form>
      </main>
    </div>
  );
}
Component.displayName = "LoginPage";
