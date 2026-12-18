import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, FlaskConical, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Alert, ErrorState, ForbiddenInline } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Checkbox, Switch } from "@/components/ui/Checkbox";
import { SegmentedControl } from "@/components/ui/Chip";
import { ConfirmDialog, Dialog, DialogClose } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, Input, Select } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tag } from "@/components/ui/Tag";
import { useToast } from "@/components/ui/Toast";
import { ApiError, errorMessage, get, patch, post } from "@/lib/api";
import {
  DEFAULT_HOLD_MINUTES,
  RULE_CATEGORIES,
  type Autopost,
  type AutomationRule,
  type RuleCategory,
  type RuleMode,
  type Simulation,
} from "@/lib/live/handlers/admin";
import type { Platform, StatusMeta } from "@/types/domain";

const KEY = ["automation"] as const;

interface AutomationData {
  rules: AutomationRule[];
  sports: Array<{ id: string; name: string }>;
  sources: Array<{ id: string; name: string; tier: number }>;
  /** Missing when the data predates the auto-posting switch (e.g. cached across a reload). */
  autopost?: Autopost;
}

const CATEGORY: Record<RuleCategory, string> = {
  match_result: "Match results",
  news: "News",
  preview: "Match previews",
  transfer: "Transfers",
  comparison: "Comparisons",
};

const MODE: Record<RuleMode, StatusMeta & { description: string }> = {
  off: { label: "Off", tone: "neutral", dot: "square", description: "The rule does nothing." },
  suggest: {
    label: "Watch only",
    tone: "info",
    dot: "circle",
    description: "Nothing is created. Use Test to see which stories it would pick.",
  },
  auto_draft: {
    label: "Draft for review",
    tone: "active",
    dot: "circle",
    description: "A draft is written and sent to review. Someone approves it before it posts.",
  },
  auto_publish: {
    label: "Auto-post",
    tone: "warn",
    dot: "rsquare",
    description: "Written, approved by the Automation user and posted to every connected account below.",
  },
};

const MODES = ["off", "suggest", "auto_draft", "auto_publish"] as const;

function conditions(f: Form, data: AutomationData): string {
  const n = Number(f.minVerifiedClaims || 0);
  const out = [`${n}+ verified ${n === 1 ? "fact" : "facts"}`];
  if (f.minConfidence !== "") out.push(`≥ ${f.minConfidence}% confidence`);
  if (f.maxSourceTier !== "") out.push(`tier ${f.maxSourceTier}+ source`);
  out.push(f.perDay ? `max ${f.perDay}/day` : "no daily limit");
  if (f.allowedSourceIds.length) out.push(`${f.allowedSourceIds.length} of ${data.sources.length} sources`);
  return out.join(" · ");
}

const HOLD_OPTIONS = [
  { value: 0, label: "Post immediately" },
  { value: 15, label: "Hold 15 minutes" },
  { value: 30, label: "Hold 30 minutes" },
  { value: 60, label: "Hold 1 hour" },
  { value: 120, label: "Hold 2 hours" },
];

const GAP_OPTIONS = [
  { value: 0, label: "No spacing" },
  { value: 30, label: "30 minutes" },
  { value: 60, label: "1 hour" },
  { value: 120, label: "2 hours" },
  { value: 240, label: "4 hours" },
];

const minutes = (m: number) => (m % 60 === 0 ? `${m / 60} ${m === 60 ? "hour" : "hours"}` : `${m} minutes`);

function timing(r: AutomationRule): string {
  const when = r.holdMinutes
    ? `posts ${minutes(r.holdMinutes)} after it's written`
    : "posts as soon as it's written";
  return r.minGapMinutes ? `${when}, at least ${minutes(r.minGapMinutes)} apart per account` : when;
}

const PLATFORMS: Array<{ id: Platform; label: string }> = [
  { id: "x", label: "X" },
  { id: "instagram", label: "Instagram" },
  { id: "facebook", label: "Facebook" },
];

interface Form {
  name: string;
  category: RuleCategory;
  sportId: string;
  mode: RuleMode;
  platforms: Platform[];
  minVerifiedClaims: string;
  minConfidence: string;
  maxSourceTier: string;
  perDay: string;
  holdMinutes: string;
  minGapMinutes: string;
  allowedSourceIds: string[];
  enabled: boolean;
}

const blank: Form = {
  name: "",
  category: "match_result",
  sportId: "",
  mode: "suggest",
  platforms: ["x"],
  minVerifiedClaims: "1",
  minConfidence: "",
  maxSourceTier: "",
  perDay: "5",
  holdMinutes: String(DEFAULT_HOLD_MINUTES),
  minGapMinutes: "0",
  allowedSourceIds: [],
  enabled: false,
};

const fromRule = (r: AutomationRule): Form => ({
  name: r.name,
  category: r.category,
  sportId: r.sportId ?? "",
  mode: r.mode,
  platforms: r.platforms,
  minVerifiedClaims: String(r.minVerifiedClaims),
  minConfidence: r.minConfidence == null ? "" : String(Math.round(r.minConfidence * 100)),
  maxSourceTier: r.maxSourceTier == null ? "" : String(r.maxSourceTier),
  perDay: r.perDay == null ? "" : String(r.perDay),
  holdMinutes: String(r.holdMinutes),
  minGapMinutes: String(r.minGapMinutes),
  allowedSourceIds: r.allowedSourceIds,
  enabled: r.enabled,
});

function payload(f: Form) {
  return {
    name: f.name,
    mode: f.mode,
    platforms: f.platforms,
    minVerifiedClaims: Number(f.minVerifiedClaims || 0),
    minConfidence: f.minConfidence === "" ? null : Number(f.minConfidence) / 100,
    maxSourceTier: f.maxSourceTier === "" ? null : Number(f.maxSourceTier),
    perDay: f.perDay === "" ? null : Number(f.perDay),
    holdMinutes: Number(f.holdMinutes),
    minGapMinutes: Number(f.minGapMinutes),
    allowedSourceIds: f.allowedSourceIds,
    enabled: f.enabled,
  };
}

function summary(r: AutomationRule, data: AutomationData): string[] {
  const out = [`${r.minVerifiedClaims}+ verified ${r.minVerifiedClaims === 1 ? "fact" : "facts"}`];
  if (r.minConfidence != null) out.push(`confidence ≥ ${Math.round(r.minConfidence * 100)}%`);
  if (r.maxSourceTier != null) out.push(`a tier ${r.maxSourceTier} source or better`);
  if (r.allowedSourceIds.length)
    out.push(
      `only from ${r.allowedSourceIds
        .map((id) => data.sources.find((s) => s.id === id)?.name ?? "a removed source")
        .join(", ")}`,
    );
  if (r.perDay) out.push(`at most ${r.perDay} a day`);
  out.push("no rumours or disputed facts");
  return out;
}

function RuleDialog({
  rule,
  data,
  onClose,
}: {
  rule: AutomationRule | null;
  data: AutomationData;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState<Form>(rule ? fromRule(rule) : blank);
  const [touched, setTouched] = useState(false);
  const set = (p: Partial<Form>) => setF((cur) => ({ ...cur, ...p }));

  const save = useMutation({
    mutationFn: () =>
      rule
        ? patch<AutomationRule>(`/automation/${rule.id}`, { ...payload(f), expectedVersion: rule.version })
        : post<AutomationRule>("/automation", { ...payload(f), category: f.category, sportId: f.sportId }),
    onSuccess: async (r) => {
      await qc.invalidateQueries({ queryKey: KEY });
      toast({ title: rule ? `${r.name} saved` : `${r.name} created` });
      onClose();
    },
  });

  const conf = f.minConfidence === "" ? null : Number(f.minConfidence);
  const errors = {
    name: !f.name.trim() ? "Give the rule a name." : undefined,
    platforms: !f.platforms.length ? "Pick at least one platform." : undefined,
    confidence: conf != null && !(conf >= 0 && conf <= 100) ? "Between 0 and 100." : undefined,
  };
  const ok = !Object.values(errors).some(Boolean);

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={rule ? `Edit ${rule.name}` : "New automation rule"}
      description="Rules only act on verified stories."
      width={680}
      footer={
        <>
          <DialogClose asChild>
            <Button>Cancel</Button>
          </DialogClose>
          <Button
            variant="primary"
            loading={save.isPending}
            onClick={() => {
              setTouched(true);
              if (ok) save.mutate();
            }}
          >
            {rule ? "Save rule" : "Create rule"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {save.error && (
          <Alert tone="danger" live="alert">
            {errorMessage(save.error)}
            {save.error instanceof ApiError &&
              save.error.status === 409 &&
              " Reload to see the latest version."}
          </Alert>
        )}
        <div className="grid gap-3 sm:grid-cols-[3fr_2fr_2fr]">
          <Field label="Name" required error={touched ? errors.name : undefined}>
            {(c) => (
              <Input
                {...c}
                value={f.name}
                maxLength={128}
                autoFocus
                placeholder="Full-time results"
                onChange={(e) => set({ name: e.target.value })}
              />
            )}
          </Field>
          <Field label="Kind of story">
            {(c) => (
              <Select
                {...c}
                value={f.category}
                disabled={!!rule}
                title={rule ? "Fixed once the rule exists." : undefined}
                onChange={(e) => set({ category: e.target.value as RuleCategory })}
              >
                {RULE_CATEGORIES.map((k) => (
                  <option key={k} value={k}>
                    {CATEGORY[k]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Sport">
            {(c) => (
              <Select
                {...c}
                value={f.sportId}
                disabled={!!rule}
                title={rule ? "Fixed once the rule exists." : undefined}
                onChange={(e) => set({ sportId: e.target.value })}
              >
                <option value="">Any sport</option>
                {data.sports.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-md font-semibold">What the rule does</span>
          <SegmentedControl<RuleMode>
            label="What the rule does"
            value={f.mode}
            onChange={(mode) => set({ mode })}
            options={MODES.map((m) => ({ value: m, label: MODE[m].label }))}
          />
          <p className="m-0 text-sm text-muted">{MODE[f.mode].description}</p>
        </div>

        {f.mode === "auto_publish" && (
          <div className="flex flex-col gap-2">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="When to post">
                {(c) => (
                  <Select {...c} value={f.holdMinutes} onChange={(e) => set({ holdMinutes: e.target.value })}>
                    {HOLD_OPTIONS.map((o) => (
                      <option key={o.value} value={String(o.value)}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Space posts per account by">
                {(c) => (
                  <Select
                    {...c}
                    value={f.minGapMinutes}
                    onChange={(e) => set({ minGapMinutes: e.target.value })}
                  >
                    {GAP_OPTIONS.map((o) => (
                      <option key={o.value} value={String(o.value)}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </div>
            {!data.autopost?.enabled && (
              <p className="m-0 text-sm font-medium text-warn-ink-2">
                Auto-posting is switched off, so drafts wait in review until you switch it on.
              </p>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <legend className="float-left mr-1 text-md font-semibold">
              {f.mode === "auto_publish" ? "Post to" : "Draft for"}
            </legend>
            {PLATFORMS.map((p) => (
              <Checkbox
                key={p.id}
                label={p.label}
                checked={f.platforms.includes(p.id)}
                onCheckedChange={(on) =>
                  set({ platforms: on ? [...f.platforms, p.id] : f.platforms.filter((x) => x !== p.id) })
                }
              />
            ))}
          </fieldset>
          <span className="inline-flex items-center gap-2 text-md">
            <Switch label="Rule is on" checked={f.enabled} onCheckedChange={(v) => set({ enabled: v })} />
            <span className="font-semibold">Rule is {f.enabled ? "on" : "off"}</span>
          </span>
        </div>
        {touched && errors.platforms && (
          <span className="-mt-2 text-sm font-medium text-danger-fg" role="alert">
            {errors.platforms}
          </span>
        )}

        <details className="group rounded-card border border-line" open={!!errors.confidence || undefined}>
          <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
            <ChevronRight
              size={16}
              aria-hidden="true"
              className="shrink-0 transition-transform group-open:rotate-90"
            />
            <span className="font-semibold">Conditions</span>
            <span className="min-w-0 truncate text-sm text-muted">{conditions(f, data)}</span>
          </summary>
          <div className="flex flex-col gap-3 border-t border-line p-3">
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Verified facts, min">
                {(c) => (
                  <Input
                    {...c}
                    type="number"
                    min={0}
                    max={20}
                    value={f.minVerifiedClaims}
                    onChange={(e) => set({ minVerifiedClaims: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Confidence, min %" error={errors.confidence}>
                {(c) => (
                  <Input
                    {...c}
                    type="number"
                    min={0}
                    max={100}
                    placeholder="Any"
                    value={f.minConfidence}
                    onChange={(e) => set({ minConfidence: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Source tier">
                {(c) => (
                  <Select
                    {...c}
                    value={f.maxSourceTier}
                    onChange={(e) => set({ maxSourceTier: e.target.value })}
                  >
                    <option value="">Any</option>
                    <option value="1">Tier 1</option>
                    <option value="2">Tier 2+</option>
                    <option value="3">Tier 3+</option>
                  </Select>
                )}
              </Field>
              <Field label={f.mode === "auto_publish" ? "Posts a day, max" : "Drafts a day, max"}>
                {(c) => (
                  <Input
                    {...c}
                    type="number"
                    min={1}
                    max={100}
                    placeholder="No limit"
                    value={f.perDay}
                    onChange={(e) => set({ perDay: e.target.value })}
                  />
                )}
              </Field>
            </div>
            {data.sources.length > 0 && (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-md font-semibold">
                  Only from these sources <span className="font-normal text-muted">(none ticked = any)</span>
                </legend>
                <div className="grid max-h-36 gap-2 overflow-y-auto sm:grid-cols-2">
                  {data.sources.map((s) => (
                    <Checkbox
                      key={s.id}
                      label={`${s.name} · tier ${s.tier}`}
                      checked={f.allowedSourceIds.includes(s.id)}
                      onCheckedChange={(on) =>
                        set({
                          allowedSourceIds: on
                            ? [...f.allowedSourceIds, s.id]
                            : f.allowedSourceIds.filter((x) => x !== s.id),
                        })
                      }
                    />
                  ))}
                </div>
              </fieldset>
            )}
            <p className="m-0 text-sm text-muted">Stories with a rumour or a disputed fact never qualify.</p>
          </div>
        </details>
      </div>
    </Dialog>
  );
}

function AutopostPanel({ autopost, rules }: { autopost: Autopost; rules: AutomationRule[] }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [confirming, setConfirming] = useState<"on" | "off" | null>(null);
  const live = rules.filter((r) => r.enabled && r.mode === "auto_publish");
  const flip = useMutation({
    mutationFn: (enabled: boolean) => post<Autopost>("/automation/autopost", { enabled }),
    onSuccess: async (a) => {
      await qc.invalidateQueries({ queryKey: KEY });
      setConfirming(null);
      toast({
        title: a.enabled ? "Auto-posting is on" : "Auto-posting is off",
        body: a.cancelledJobs ? `${a.cancelledJobs} held posts were cancelled.` : undefined,
      });
    },
  });

  return (
    <section
      aria-label="Auto-posting"
      className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-4 md:flex-row md:items-center"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-bold">Auto-posting</h2>
          <StatusBadge
            meta={
              autopost.enabled
                ? { label: "On", tone: "warn", dot: "circle" }
                : { label: "Off", tone: "neutral", dot: "square" }
            }
          />
        </div>
        <p className="text-md text-muted">
          {!autopost.serverAllows
            ? "This server doesn't allow it yet. Set AUTOMATION_AUTO_PUBLISH_ENABLED=true in the backend .env and restart it."
            : autopost.enabled
              ? `${live.length} ${live.length === 1 ? "rule posts" : "rules post"} to your live accounts by themselves. ${
                  autopost.pendingJobs
                } automated ${autopost.pendingJobs === 1 ? "post is" : "posts are"} waiting to go out.`
              : "Rules set to Auto-post send their drafts to review instead. Nothing posts without approval."}
        </p>
      </div>
      <Switch
        label="Auto-posting"
        checked={autopost.enabled}
        disabled={!autopost.serverAllows || flip.isPending}
        onCheckedChange={(on) => setConfirming(on ? "on" : "off")}
        showState
      />
      <ConfirmDialog
        open={confirming === "on"}
        onOpenChange={(o) => !o && setConfirming(null)}
        title="Switch auto-posting on?"
        confirmLabel="Switch on"
        confirmVariant="primary"
        cancelLabel="Not now"
        consequences={[
          live.length
            ? `${live.map((r) => r.name).join(", ")} will post to your real X, Instagram and Facebook accounts without asking.`
            : "No rule is set to Auto-post yet, so nothing changes until you set one.",
          "Each post is recorded as approved by the Automation user.",
          "Pause publishing still stops every post at once.",
        ]}
        onConfirm={() => flip.mutate(true)}
        pending={flip.isPending}
        error={flip.error ? errorMessage(flip.error) : undefined}
      />
      <ConfirmDialog
        open={confirming === "off"}
        onOpenChange={(o) => !o && setConfirming(null)}
        title="Switch auto-posting off?"
        confirmLabel="Switch off"
        cancelLabel="Keep it on"
        consequences={[
          autopost.pendingJobs
            ? `${autopost.pendingJobs} automated ${autopost.pendingJobs === 1 ? "post that hasn't" : "posts that haven't"} gone out yet will be cancelled.`
            : "No automated post is waiting, so nothing is cancelled.",
          "New drafts from Auto-post rules will wait in review.",
        ]}
        onConfirm={() => flip.mutate(false)}
        pending={flip.isPending}
        error={flip.error ? errorMessage(flip.error) : undefined}
      />
    </section>
  );
}

function SimulateDialog({ rule, onClose }: { rule: AutomationRule; onClose: () => void }) {
  const [hours, setHours] = useState(48);
  const sim = useQuery({
    queryKey: ["automation-sim", rule.id, rule.version, hours],
    queryFn: () => post<Simulation>(`/automation/${rule.id}/simulate?hours=${hours}`),
  });
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Test “${rule.name}”`}
      description="A dry run against recent stories. Nothing is drafted or posted."
      width={640}
      footer={
        <DialogClose asChild>
          <Button>Close</Button>
        </DialogClose>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Look back over" className="w-48">
          {(c) => (
            <Select {...c} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
              <option value={24}>24 hours</option>
              <option value={48}>48 hours</option>
              <option value={168}>7 days</option>
              <option value={336}>14 days</option>
            </Select>
          )}
        </Field>
        {sim.isPending ? (
          <SkeletonCard lines={3} />
        ) : sim.isError ? (
          <Alert tone="danger" live="alert">
            {errorMessage(sim.error)}
          </Alert>
        ) : (
          <>
            <section aria-label="Would act on">
              <h3 className="mb-2 text-md font-bold">
                Would {rule.mode === "auto_publish" ? "post" : rule.mode === "auto_draft" ? "draft" : "pick"}{" "}
                {sim.data.wouldActOn.length} {sim.data.wouldActOn.length === 1 ? "story" : "stories"}
              </h3>
              {sim.data.wouldActOn.length ? (
                <ul className="flex flex-col gap-1.5">
                  {sim.data.wouldActOn.map((s) => (
                    <li
                      key={s.storyId}
                      className="rounded-card border border-ok-tint-border bg-ok-tint px-3 py-2"
                    >
                      {s.title}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-md text-muted">No recent story meets every condition.</p>
              )}
            </section>
            {sim.data.skipped.length > 0 && (
              <details className="rounded-card border border-line">
                <summary className="cursor-pointer px-3 py-2 font-semibold">
                  Skipped {sim.data.skipped.length} {sim.data.skipped.length === 1 ? "story" : "stories"}
                </summary>
                <ul className="flex max-h-64 flex-col gap-2 overflow-y-auto px-3 pb-3">
                  {sim.data.skipped.map((s) => (
                    <li key={s.storyId}>
                      <div className="font-medium">{s.title}</div>
                      <div className="text-sm text-muted">{s.reasons.join(" · ")}</div>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}

export function Component() {
  const q = useQuery({ queryKey: KEY, queryFn: () => get<AutomationData>("/automation") });
  const qc = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState<AutomationRule | "new" | null>(null);
  const [testing, setTesting] = useState<AutomationRule | null>(null);

  const toggle = useMutation({
    mutationFn: (r: AutomationRule) =>
      patch<AutomationRule>(`/automation/${r.id}`, { enabled: !r.enabled, expectedVersion: r.version }),
    onSuccess: async (r) => {
      await qc.invalidateQueries({ queryKey: KEY });
      toast({ title: r.enabled ? `${r.name} is on` : `${r.name} is off` });
    },
  });

  const forbidden = q.error instanceof ApiError && q.error.isForbidden;
  const data = q.data;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Automation"
        subtitle="Rules that turn verified stories into drafts or posts"
        actions={
          data && (
            <Button
              variant="primary"
              size={50}
              className="text-base font-semibold"
              icon={<Plus size={16} aria-hidden="true" />}
              onClick={() => setEditing("new")}
            >
              New rule
            </Button>
          )
        }
      />
      {data?.autopost && <AutopostPanel autopost={data.autopost} rules={data.rules} />}
      {toggle.error && (
        <Alert tone="danger" live="alert">
          {errorMessage(toggle.error)}
        </Alert>
      )}
      {q.isPending ? (
        <SkeletonCard lines={4} />
      ) : forbidden ? (
        <ForbiddenInline message={(q.error as ApiError).message} />
      ) : q.isError || !data ? (
        <ErrorState onRetry={() => void q.refetch()} />
      ) : !data.rules.length ? (
        <EmptyState
          title="No rules yet"
          action={
            <Button variant="primary" onClick={() => setEditing("new")}>
              Create the first rule
            </Button>
          }
        >
          Start with “Watch only” and use Test to see what a rule would pick before letting it draft.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {data.rules.map((r) => {
            const sport = data.sports.find((s) => s.id === r.sportId)?.name ?? "Any sport";
            return (
              <li
                key={r.id}
                className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-4 md:flex-row md:items-start"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold">{r.name}</h2>
                    <StatusBadge meta={MODE[r.mode]} />
                    {!r.enabled && <Tag>Paused</Tag>}
                  </div>
                  <p className="text-md text-muted">
                    {CATEGORY[r.category]} · {sport} · {r.mode === "auto_publish" ? "posts to" : "drafts for"}{" "}
                    {r.platforms.length
                      ? r.platforms.map((p) => PLATFORMS.find((x) => x.id === p)?.label ?? p).join(", ")
                      : "X, Instagram, Facebook"}
                  </p>
                  <p className="text-md">Qualifies with {summary(r, data).join(", ")}.</p>
                  {r.mode === "auto_publish" && (
                    <p className="text-md text-muted">
                      {data.autopost?.enabled
                        ? `Auto-posts: ${timing(r)}.`
                        : "Auto-posting is off, so its drafts wait in review."}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Switch
                    label={`${r.name} on`}
                    checked={r.enabled}
                    disabled={toggle.isPending}
                    onCheckedChange={() => toggle.mutate(r)}
                    showState
                  />
                  <Button
                    size={36}
                    icon={<FlaskConical size={14} aria-hidden="true" />}
                    onClick={() => setTesting(r)}
                  >
                    Test
                  </Button>
                  <Button
                    size={36}
                    variant="ghost"
                    icon={<Pencil size={14} aria-hidden="true" />}
                    onClick={() => setEditing(r)}
                  >
                    Edit
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing && data && (
        <RuleDialog
          key={editing === "new" ? "new" : editing.id}
          rule={editing === "new" ? null : editing}
          data={data}
          onClose={() => setEditing(null)}
        />
      )}
      {testing && <SimulateDialog rule={testing} onClose={() => setTesting(null)} />}
    </div>
  );
}
