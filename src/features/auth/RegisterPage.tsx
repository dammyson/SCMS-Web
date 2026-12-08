import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Download } from "lucide-react";
import { useId, useMemo, useState, type FormEvent } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { z } from "zod";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Checkbox, RadioCards } from "@/components/ui/Checkbox";
import { Field, Input, LockedValue, PasswordInput, Select } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import { ApiError, errorMessage, get, post, put } from "@/lib/api";
import { ROLE_LABEL } from "@/lib/format";
import { meKey } from "@/lib/session";
import { daysUntil, zoneAbbr, zoneOffset } from "@/lib/time";
import type { Invitation, NotificationPrefs, User } from "@/types/domain";
import { AuthCardLayout, authPrimary, CodeInput, PASSWORD_RULES, PasswordStrength, Steps } from "./parts";

const ZONES = [
  "America/Chicago",
  "America/New_York",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Madrid",
  "Africa/Lagos",
  "Asia/Singapore",
  "Australia/Sydney",
];

const schema = z.object({
  fullName: z.string().trim().min(1, "Add your full name."),
  displayName: z
    .string()
    .trim()
    .min(1, "Add the name colleagues will see.")
    .max(40, "Keep it under 40 characters."),
  password: z
    .string()
    .refine((p) => PASSWORD_RULES.every((r) => r.test(p)), "Password doesn't meet all the rules yet."),
  timeZone: z.string(),
  agree: z.literal(true, { error: "Confirm you've read the policy." }),
});
type Form = z.input<typeof schema>;

type Totp = { secret: string; issuer: string; account: string };

export function Component() {
  const [sp, setSp] = useSearchParams();
  const token = sp.get("invite");
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [totp, setTotp] = useState<Totp | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const finishWithoutTwoStep = async () => {
    qc.setQueryData(meKey, await get<User>("/me"));
    navigate("/", { replace: true });
  };

  const inv = useQuery({
    queryKey: ["invitation", token],
    enabled: !!token,
    retry: false,
    queryFn: () => get<Invitation>(`/invitations/${token}`),
  });

  if (!token) return <NoToken onToken={(t) => setSp({ invite: t })} />;
  if (inv.isPending)
    return (
      <AuthCardLayout width={560}>
        <div
          role="status"
          className="flex items-center gap-3 rounded-sheet border border-line bg-surface p-8"
        >
          <Spinner size={18} /> Checking your invitation…
        </div>
      </AuthCardLayout>
    );
  if (inv.isError) {
    const body =
      inv.error instanceof ApiError ? (inv.error.body as { invitation?: Invitation } | undefined) : undefined;
    const inviter = body?.invitation?.invitedBy.displayName;
    return (
      <AuthCardLayout width={560}>
        <div role="alert" className="flex flex-col gap-4 rounded-sheet border border-line bg-surface p-8">
          <h1 className="m-0 font-display text-[28px] font-extrabold">This invitation can’t be used</h1>
          <p className="m-0 leading-normal text-muted">
            {errorMessage(inv.error)}{" "}
            {inviter ? `Ask ${inviter} to resend it.` : "Ask the person who invited you to send a new one."}
          </p>
          <Link to="/login" className="font-semibold">
            Go to sign in
          </Link>
        </div>
      </AuthCardLayout>
    );
  }

  const invite = inv.data;
  const days = daysUntil(invite.expiresAt);
  return (
    <AuthCardLayout width={560}>
      <div className="overflow-hidden rounded-sheet border border-line bg-surface">
        <div className="flex items-center gap-3.5 bg-graphite-900 px-7 py-6 text-white">
          <Avatar name={invite.invitedBy.displayName} size={44} />
          <span className="flex flex-col gap-[3px]">
            <span className="font-semibold">
              {invite.invitedBy.displayName} invited you to the Sports Media newsroom
            </span>
            <span className="text-md text-nav-fg">
              Role: <strong className="text-teal-brand">{ROLE_LABEL[invite.role]}</strong>
              {invite.desk ? ` · ${invite.desk} desk` : ""} · Invitation expires{" "}
              {days <= 0 ? "today" : `in ${days} day${days === 1 ? "" : "s"}`}
            </span>
          </span>
        </div>
        <div className="flex flex-col gap-[18px] p-6 sm:p-7">
          <Steps current={step} />
          {step === 1 && (
            <AccountStep
              invite={invite}
              onDone={(t) => {
                // A server without two-step verification skips enrolment and recovery codes.
                if (!t) return void finishWithoutTwoStep();
                setTotp(t);
                setStep(2);
              }}
            />
          )}
          {step === 2 && totp && (
            <TwoStepSetup
              totp={totp}
              onDone={(c) => {
                setCodes(c);
                setStep(3);
              }}
            />
          )}
          {step === 3 && <Preferences codes={codes} />}
        </div>
      </div>
    </AuthCardLayout>
  );
}
Component.displayName = "RegisterPage";

function NoToken({ onToken }: { onToken: (t: string) => void }) {
  const [v, setV] = useState("");
  return (
    <AuthCardLayout>
      <form
        className="flex flex-col gap-5 rounded-sheet border border-line bg-surface p-8"
        onSubmit={(e) => {
          e.preventDefault();
          const m = v.trim().match(/invite=([\w-]+)/);
          const t = m ? m[1]! : v.trim();
          if (t) onToken(t);
        }}
      >
        <div className="flex flex-col gap-2">
          <h1 className="m-0 font-display text-[28px] font-extrabold">Set up your account</h1>
          <p className="m-0 leading-normal text-muted">
            Sports Media accounts are created by invitation. Open the link in your invitation email, or paste
            it here.
          </p>
        </div>
        <Field label="Invitation link or code">
          {(p) => (
            <Input
              {...p}
              value={v}
              onChange={(e) => setV(e.target.value)}
              inputSize={46}
              autoComplete="off"
            />
          )}
        </Field>
        <button type="submit" className={authPrimary}>
          Continue
        </button>
        <p className="m-0 text-center text-md text-muted">
          Already set up?{" "}
          <Link to="/login" className="font-semibold">
            Sign in
          </Link>
        </p>
      </form>
    </AuthCardLayout>
  );
}

function AccountStep({ invite, onDone }: { invite: Invitation; onDone: (t: Totp | null) => void }) {
  const detected = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Chicago", []);
  const zones = ZONES.includes(detected) ? ZONES : [detected, ...ZONES];
  const [serverError, setServerError] = useState<string | null>(null);
  const rulesId = useId();
  const { register, handleSubmit, watch, setValue, formState } = useForm<Form>({
    resolver: zodResolver(schema),
    mode: "onChange",
    defaultValues: {
      fullName: "",
      displayName: "",
      password: "",
      timeZone: detected,
      agree: false as unknown as true,
    },
  });
  const pw = watch("password");
  const agree = watch("agree") as boolean;
  const ready =
    PASSWORD_RULES.every((r) => r.test(pw)) &&
    agree &&
    !!watch("fullName").trim() &&
    !!watch("displayName").trim();
  const inviter = invite.invitedBy.displayName.split(" ")[0];

  const submit = handleSubmit(async (v) => {
    setServerError(null);
    try {
      const r = await post<{ totp?: Totp }>(`/invitations/${invite.token}/accept`, v);
      onDone(r.totp ?? null);
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });

  return (
    <form noValidate onSubmit={submit} aria-labelledby="rg-h" className="flex flex-col gap-[18px]">
      <h1 id="rg-h" className="m-0 font-display text-[28px] font-extrabold">
        Set up your account
      </h1>
      {serverError && (
        <div
          role="alert"
          className="rounded-button border border-danger-border bg-danger-bg px-3.5 py-3 text-md text-danger-ink"
        >
          {serverError}
        </div>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
        <Field label="Full name" error={formState.errors.fullName?.message}>
          {(p) => <Input {...p} {...register("fullName")} autoComplete="name" inputSize={46} />}
        </Field>
        <Field label="Display name" error={formState.errors.displayName?.message}>
          {(p) => <Input {...p} {...register("displayName")} autoComplete="nickname" inputSize={46} />}
        </Field>
      </div>
      <Field label="Work email" hint={`Set by your invitation. Ask ${inviter} to resend if this is wrong.`}>
        {(p) => <LockedValue id={p.id} value={invite.email} describedBy={p["aria-describedby"]} />}
      </Field>
      <div className="flex flex-col gap-2">
        <Field label="Create password">
          {(p) => (
            <PasswordInput
              {...p}
              {...register("password")}
              autoComplete="new-password"
              aria-describedby={rulesId}
            />
          )}
        </Field>
        <PasswordStrength password={pw} id={rulesId} />
      </div>
      <Field label="Time zone" hint="All times in the newsroom are shown in this zone, with its label.">
        {(p) => (
          <Select {...p} {...register("timeZone")} inputSize={46}>
            {zones.map((z) => (
              <option key={z} value={z}>
                {z.replace("_", " ")} ({zoneAbbr(z)}, {zoneOffset(z)}){z === detected ? " · detected" : ""}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Checkbox
        checked={agree}
        onCheckedChange={(v) => setValue("agree", v as true, { shouldValidate: true })}
        label="I’ve read the newsroom editorial and rights policy, including the no-fabrication rules."
      />
      <button type="submit" className={authPrimary} disabled={!ready || formState.isSubmitting}>
        {formState.isSubmitting && <Spinner size={16} />}
        Create account &amp; continue
      </button>
      {!ready && (
        <p className="sr-only" aria-live="polite">
          Create account is available once every password rule is met, both names are filled in and the policy
          box is ticked.
        </p>
      )}
      <p className="m-0 text-center text-md text-muted">
        Already set up?{" "}
        <Link to="/login" className="font-semibold">
          Sign in
        </Link>
      </p>
    </form>
  );
}

/** Decorative QR-style pattern (the mock has no real QR encoder); the manual key is the accessible path. */
function FakeQr({ seed }: { seed: string }) {
  const cells = useMemo(() => {
    let h = 0;
    for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return Array.from({ length: 21 * 21 }, (_, i) => {
      const x = i % 21;
      const y = Math.floor(i / 21);
      const finder = (a: number, b: number) => x >= a && x < a + 7 && y >= b && y < b + 7;
      if (finder(0, 0) || finder(14, 0) || finder(0, 14)) {
        const lx = x % 14 === x ? x : x - 14;
        const ly = y % 14 === y ? y : y - 14;
        return lx === 0 || ly === 0 || lx === 6 || ly === 6 || (lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4);
      }
      h = (h * 1103515245 + 12345) >>> 0;
      return (h >> 16) % 2 === 0;
    });
  }, [seed]);
  return (
    <svg
      role="img"
      aria-label="QR code for your authenticator app"
      viewBox="-2 -2 25 25"
      className="h-[168px] w-[168px] rounded-card border border-line bg-gfx-white"
    >
      {cells.map((on, i) =>
        on ? (
          <rect key={i} x={i % 21} y={Math.floor(i / 21)} width="1" height="1" className="fill-gfx-ink" />
        ) : null,
      )}
    </svg>
  );
}

function TwoStepSetup({ totp, onDone }: { totp: Totp; onDone: (codes: string[]) => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (code.length < 6) return setError("Enter all 6 digits from your app.");
    setBusy(true);
    setError(null);
    try {
      const r = await post<{ recoveryCodes: string[] }>("/auth/2fa/enrol", { code });
      onDone(r.recoveryCodes);
    } catch (err) {
      setError(errorMessage(err));
      setCode("");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form noValidate onSubmit={submit} aria-labelledby="ts-h" className="flex flex-col gap-[18px]">
      <div className="flex flex-col gap-2">
        <h1 id="ts-h" className="m-0 font-display text-[28px] font-extrabold">
          Set up two-step verification
        </h1>
        <p className="m-0 leading-normal text-muted">
          Scan this with an authenticator app, then enter the 6-digit code it shows. You’ll need it each time
          you sign in on a new device.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-5">
        <FakeQr seed={totp.secret} />
        <div className="flex min-w-[200px] flex-1 flex-col gap-1.5">
          <span className="text-md font-semibold">Can’t scan? Enter this key</span>
          <code className="rounded-input bg-surface-2 px-3 py-2 font-mono text-lg tracking-[0.08em]">
            {totp.secret}
          </code>
          <span className="text-sm text-muted">
            Account: {totp.issuer} · {totp.account}
          </span>
        </div>
      </div>
      {error && (
        <div
          role="alert"
          className="rounded-button border border-danger-border bg-danger-bg px-3.5 py-3 text-md text-danger-ink"
        >
          {error}
        </div>
      )}
      <CodeInput value={code} onChange={setCode} invalid={!!error} label="Code from your authenticator app" />
      <button type="submit" className={authPrimary} disabled={busy}>
        {busy && <Spinner size={16} />}
        Confirm &amp; continue
      </button>
    </form>
  );
}

function Preferences({ codes }: { codes: string[] }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [digest, setDigest] = useState<NotificationPrefs["emailDigest"]>("daily");
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      const prefs = await get<NotificationPrefs>("/me/notification-prefs");
      await put("/me/notification-prefs", { ...prefs, emailDigest: digest });
      const me = await get<User>("/me");
      qc.setQueryData(meKey, me);
      navigate("/", { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const text = codes.join("\n");
  return (
    <div className="flex flex-col gap-[18px]">
      <h1 className="m-0 font-display text-[28px] font-extrabold">Save your recovery codes</h1>
      <p className="m-0 leading-normal text-muted">
        If you lose your phone, each code signs you in once. Store them somewhere safe — they won’t be shown
        again.
      </p>
      <ul
        aria-label="Recovery codes"
        className="m-0 grid list-none grid-cols-2 gap-2 rounded-card bg-surface-2 p-4 font-mono text-lg tracking-[0.06em]"
      >
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          size={40}
          icon={<Copy size={16} aria-hidden="true" />}
          onClick={async () => {
            await navigator.clipboard?.writeText(text).catch(() => undefined);
            setCopied(true);
          }}
        >
          {copied ? "Copied" : "Copy codes"}
        </Button>
        <a
          className="relative inline-flex h-10 items-center gap-2 rounded-input border border-line-input bg-surface px-3.5 text-md font-semibold text-ink no-underline after:absolute after:-inset-[2px] after:content-[''] hover:bg-surface-2 hover:text-ink"
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(`Sports Media recovery codes\n\n${text}\n`)}`}
          download="sports-media-recovery-codes.txt"
        >
          <Download size={16} aria-hidden="true" /> Download .txt
        </a>
        <span aria-live="polite" className="sr-only">
          {copied ? "Recovery codes copied to clipboard" : ""}
        </span>
      </div>
      <RadioCards
        label="Email digest"
        value={digest}
        onValueChange={setDigest}
        className="grid gap-2"
        options={[
          {
            value: "instant",
            label: "Email me right away",
            description: "For approvals, failures and assignments",
          },
          {
            value: "daily",
            label: "Daily digest",
            description: "One email at 08:00 with everything you missed",
          },
          { value: "off", label: "No email", description: "In-app only. Failures still reach you in-app" },
        ]}
      />
      <Checkbox checked={saved} onCheckedChange={setSaved} label="I’ve saved my recovery codes" />
      {error && (
        <div
          role="alert"
          className="rounded-button border border-danger-border bg-danger-bg px-3.5 py-3 text-md text-danger-ink"
        >
          {error}
        </div>
      )}
      <button type="button" className={authPrimary} disabled={!saved || busy} onClick={finish}>
        {busy && <Spinner size={16} />}
        Open the newsroom
      </button>
    </div>
  );
}
