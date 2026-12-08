import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { useSearchParams } from "react-router-dom";
import { z } from "zod";
import { Alert, ErrorState, ForbiddenInline } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Checkbox, Switch } from "@/components/ui/Checkbox";
import { Drawer } from "@/components/ui/Dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Time } from "@/components/ui/Time";
import { useToast } from "@/components/ui/Toast";
import { ApiError, errorMessage, get, patch, post } from "@/lib/api";
import { cx, RIGHTS_LABEL, SOURCE_TYPE_LABEL } from "@/lib/format";
import { useCan, useTz } from "@/lib/session";
import { timeWithZone } from "@/lib/time";
import { useIsWide } from "@/lib/useMedia";
import type { RightsLevel, Source, SourceTier, SourceType } from "@/types/domain";

/** What the live server shows for a source whose credential is set (it never returns the reference itself). */
const STORED_REF = "Stored reference (hidden)";

interface SourcesResponse {
  items: Source[];
  totals: { authorized: number; enabled: number; unreachable: number };
}

const LANGS: Record<string, string> = { en: "English", es: "Spanish", fr: "French", pt: "Portuguese" };
const FIELD_GROUPS = [
  { key: "basic", label: "Headline, link, timestamps", fields: ["headline", "link", "timestamps"] },
  { key: "summary", label: "Summary (facts only)", fields: ["summary"] },
  { key: "full", label: "Full text and images", fields: ["full_text", "images"] },
] as const;

export function Component() {
  const [sp, setSp] = useSearchParams();
  const selectedId = sp.get("id");
  const tz = useTz();
  const canAdmin = useCan("admin.sources");
  const wide = useIsWide();
  const qc = useQueryClient();
  const toast = useToast();
  const [err, setErr] = useState<unknown>(null);
  const q = useQuery({ queryKey: ["sources"], queryFn: () => get<SourcesResponse>("/sources") });
  const d = q.data;
  const selected = selectedId === "new" ? null : d?.items.find((s) => s.id === selectedId);
  const panelOpen = selectedId === "new" || !!selected;
  const close = () => setSp({}, { replace: true });
  const open = (id: string) => setSp({ id }, { replace: true });

  const toggle = useMutation({
    mutationFn: (s: Source) => patch<Source>(`/sources/${s.id}`, { enabled: !s.enabled }),
    onMutate: () => setErr(null),
    onSuccess: async (s) => {
      await qc.invalidateQueries({ queryKey: ["sources"] });
      toast({ title: `${s.name} ${s.enabled ? "enabled" : "disabled"}` });
    },
    onError: setErr,
  });

  const failing = d?.items.filter((s) => s.health === "failing" && s.enabled) ?? [];

  const panel = panelOpen && d && (
    <SourceEditor
      key={selectedId}
      source={selected ?? undefined}
      readOnly={!canAdmin}
      onClose={close}
      onSaved={(s) => open(s.id)}
    />
  );

  return (
    <div className={cx("flex gap-5", wide && panelOpen ? "items-start" : "flex-col")}>
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        <PageHeader
          title="Sources"
          subtitle={
            d
              ? `${d.totals.authorized} authorized sources · ${d.totals.enabled} enabled · ${d.totals.unreachable} unreachable`
              : "Authorized feeds and APIs"
          }
          actions={
            canAdmin && (
              <Button
                variant="primary"
                size={50}
                className="text-base font-semibold"
                icon={<Plus size={16} aria-hidden="true" />}
                onClick={() => open("new")}
              >
                Add source
              </Button>
            )
          }
        />
        {!canAdmin && (
          <Alert tone="info" live="none">
            Only Owners can add or change sources. You can see their status and rights.
          </Alert>
        )}
        {failing.map((s) => (
          <Alert key={s.id} tone="warn" live="none" title={`${s.name} is unreachable.`}>
            Last successful sync {s.lastSuccessAt ? timeWithZone(s.lastSuccessAt, tz) : "never"}. Cause:{" "}
            {s.lastError ?? "unknown"}. No new items from this source doesn’t mean there’s no news — check the
            club directly for {s.name.split("—").pop()?.trim()} stories.
          </Alert>
        ))}
        {!!err &&
          (err instanceof ApiError && err.isForbidden ? (
            <ForbiddenInline message={err.message} />
          ) : (
            <Alert tone="danger" live="alert">
              {errorMessage(err)}
            </Alert>
          ))}

        {q.isPending ? (
          <SkeletonCard lines={5} />
        ) : q.isError || !d ? (
          <ErrorState onRetry={() => void q.refetch()} />
        ) : (
          <>
            <div className="overflow-x-auto rounded-panel border border-line bg-surface max-md:hidden">
              <table className="w-full min-w-[860px] border-collapse text-base">
                <caption className="sr-only">Sources</caption>
                <thead>
                  <tr className="text-left text-sm uppercase tracking-[0.06em] text-muted">
                    {["Name", "Type", "Tier", "Rights", "Enabled", "Last sync", "Next run"].map((h, i) => (
                      <th
                        key={h}
                        scope="col"
                        className={cx(
                          "px-2 py-3 font-semibold",
                          i === 0 && "pl-[18px]",
                          i === 6 && "pr-[18px]",
                        )}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {d.items.map((s) => {
                    const bad = s.health === "failing" && s.enabled;
                    return (
                      <tr
                        key={s.id}
                        className={cx(
                          "border-t border-line-soft",
                          bad && "bg-danger-tint",
                          s.id === selectedId && "shadow-[inset_4px_0_0_var(--teal-action)]",
                        )}
                      >
                        <td className="py-3 pl-[18px] pr-2">
                          <button
                            type="button"
                            onClick={() => open(s.id)}
                            className="relative flex flex-col items-start text-left after:absolute after:-inset-y-3 after:-inset-x-2 after:content-['']"
                          >
                            <span className="font-semibold text-ink hover:underline">{s.name}</span>
                            <span className="text-sm text-muted">
                              {s.sport[0]!.toUpperCase() + s.sport.slice(1)} ·{" "}
                              {LANGS[s.language] ?? s.language}
                            </span>
                          </button>
                        </td>
                        <td className="px-2 py-3">{SOURCE_TYPE_LABEL[s.type]}</td>
                        <td className="px-2 py-3">Tier {s.tier}</td>
                        <td className="whitespace-nowrap px-2 py-3">{RIGHTS_LABEL[s.rights]}</td>
                        <td className="px-2 py-3">
                          {canAdmin ? (
                            <Switch
                              checked={s.enabled}
                              label={`${s.name} enabled`}
                              showState
                              onCheckedChange={() => toggle.mutate(s)}
                            />
                          ) : (
                            <span className="text-md font-semibold">{s.enabled ? "On" : "Off"}</span>
                          )}
                        </td>
                        <td className={cx("whitespace-nowrap px-2 py-3", bad && "text-danger-fg")}>
                          <SyncCell s={s} />
                        </td>
                        <td className="whitespace-nowrap px-2 py-3 pr-[18px]">
                          {s.type === "manual" ? (
                            "Manual"
                          ) : s.nextRunAt && s.enabled ? (
                            <>
                              {bad ? "Retry " : ""}
                              <Time at={s.nextRunAt} />
                            </>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0 md:hidden">
              {d.items.map((s) => (
                <li
                  key={s.id}
                  className={cx(
                    "flex flex-col gap-2 rounded-card border border-line bg-surface p-3.5",
                    s.health === "failing" && s.enabled && "border-danger-border bg-danger-tint",
                  )}
                >
                  <button type="button" onClick={() => open(s.id)} className="text-left text-lg font-bold">
                    {s.name}
                  </button>
                  <span className="text-sm text-muted">
                    {SOURCE_TYPE_LABEL[s.type]} · Tier {s.tier} · {RIGHTS_LABEL[s.rights]}
                  </span>
                  <span className="flex flex-wrap items-center gap-2 text-sm">
                    <StatusBadge meta={HEALTH[s.health]} />
                    <span className={s.health === "failing" ? "text-danger-fg" : "text-muted"}>
                      <SyncCell s={s} />
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {wide ? (
        panel && <aside className="sticky top-[88px] w-[440px] shrink-0">{panel}</aside>
      ) : (
        <Drawer
          open={!!panel}
          onOpenChange={(o) => !o && close()}
          title={selected ? "Edit source" : "Add source"}
          hideTitle
          width={480}
        >
          {panel}
        </Drawer>
      )}
    </div>
  );
}
Component.displayName = "SourcesPage";

const HEALTH = {
  ok: { label: "Healthy", tone: "ok", dot: "circle" },
  failing: { label: "Failing", tone: "danger", dot: "square" },
  paused: { label: "Paused", tone: "warn", dot: "rsquare" },
  disabled: { label: "Off", tone: "neutral", dot: "circle" },
} as const;

function SyncCell({ s }: { s: Source }): ReactNode {
  if (s.health === "failing" && s.lastErrorAt)
    return (
      <>
        Failed <Time at={s.lastErrorAt} /> · {s.lastError?.match(/\d{3}/)?.[0] ?? "error"}
      </>
    );
  if (!s.lastSuccessAt) return "—";
  return (
    <>
      <Time at={s.lastSuccessAt} /> · ok
    </>
  );
}

const schema = z.object({
  name: z.string().trim().min(2, "Give the source a name."),
  url: z.string().trim().url("Use a full URL starting with https://").or(z.literal("")),
  type: z.enum(["rss", "api", "manual"]),
  pollIntervalSec: z.coerce.number(),
  language: z.string(),
  tier: z.coerce.number(),
  rights: z.enum(["facts_and_data", "link_and_headline", "metadata_only", "link_only", "reference_only"]),
  groups: z.array(z.string()),
  credentialRef: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || v === STORED_REF || /^(vault|env|db):[\w./:-]+$/.test(v),
      "Use a reference to the secret store, like env:FEED_TOKEN or db:<id>. Never paste the secret itself.",
    ),
  retentionNotes: z.string(),
});
type Form = z.input<typeof schema>;

function SourceEditor({
  source,
  readOnly,
  onClose,
  onSaved,
}: {
  source?: Source;
  readOnly: boolean;
  onClose: () => void;
  onSaved: (s: Source) => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [opMsg, setOpMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const defaults: Form = {
    name: source?.name ?? "",
    url: source?.url ?? "",
    type: source?.type ?? "rss",
    pollIntervalSec: source?.pollIntervalSec ?? 300,
    language: source?.language ?? "en",
    tier: source?.tier ?? 2,
    rights: source?.rights ?? "reference_only",
    groups: FIELD_GROUPS.filter((g) =>
      g.fields.some((f) => (source?.allowedFields ?? ["headline", "link", "timestamps"]).includes(f)),
    ).map((g) => g.key),
    credentialRef: source?.credentialRef ?? "",
    retentionNotes: source?.retentionNotes ?? "",
  };
  const { register, handleSubmit, formState, watch, setValue, reset } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  });
  useEffect(() => reset(defaults), [source?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = watch("groups");

  const save = handleSubmit(async (v) => {
    setErr(null);
    const bodyData = {
      name: v.name,
      url: v.url || undefined,
      type: v.type as SourceType,
      pollIntervalSec: Number(v.pollIntervalSec),
      language: v.language,
      tier: Number(v.tier) as SourceTier,
      rights: v.rights as RightsLevel,
      allowedFields: FIELD_GROUPS.filter((g) => v.groups.includes(g.key)).flatMap((g) => g.fields),
      credentialRef: v.credentialRef || undefined,
      retentionNotes: v.retentionNotes || undefined,
    };
    try {
      const s = source
        ? await patch<Source>(`/sources/${source.id}`, bodyData)
        : await post<Source>("/sources", bodyData);
      await qc.invalidateQueries({ queryKey: ["sources"] });
      toast({
        title: source ? "Source saved" : "Source added",
        body: source ? undefined : "It's polled on the next run.",
      });
      onSaved(s);
    } catch (e) {
      setErr(e);
    }
  });

  const op = useMutation({
    mutationFn: (o: "test" | "sync" | "pause") =>
      post<{ ok: boolean; message: string }>(`/sources/${source!.id}/${o}`),
    onMutate: () => {
      setOpMsg(null);
      setErr(null);
    },
    onSuccess: async (r) => {
      setOpMsg(r);
      await qc.invalidateQueries({ queryKey: ["sources"] });
    },
    onError: setErr,
  });

  return (
    <form
      noValidate
      onSubmit={save}
      aria-labelledby="src-h"
      className="flex flex-col gap-4 rounded-panel border border-line bg-surface p-6 max-2xl:rounded-none max-2xl:border-0"
    >
      <div className="flex items-center justify-between">
        <h2 id="src-h" className="m-0 font-display text-h2-lg font-extrabold">
          {readOnly ? "Source details" : source ? "Edit source" : "Add source"}
        </h2>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="relative flex h-9 w-9 items-center justify-center rounded-input text-ink-2 after:absolute after:-inset-1 after:content-[''] hover:bg-surface-2"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <fieldset disabled={readOnly} className="m-0 flex flex-col gap-4 border-0 p-0">
        <Field label="Name" error={formState.errors.name?.message}>
          {(p) => <Input {...p} {...register("name")} inputSize={46} />}
        </Field>
        <Field label="Feed URL" error={formState.errors.url?.message}>
          {(p) => <Input {...p} {...register("url")} type="url" inputSize={46} placeholder="https://" />}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type">
            {(p) => (
              <Select {...p} {...register("type")} inputSize={46}>
                <option value="rss">RSS</option>
                <option value="api">API</option>
                <option value="manual">Manual</option>
              </Select>
            )}
          </Field>
          <Field label="Poll interval">
            {(p) => (
              <Select {...p} {...register("pollIntervalSec")} inputSize={46}>
                {source?.pollIntervalSec !== undefined &&
                  ![60, 300, 900, 3600].includes(source.pollIntervalSec) && (
                    <option value={source.pollIntervalSec}>
                      Every {Math.round(source.pollIntervalSec / 60)} min (current)
                    </option>
                  )}
                <option value={60}>Every 1 min</option>
                <option value={300}>Every 5 min</option>
                <option value={900}>Every 15 min</option>
                <option value={3600}>Every hour</option>
              </Select>
            )}
          </Field>
          <Field label="Language">
            {(p) => (
              <Select {...p} {...register("language")} inputSize={46}>
                {Object.entries(LANGS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Tier">
            {(p) => (
              <Select {...p} {...register("tier")} inputSize={46}>
                <option value={1}>Tier 1 · official</option>
                <option value={2}>Tier 2 · agency</option>
                <option value={3}>Tier 3 · reference</option>
              </Select>
            )}
          </Field>
        </div>
        <Field label="Reuse rights">
          {(p) => (
            <Select {...p} {...register("rights")} inputSize={46}>
              {Object.entries(RIGHTS_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
          <legend className="mb-2 text-md font-semibold">Allowed fields</legend>
          {FIELD_GROUPS.map((g) => (
            <Checkbox
              key={g.key}
              size={20}
              disabled={readOnly}
              checked={groups.includes(g.key)}
              onCheckedChange={(v) =>
                setValue("groups", v ? [...groups, g.key] : groups.filter((x) => x !== g.key))
              }
              label={g.label}
            />
          ))}
        </fieldset>
        <Field
          label="Credential reference"
          hint="A pointer to the secret store. The secret itself is never shown or stored here."
          error={formState.errors.credentialRef?.message}
        >
          {(p) => (
            <Input
              {...p}
              {...register("credentialRef")}
              inputSize={46}
              placeholder="env:FEED_TOKEN"
              autoComplete="off"
              spellCheck={false}
              className="bg-surface-2 font-mono"
            />
          )}
        </Field>
        <Field label="Rights & retention notes">
          {(p) => <Textarea {...p} {...register("retentionNotes")} rows={3} />}
        </Field>
      </fieldset>
      {opMsg && (
        <Alert tone={opMsg.ok ? "ok" : "danger"} live="status">
          {opMsg.message}
        </Alert>
      )}
      {!!err &&
        (err instanceof ApiError && err.isForbidden ? (
          <ForbiddenInline message={err.message} />
        ) : (
          <Alert tone="danger" live="alert">
            {errorMessage(err)}
          </Alert>
        ))}
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2">
          {source && (
            <>
              <Button
                size={46}
                loading={op.isPending && op.variables === "test"}
                onClick={() => op.mutate("test")}
              >
                Test connection
              </Button>
              <Button
                size={46}
                loading={op.isPending && op.variables === "sync"}
                onClick={() => op.mutate("sync")}
                disabled={!source.enabled}
              >
                Sync now
              </Button>
              <Button
                size={46}
                loading={op.isPending && op.variables === "pause"}
                onClick={() => op.mutate("pause")}
              >
                {source.enabled ? "Pause" : "Resume"}
              </Button>
            </>
          )}
          <Button
            type="submit"
            variant="primary"
            size={46}
            className="ml-auto"
            loading={formState.isSubmitting}
          >
            {source ? "Save" : "Add source"}
          </Button>
        </div>
      )}
    </form>
  );
}
