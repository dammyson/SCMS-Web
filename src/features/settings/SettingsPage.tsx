import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Moon, Shield, User as UserIcon } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Link, Navigate, useBlocker, useParams } from "react-router-dom";
import { Alert, ErrorState } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Checkbox, RadioCards, Switch } from "@/components/ui/Checkbox";
import { SegmentedControl } from "@/components/ui/Chip";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { del, errorMessage, get, patch, post, put } from "@/lib/api";
import { applyAppearance, loadAppearance, saveAppearance, type Appearance } from "@/lib/appearance";
import { cx, ROLE_LABEL } from "@/lib/format";
import { meKey, useMe, useSignOut, useTz } from "@/lib/session";
import { zoneAbbr, zoneOffset } from "@/lib/time";
import { PASSWORD_RULES, PasswordStrength } from "@/features/auth/parts";
import type { NotificationPrefs, User } from "@/types/domain";

const TABS = [
  { id: "profile", label: "Profile", icon: UserIcon },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "security", label: "Security", icon: Shield },
  { id: "appearance", label: "Appearance", icon: Moon },
] as const;
type TabId = (typeof TABS)[number]["id"];

/** Shared "unsaved changes" contract for the editable tabs. */
interface FormApi {
  dirty: boolean;
  saving: boolean;
  save: () => void;
  discard: () => void;
  error?: string;
}

export function Component() {
  const { tab = "profile" } = useParams();
  const [form, setForm] = useState<FormApi | null>(null);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !!form?.dirty && currentLocation.pathname !== nextLocation.pathname,
  );
  if (!TABS.some((t) => t.id === tab)) return <Navigate to="/settings/profile" replace />;
  const t = tab as TabId;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Settings"
        subtitle="Your account and preferences. Workspace settings live under Administration."
      />
      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        <nav aria-label="Settings sections" className="md:w-[210px] md:flex-none">
          <ul className="m-0 flex list-none gap-1 overflow-x-auto p-0 md:flex-col">
            {TABS.map(({ id, label, icon: Icon }) => (
              <li key={id}>
                <Link
                  to={`/settings/${id}`}
                  aria-current={id === t ? "page" : undefined}
                  className={cx(
                    "flex h-11 items-center gap-3 whitespace-nowrap rounded-[10px] px-4 text-base font-semibold no-underline",
                    id === t
                      ? "bg-surface text-teal-ink shadow-[0_0_0_1px_var(--line)]"
                      : "text-ink hover:bg-surface-2 hover:text-ink",
                  )}
                >
                  <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <section
          aria-labelledby="settings-h"
          className="flex min-w-0 flex-1 flex-col gap-5 rounded-[16px] border border-line bg-surface p-5 md:p-[30px]"
        >
          {t === "profile" && <ProfileTab onForm={setForm} />}
          {t === "notifications" && <NotificationsTab onForm={setForm} />}
          {t === "security" && <SecurityTab onForm={setForm} />}
          {t === "appearance" && <AppearanceTab onForm={setForm} />}
          {form && t !== "security" && (
            <div className="sticky bottom-[calc(56px+env(safe-area-inset-bottom))] -mx-5 -mb-5 flex flex-wrap items-center justify-end gap-2 border-t border-line-soft bg-surface px-5 py-4 md:bottom-0 md:-mx-[30px] md:-mb-[30px] md:rounded-b-[16px] md:px-[30px]">
              {form.error && (
                <span role="alert" className="mr-auto text-md font-semibold text-danger-fg">
                  {form.error}
                </span>
              )}
              <span role="status" aria-live="polite" className="mr-auto text-md text-muted empty:hidden">
                {form.dirty ? "Unsaved changes" : ""}
              </span>
              <Button
                size={46}
                className="rounded-[10px]"
                disabled={!form.dirty || form.saving}
                onClick={form.discard}
              >
                Discard
              </Button>
              <Button
                size={46}
                variant="primary"
                className="rounded-[10px]"
                disabled={!form.dirty}
                loading={form.saving}
                onClick={form.save}
              >
                Save changes
              </Button>
            </div>
          )}
        </section>
      </div>
      <ConfirmDialog
        open={blocker.state === "blocked"}
        onOpenChange={(o) => !o && blocker.state === "blocked" && blocker.reset()}
        title="Leave without saving?"
        consequences={["Your changes on this page are discarded."]}
        confirmLabel="Discard changes"
        cancelLabel="Stay here"
        onConfirm={() => {
          form?.discard();
          if (blocker.state === "blocked") blocker.proceed();
        }}
      />
    </div>
  );
}
Component.displayName = "SettingsPage";

const Heading = ({ title, sub }: { title: string; sub: string }) => (
  <div className="flex flex-col gap-1.5">
    <h2 id="settings-h" className="m-0 font-display text-h2-lg font-extrabold">
      {title}
    </h2>
    <p className="m-0 text-muted">{sub}</p>
  </div>
);

/** Wires a draft value to the page footer. */
function useDraft<T>(
  server: T | undefined,
  onForm: (f: FormApi | null) => void,
  persist: (v: T) => Promise<unknown>,
  onSaved?: (v: T) => void,
) {
  const toast = useToast();
  const [draft, setDraft] = useState<T | undefined>(server);
  useEffect(() => setDraft(server), [server]);
  const dirty = server !== undefined && JSON.stringify(draft) !== JSON.stringify(server);
  const m = useMutation({
    mutationFn: () => persist(draft as T),
    onSuccess: () => {
      onSaved?.(draft as T);
      toast({ title: "Settings saved" });
    },
  });
  useEffect(() => {
    onForm({
      dirty,
      saving: m.isPending,
      save: () => m.mutate(),
      discard: () => setDraft(server),
      error: m.error ? errorMessage(m.error) : undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, m.isPending, m.error, server, draft]);
  useEffect(() => () => onForm(null), [onForm]);
  return [draft, setDraft] as const;
}

// ─── Profile ─────────────────────────────────────────────────────────────
const ZONES = [
  "America/Chicago",
  "America/New_York",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Africa/Lagos",
  "Asia/Singapore",
  "Australia/Sydney",
  "UTC",
];

function ProfileTab({ onForm }: { onForm: (f: FormApi | null) => void }) {
  const qc = useQueryClient();
  const me = useMe().data;
  const server = me
    ? { fullName: me.fullName, displayName: me.displayName, timeZone: me.timeZone }
    : undefined;
  const [draft, setDraft] = useDraft(
    server && JSON.stringify(server),
    onForm,
    (v) => patch<User>("/me", JSON.parse(v)),
    () => void qc.invalidateQueries({ queryKey: meKey }),
  );
  if (!me || !draft) return <SkeletonCard />;
  const v = JSON.parse(draft) as NonNullable<typeof server>;
  const set = (p: Partial<typeof v>) => setDraft(JSON.stringify({ ...v, ...p }));
  return (
    <>
      <Heading title="Profile" sub="How you appear to the desk, and the time zone every time is shown in." />
      <div className="flex items-center gap-4">
        <Avatar name={v.displayName || me.fullName} size={72} />
        <p className="m-0 text-md text-muted">
          Your initials are shown wherever you’re named. Photo upload isn’t available yet.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name">
          {(c) => (
            <Input
              {...c}
              inputSize={44}
              value={v.fullName}
              onChange={(e) => set({ fullName: e.target.value })}
              autoComplete="name"
            />
          )}
        </Field>
        <Field
          label="Display name"
          hint="Shown in bylines, approvals and activity."
          error={!v.displayName.trim() ? "Display name can’t be empty." : undefined}
        >
          {(c) => (
            <Input
              {...c}
              inputSize={44}
              value={v.displayName}
              onChange={(e) => set({ displayName: e.target.value })}
            />
          )}
        </Field>
        <Field label="Work email" hint="Managed by your Owner.">
          {(c) => (
            <Input
              {...c}
              inputSize={44}
              value={me.email}
              readOnly
              aria-readonly="true"
              className="bg-surface-2"
            />
          )}
        </Field>
        <Field label="Role" hint="Ask an Owner to change it.">
          {(c) => (
            <Input
              {...c}
              inputSize={44}
              value={ROLE_LABEL[me.role]}
              readOnly
              aria-readonly="true"
              className="bg-surface-2"
            />
          )}
        </Field>
        <Field
          label="Time zone"
          hint={`Every time in the app is shown in this zone, labelled (now ${zoneAbbr(v.timeZone)}, ${zoneOffset(v.timeZone)}).`}
        >
          {(c) => (
            <Select
              {...c}
              inputSize={44}
              value={v.timeZone}
              onChange={(e) => set({ timeZone: e.target.value })}
            >
              {[...new Set([v.timeZone, ...ZONES])].map((z) => (
                <option key={z} value={z}>
                  {z.replace("_", " ")} ({zoneAbbr(z)})
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
    </>
  );
}

// ─── Notifications ───────────────────────────────────────────────────────
const EVENTS: Array<{ key: keyof NotificationPrefs["events"]; title: string; sub: string }> = [
  { key: "assigned", title: "Assigned to me", sub: "A story or approval is assigned to you" },
  { key: "approval_requested", title: "Approval requested", sub: "A draft is waiting for your review" },
  { key: "changes_or_rejected", title: "Changes requested / rejected", sub: "On drafts you submitted" },
  { key: "story_state", title: "Story verified or disputed", sub: "Stories you follow change state" },
  { key: "delivery_failed", title: "Delivery failed or unknown", sub: "Any target you approved" },
  { key: "source_unreachable", title: "Source unreachable", sub: "Sources you own" },
  { key: "token_expiring", title: "Token expiring", sub: "Social accounts, 7 days ahead" },
];
const CHANNELS = [
  { key: "inApp", label: "In-app" },
  { key: "email", label: "Email" },
  { key: "push", label: "Mobile push" },
] as const;

function NotificationsTab({ onForm }: { onForm: (f: FormApi | null) => void }) {
  const tz = useTz();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["prefs"],
    queryFn: () => get<NotificationPrefs>("/me/notification-prefs"),
  });
  const [p, setP] = useDraft(
    q.data,
    onForm,
    (v) => put<NotificationPrefs>("/me/notification-prefs", v),
    (v) => qc.setQueryData(["prefs"], v),
  );
  if (q.isError) return <ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} />;
  if (!p) return <SkeletonCard />;
  const setEvent = (k: keyof NotificationPrefs["events"], ch: "inApp" | "email" | "push", v: boolean) =>
    setP({ ...p, events: { ...p.events, [k]: { ...p.events[k], [ch]: v } } });
  return (
    <>
      <Heading
        title="Notifications"
        sub="Choose where each alert reaches you. Failures and incidents can’t be turned off in-app."
      />
      <div className="overflow-x-auto rounded-[12px] border border-line">
        <table className="w-full min-w-[560px] border-collapse">
          <caption className="sr-only">Notification channels for each event</caption>
          <thead>
            <tr className="bg-surface-2 text-left text-sm uppercase tracking-[0.06em] text-muted">
              <th scope="col" className="px-4 py-3 font-semibold">
                Event
              </th>
              {CHANNELS.map((c) => (
                <th key={c.key} scope="col" className="w-[120px] px-2 py-3 text-center font-semibold">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {EVENTS.map((e) => {
              const row = p.events[e.key];
              return (
                <tr key={e.key} className="border-t border-line-soft">
                  <th scope="row" className="px-4 py-3 text-left font-normal">
                    <span className="block font-semibold">{e.title}</span>
                    <span className="block text-sm text-muted">{e.sub}</span>
                  </th>
                  {CHANNELS.map((c) => {
                    const locked = c.key === "inApp" && row.inAppLocked;
                    return (
                      <td key={c.key} className="px-2 py-3 text-center">
                        <span className="inline-flex">
                          <Checkbox
                            size={20}
                            checked={row[c.key]}
                            disabled={locked}
                            onCheckedChange={(v) => setEvent(e.key, c.key, v)}
                            ariaLabel={`${e.title}: ${c.label}${locked ? " (always on)" : ""}`}
                          />
                        </span>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-3 rounded-[12px] border border-line p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="font-semibold">Quiet hours</span>
            <Switch
              label="Quiet hours"
              checked={p.quietHours.enabled}
              onCheckedChange={(v) => setP({ ...p, quietHours: { ...p.quietHours, enabled: v } })}
            />
          </div>
          {p.quietHours.enabled && (
            <div className="grid grid-cols-2 gap-2.5">
              <Field label={`From (${zoneAbbr(tz)})`}>
                {(c) => (
                  <Input
                    {...c}
                    type="time"
                    value={p.quietHours.start}
                    onChange={(e) => setP({ ...p, quietHours: { ...p.quietHours, start: e.target.value } })}
                  />
                )}
              </Field>
              <Field label={`Until (${zoneAbbr(tz)})`}>
                {(c) => (
                  <Input
                    {...c}
                    type="time"
                    value={p.quietHours.end}
                    onChange={(e) => setP({ ...p, quietHours: { ...p.quietHours, end: e.target.value } })}
                  />
                )}
              </Field>
            </div>
          )}
          <p className="m-0 text-md text-ink-2">
            {p.quietHours.enabled
              ? `${p.quietHours.start} – ${p.quietHours.end} ${zoneAbbr(tz)} · push muted. Failures and incidents still come through.`
              : "Off · push notifications arrive at any time."}
          </p>
        </div>
        <div className="flex flex-col gap-3 rounded-[12px] border border-line p-4">
          <Field label="Email digest">
            {(c) => (
              <Select
                {...c}
                inputSize={44}
                value={p.emailDigest}
                onChange={(e) =>
                  setP({ ...p, emailDigest: e.target.value as NotificationPrefs["emailDigest"] })
                }
              >
                <option value="daily">Daily at 08:00 {zoneAbbr(tz)}</option>
                <option value="instant">Instant (each email on its own)</option>
                <option value="off">Off</option>
              </Select>
            )}
          </Field>
        </div>
      </div>
    </>
  );
}

// ─── Security ────────────────────────────────────────────────────────────
interface SessionsResponse {
  items: Array<{ id: string; device: string; meta: string; current: boolean }>;
  security: { twoFactor: boolean; method: string; recoveryCodesLeft: number };
}

function SecurityTab({ onForm }: { onForm: (f: FormApi | null) => void }) {
  useEffect(() => onForm(null), [onForm]);
  const qc = useQueryClient();
  const toast = useToast();
  const signOut = useSignOut();
  const q = useQuery({ queryKey: ["sessions"], queryFn: () => get<SessionsResponse>("/me/sessions") });
  const [confirmCodes, setConfirmCodes] = useState(false);
  const codes = useMutation({
    mutationFn: () => post<{ codes: string[] }>("/me/recovery-codes"),
    onSuccess: () => setConfirmCodes(false),
  });
  const end = useMutation({
    mutationFn: (id: string) => del(`/me/sessions/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["sessions"] });
      toast({ title: "Session signed out" });
    },
  });
  if (q.isPending) return <SkeletonCard />;
  if (q.isError) return <ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} />;
  const s = q.data.security;
  return (
    <>
      <Heading title="Security" sub="Two-step verification, your password and where you’re signed in." />
      <Block title="Two-step verification">
        <p className="m-0">
          <strong className={s.twoFactor ? "text-ok-fg" : "text-danger-fg"}>
            {s.twoFactor ? "On" : "Off"}
          </strong>
          {s.twoFactor
            ? ` · ${s.method} · ${s.recoveryCodesLeft} recovery codes left`
            : " · ask an Owner to require it for your account"}
        </p>
        {s.twoFactor && (
          <div>
            <Button size={40} onClick={() => setConfirmCodes(true)}>
              Generate new recovery codes
            </Button>
          </div>
        )}
        {codes.data && (
          <div className="flex flex-col gap-2 rounded-card border border-line bg-surface-2 p-3">
            <p role="status" className="m-0 text-md font-semibold">
              New codes. Save them somewhere safe now; they won’t be shown again.
            </p>
            <ul className="m-0 grid list-none grid-cols-2 gap-1 p-0 font-mono text-base sm:grid-cols-4">
              {codes.data.codes.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <div>
              <Button
                size={36}
                onClick={() =>
                  void navigator.clipboard
                    ?.writeText(codes.data.codes.join("\n"))
                    .then(() => toast({ title: "Codes copied" }))
                }
              >
                Copy codes
              </Button>
            </div>
          </div>
        )}
      </Block>
      <PasswordBlock />
      <Block title="Where you’re signed in">
        <ul className="m-0 flex list-none flex-col p-0">
          {q.data.items.map((x) => (
            <li
              key={x.id}
              className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft py-3 first:border-t-0 first:pt-0"
            >
              <span className="flex flex-col">
                <span className="font-semibold">
                  {x.device}
                  {x.current && (
                    <span className="ml-2 rounded-full bg-ok-tint px-2 py-px text-sm font-semibold text-ok-fg">
                      This device
                    </span>
                  )}
                </span>
                <span className="text-md text-muted">{x.meta}</span>
              </span>
              {x.current ? (
                <Button size={36} onClick={() => void signOut()}>
                  Sign out
                </Button>
              ) : (
                <Button
                  size={36}
                  variant="ghost-danger"
                  loading={end.isPending && end.variables === x.id}
                  onClick={() => end.mutate(x.id)}
                >
                  Sign out<span className="sr-only"> {x.device}</span>
                </Button>
              )}
            </li>
          ))}
        </ul>
        {end.error && <Alert tone="danger">{errorMessage(end.error)}</Alert>}
      </Block>
      <ConfirmDialog
        open={confirmCodes}
        onOpenChange={setConfirmCodes}
        title="Generate new recovery codes?"
        consequences={[
          "Your current recovery codes stop working straight away.",
          "You’ll see 8 new codes once. Save them before leaving the page.",
        ]}
        confirmLabel="Generate new codes"
        confirmVariant="primary"
        cancelLabel="Keep current codes"
        onConfirm={() => codes.mutate()}
        pending={codes.isPending}
        error={codes.error ? errorMessage(codes.error) : undefined}
      />
    </>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 rounded-[12px] border border-line p-4">
      <h3 id={id} className="m-0 text-lg font-bold">
        {title}
      </h3>
      {children}
    </section>
  );
}

function PasswordBlock() {
  const toast = useToast();
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [touched, setTouched] = useState(false);
  const strengthId = useId();
  const weak = !PASSWORD_RULES.every((r) => r.test(next));
  const mismatch = again !== next;
  const m = useMutation({
    mutationFn: () => post("/me/password", { current: cur, next }),
    onSuccess: () => {
      setCur("");
      setNext("");
      setAgain("");
      setTouched(false);
      toast({
        title: "Password changed",
        body: "Other devices stay signed in. Sign them out below if you need to.",
      });
    },
  });
  return (
    <Block title="Change password">
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (cur && !weak && !mismatch) m.mutate();
        }}
      >
        <Field
          label="Current password"
          className="sm:col-span-2"
          error={touched && !cur ? "Enter your current password." : undefined}
        >
          {(c) => (
            <Input
              {...c}
              type="password"
              autoComplete="current-password"
              value={cur}
              onChange={(e) => setCur(e.target.value)}
            />
          )}
        </Field>
        <Field label="New password" error={touched && weak ? "Meet every rule below." : undefined}>
          {(c) => (
            <Input
              {...c}
              type="password"
              autoComplete="new-password"
              aria-describedby={cx(c["aria-describedby"], strengthId)}
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
          )}
        </Field>
        <Field
          label="Repeat new password"
          error={touched && mismatch ? "The passwords don’t match." : undefined}
        >
          {(c) => (
            <Input
              {...c}
              type="password"
              autoComplete="new-password"
              value={again}
              onChange={(e) => setAgain(e.target.value)}
            />
          )}
        </Field>
        <div className="sm:col-span-2">
          <PasswordStrength password={next} id={strengthId} />
        </div>
        {m.error && (
          <p role="alert" className="m-0 text-md font-semibold text-danger-fg sm:col-span-2">
            {errorMessage(m.error)}
          </p>
        )}
        <div className="sm:col-span-2">
          <Button type="submit" size={40} variant="primary" loading={m.isPending}>
            Change password
          </Button>
        </div>
      </form>
    </Block>
  );
}

// ─── Appearance (this device) ────────────────────────────────────────────
function Swatch({ dark }: { dark?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex h-14 w-full gap-1.5 rounded-[8px] border border-line p-1.5",
        dark ? "bg-swatch-dark-bg" : "bg-canvas",
      )}
    >
      <span className={cx("w-4 rounded-[4px]", dark ? "bg-swatch-dark-side" : "bg-graphite-900")} />
      <span className={cx("flex-1 rounded-[4px]", dark ? "bg-swatch-dark-card" : "bg-surface")} />
    </span>
  );
}

function AppearanceTab({ onForm }: { onForm: (f: FormApi | null) => void }) {
  const [saved, setSaved] = useState<Appearance>(loadAppearance);
  const [a, setA] = useDraft(
    saved,
    onForm,
    async (v) => saveAppearance(v),
    (v) => setSaved(v),
  );
  // Preview live; Discard (or leaving) restores the saved look.
  useEffect(() => {
    if (a) applyAppearance(a);
  }, [a]);
  useEffect(() => () => applyAppearance(loadAppearance()), []);
  if (!a) return null;
  return (
    <>
      <Heading title="Appearance" sub="Applies to this browser only. Changes preview straight away." />
      <div className="flex flex-col gap-1.5">
        <span className="text-md font-semibold">Theme</span>
        <RadioCards<Appearance["theme"]>
          label="Theme"
          value={a.theme}
          onValueChange={(theme) => setA({ ...a, theme })}
          className="grid gap-2.5 sm:grid-cols-3"
          options={[
            { value: "light", label: "Light", preview: <Swatch /> },
            { value: "dark", label: "Dark", preview: <Swatch dark /> },
            {
              value: "system",
              label: "Match system",
              preview: <Swatch />,
              description: "Follows your device setting",
            },
          ]}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-md font-semibold">Table density</span>
        <div className="self-start">
          <SegmentedControl<Appearance["density"]>
            label="Table density"
            value={a.density}
            onChange={(density) => setA({ ...a, density })}
            options={[
              { value: "comfortable", label: "Comfortable" },
              { value: "compact", label: "Compact" },
            ]}
          />
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-[12px] border border-line p-4">
        <span className="flex flex-col">
          <span className="font-semibold">Reduce motion</span>
          <span className="text-md text-muted">
            Turns off transitions and animated loading states. Your system setting is always respected.
          </span>
        </span>
        <Switch
          label="Reduce motion"
          checked={a.reduceMotion}
          onCheckedChange={(reduceMotion) => setA({ ...a, reduceMotion })}
        />
      </div>
    </>
  );
}
