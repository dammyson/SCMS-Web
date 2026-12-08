import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FlaskConical, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Alert, ErrorState, ForbiddenInline } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Checkbox, RadioCards, Switch } from "@/components/ui/Checkbox";
import { Dialog, DialogClose } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, Input, Select } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tag } from "@/components/ui/Tag";
import { useToast } from "@/components/ui/Toast";
import { ApiError, errorMessage, get, patch, post } from "@/lib/api";
import {
  RULE_CATEGORIES,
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
    description: "Nothing is created. Use “Test” to see which stories it would pick.",
  },
  auto_draft: {
    label: "Auto-draft",
    tone: "active",
    dot: "circle",
    description:
      "When a matching story is verified, a draft is written and waits in Content Studio. Someone still reviews and approves it.",
  },
  auto_publish: {
    label: "Auto-publish (locked)",
    tone: "warn",
    dot: "rsquare",
    description: "Not available: every post needs a person's approval.",
  },
};

const PLATFORMS: Array<{ id: Platform; label: string }> = [
  { id: "x", label: "X" },
  { id: "instagram", label: "Instagram" },
  { id: "facebook", label: "Facebook" },
];

interface Form {
  name: string;
  category: RuleCategory;
  sportId: string;
  mode: Exclude<RuleMode, "auto_publish">;
  platforms: Platform[];
  minVerifiedClaims: string;
  minConfidence: string;
  maxSourceTier: string;
  perDay: string;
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
  allowedSourceIds: [],
  enabled: false,
};

const fromRule = (r: AutomationRule): Form => ({
  name: r.name,
  category: r.category,
  sportId: r.sportId ?? "",
  mode: r.mode === "auto_publish" ? "auto_draft" : r.mode,
  platforms: r.platforms,
  minVerifiedClaims: String(r.minVerifiedClaims),
  minConfidence: r.minConfidence == null ? "" : String(Math.round(r.minConfidence * 100)),
  maxSourceTier: r.maxSourceTier == null ? "" : String(r.maxSourceTier),
  perDay: r.perDay == null ? "" : String(r.perDay),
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
      description="Rules only look at verified stories. They never post: drafts always go to review."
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
      <div className="flex flex-col gap-5">
        {save.error && (
          <Alert tone="danger" live="alert">
            {errorMessage(save.error)}
            {save.error instanceof ApiError &&
              save.error.status === 409 &&
              " Reload to see the latest version."}
          </Alert>
        )}
        <Field label="Name" required error={touched ? errors.name : undefined}>
          {(c) => (
            <Input
              {...c}
              value={f.name}
              maxLength={128}
              autoFocus
              placeholder="Full-time results from official feeds"
              onChange={(e) => set({ name: e.target.value })}
            />
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kind of story" hint={rule ? "Fixed once the rule exists." : undefined}>
            {(c) => (
              <Select
                {...c}
                value={f.category}
                disabled={!!rule}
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
          <Field label="Sport" hint={rule ? "Fixed once the rule exists." : undefined}>
            {(c) => (
              <Select
                {...c}
                value={f.sportId}
                disabled={!!rule}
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

        <RadioCards
          label="What the rule does"
          value={f.mode}
          onValueChange={(v) => set({ mode: v })}
          options={(["off", "suggest", "auto_draft"] as const).map((m) => ({
            value: m,
            label: MODE[m].label,
            description: MODE[m].description,
          }))}
        />

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-md font-semibold">Draft for</legend>
          <div className="flex flex-wrap gap-4">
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
          </div>
          {touched && errors.platforms && (
            <span className="text-sm font-medium text-danger-fg" role="alert">
              {errors.platforms}
            </span>
          )}
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-md font-semibold">A story qualifies when</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Verified facts, at least">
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
            <Field
              label="Each fact's confidence, at least (%)"
              hint="Leave empty for no minimum."
              error={errors.confidence}
            >
              {(c) => (
                <Input
                  {...c}
                  type="number"
                  min={0}
                  max={100}
                  value={f.minConfidence}
                  onChange={(e) => set({ minConfidence: e.target.value })}
                />
              )}
            </Field>
            <Field label="Needs a source of tier" hint="Tier 1 is the most trusted.">
              {(c) => (
                <Select
                  {...c}
                  value={f.maxSourceTier}
                  onChange={(e) => set({ maxSourceTier: e.target.value })}
                >
                  <option value="">Any tier</option>
                  <option value="1">Tier 1</option>
                  <option value="2">Tier 2 or better</option>
                  <option value="3">Tier 3 or better</option>
                </Select>
              )}
            </Field>
            <Field label="Drafts a day, at most" hint="Leave empty for no limit.">
              {(c) => (
                <Input
                  {...c}
                  type="number"
                  min={1}
                  max={100}
                  value={f.perDay}
                  onChange={(e) => set({ perDay: e.target.value })}
                />
              )}
            </Field>
          </div>
          <p className="text-sm text-muted">Stories with a rumour or a disputed fact never qualify.</p>
        </fieldset>

        {data.sources.length > 0 && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-md font-semibold">Only from these sources</legend>
            <p className="text-sm text-muted">Tick none to allow every source.</p>
            <div className="grid max-h-48 gap-2 overflow-y-auto sm:grid-cols-2">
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

        <div className="flex items-center gap-3 rounded-card border border-line p-3">
          <Switch label="Rule is on" checked={f.enabled} onCheckedChange={(v) => set({ enabled: v })} />
          <span className="text-md">
            <span className="font-semibold">Rule is {f.enabled ? "on" : "off"}.</span>{" "}
            <span className="text-muted">
              {f.enabled ? "It runs on every newly verified story." : "Turn it on when the test looks right."}
            </span>
          </span>
        </div>
      </div>
    </Dialog>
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
                Would {rule.mode === "auto_draft" ? "draft" : "pick"} {sim.data.wouldActOn.length}{" "}
                {sim.data.wouldActOn.length === 1 ? "story" : "stories"}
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
        subtitle="Rules that pick verified stories and draft posts for review"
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
      {!forbidden && (
        <Alert tone="teal" live="none" title="Automation never posts">
          The most a rule can do is write a draft. Every post still goes through review and approval.
        </Alert>
      )}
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
                    {CATEGORY[r.category]} · {sport} · drafts for{" "}
                    {r.platforms.length
                      ? r.platforms.map((p) => PLATFORMS.find((x) => x.id === p)?.label ?? p).join(", ")
                      : "X, Instagram, Facebook"}
                  </p>
                  <p className="text-md">Qualifies with {summary(r, data).join(", ")}.</p>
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
