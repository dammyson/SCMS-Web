import { useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { usePending2fa } from "@/app/guards";
import { Checkbox } from "@/components/ui/Checkbox";
import { Field, Input } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import { errorMessage, post } from "@/lib/api";
import { meKey } from "@/lib/session";
import type { User } from "@/types/domain";
import { safeNext } from "./LoginPage";
import { AuthCardLayout, authPrimary, CodeInput } from "./parts";

export function Component() {
  const pending = usePending2fa().data;
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState<string | null>(null);
  const [trust, setTrust] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (recovery === null && code.length < 6) return setError("Enter all 6 digits.");
    setBusy(true);
    try {
      const r = await post<{ user: User }>(
        "/auth/2fa/verify",
        recovery !== null ? { recoveryCode: recovery, trustDevice: trust } : { code, trustDevice: trust },
      );
      qc.setQueryData(meKey, r.user);
      navigate(safeNext(sp.get("next")), { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCardLayout>
      <form
        noValidate
        onSubmit={submit}
        aria-labelledby="tf-h"
        className="flex flex-col gap-5 rounded-sheet border border-line bg-surface p-6 sm:p-8"
      >
        <span
          aria-hidden="true"
          className="flex h-14 w-14 items-center justify-center self-start rounded-[16px] bg-teal-tint text-teal-action"
        >
          <ShieldCheck size={28} />
        </span>
        <div className="flex flex-col gap-2">
          <h1 id="tf-h" className="m-0 font-display text-[28px] font-extrabold">
            {recovery === null ? "Enter your 6-digit code" : "Use a recovery code"}
          </h1>
          <p className="m-0 leading-normal text-muted">
            {recovery === null ? (
              <>
                Open your authenticator app for{" "}
                <strong className="text-ink">Sports Media · {pending?.maskedEmail ?? "your account"}</strong>.
                Required for everyone who can approve or publish.
              </>
            ) : (
              "Each recovery code works once. You saved them when you set up two-step verification."
            )}
          </p>
        </div>
        {error && (
          <div
            role="alert"
            className="rounded-button border border-danger-border bg-danger-bg px-3.5 py-3 text-md text-danger-ink"
          >
            {error}
          </div>
        )}
        {recovery === null ? (
          <CodeInput value={code} onChange={setCode} invalid={!!error} autoFocus />
        ) : (
          <Field label="Recovery code" hint="Looks like ABCD-1234">
            {(p) => (
              <Input
                {...p}
                value={recovery}
                onChange={(e) => setRecovery(e.target.value.toUpperCase())}
                inputSize={46}
                autoComplete="off"
                spellCheck={false}
                className="font-mono tracking-[0.08em]"
              />
            )}
          </Field>
        )}
        <Checkbox checked={trust} onCheckedChange={setTrust} label="Trust this browser for 30 days" />
        <button type="submit" className={authPrimary} disabled={busy}>
          {busy && <Spinner size={16} />}
          Verify &amp; open newsroom
        </button>
        <div className="flex flex-wrap justify-between gap-2 text-md">
          <button
            type="button"
            className="relative font-semibold text-teal-action underline after:absolute after:-inset-3 after:content-['']"
            onClick={() => {
              setError(null);
              setRecovery(recovery === null ? "" : null);
            }}
          >
            {recovery === null ? "Use a recovery code" : "Use the 6-digit code"}
          </button>
          <Link
            to="/login"
            onClick={() => void post("/auth/logout").catch(() => undefined)}
            className="font-semibold text-ink-2"
          >
            Back to sign in
          </Link>
        </div>
      </form>
    </AuthCardLayout>
  );
}
Component.displayName = "VerifyPage";
