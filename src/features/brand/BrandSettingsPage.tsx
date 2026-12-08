import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, ErrorState } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { CardBrandPreview, defaultCardColours, type CardColours } from "@/features/templates/brand";
import { ScaledTemplate, TEMPLATES } from "@/features/templates/templates";
import { ApiError, errorMessage, get, patch } from "@/lib/api";
import type { Brand } from "@/lib/live/handlers/admin";

const KEY = ["brand"] as const;
const HEX = /^#[0-9a-f]{6}$/i;

interface Form {
  name: string;
  handle: string;
  colours: CardColours;
  rumorLabel: string;
  developingLabel: string;
}

const COLOUR_FIELDS: Array<{ key: keyof CardColours; label: string; hint: string }> = [
  { key: "ink", label: "Ink", hint: "Dark backgrounds, headline text and blocks." },
  { key: "accent", label: "Accent", hint: "Highlights: the winning score, labels, the logo mark." },
  { key: "paper", label: "Paper", hint: "Light card backgrounds." },
];

function toForm(b: Brand): Form {
  return {
    name: b.name,
    handle: b.handle,
    colours: b.colours ?? defaultCardColours(),
    rumorLabel: b.rumorLabel,
    developingLabel: b.developingLabel,
  };
}

const same = (a: CardColours, b: CardColours) =>
  a.ink.toLowerCase() === b.ink.toLowerCase() &&
  a.accent.toLowerCase() === b.accent.toLowerCase() &&
  a.paper.toLowerCase() === b.paper.toLowerCase();

function ColourField({
  label,
  hint,
  value,
  onChange,
  disabled,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  disabled: boolean;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const bad = !HEX.test(text);
  return (
    <Field
      label={label}
      hint={hint}
      error={bad ? "Use a hex colour: # and six digits or letters A–F." : undefined}
    >
      {(c) => (
        <div className="flex items-center gap-2">
          <input
            type="color"
            aria-label={`${label} colour picker`}
            value={value.toLowerCase()}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            className="h-11 w-14 shrink-0 cursor-pointer rounded-button border border-line-input bg-surface p-1 disabled:cursor-not-allowed"
          />
          <Input
            {...c}
            value={text}
            disabled={disabled}
            maxLength={7}
            className="font-mono uppercase"
            onChange={(e) => {
              const v = e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`;
              setText(v);
              if (HEX.test(v)) onChange(v);
            }}
          />
        </div>
      )}
    </Field>
  );
}

/** Width of an element, kept current as the layout changes (a callback ref, so it works after loading). */
function useWidth<T extends HTMLElement>() {
  const [w, setW] = useState(0);
  const ro = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: T | null) => {
    ro.current?.disconnect();
    if (!el) return;
    ro.current = new ResizeObserver(([e]) => setW(Math.floor(e!.contentRect.width)));
    ro.current.observe(el);
  }, []);
  return [ref, w] as const;
}

export function Component() {
  const [previewRef, previewW] = useWidth<HTMLDivElement>();
  const q = useQuery({ queryKey: KEY, queryFn: () => get<Brand>("/brand") });
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState<Form | null>(null);

  // Load (and reload after a save or a conflict) from the server's copy.
  useEffect(() => {
    if (q.data) setForm(toForm(q.data));
  }, [q.data]);

  const save = useMutation({
    mutationFn: (f: Form) =>
      patch<Brand>("/brand", {
        expectedVersion: q.data!.version,
        name: f.name,
        handle: f.handle,
        colours: f.colours,
        rumorLabel: f.rumorLabel,
        developingLabel: f.developingLabel,
      }),
    onSuccess: (b) => {
      qc.setQueryData(KEY, b);
      toast({ title: "Brand saved. New cards use it from now on." });
    },
  });

  if (q.isPending || (q.data && !form)) return <SkeletonCard lines={6} />;
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  const brand = q.data!;
  const f = form!;
  const ro = !brand.canEdit;
  const set = (p: Partial<Form>) => setForm({ ...f, ...p });
  const defaults = defaultCardColours();
  const dirty =
    JSON.stringify(toForm(brand)) !== JSON.stringify(f) || (!brand.colours && !same(f.colours, defaults));
  const valid = f.name.trim() !== "" && Object.values(f.colours).every((c) => HEX.test(c));
  const preview = { name: f.name || brand.name, colours: f.colours };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Brand Settings"
        subtitle="The name and colours on every card, and the labels used on unconfirmed stories"
        actions={
          !ro && (
            <div className="flex gap-2">
              <Button
                size={50}
                disabled={!dirty || save.isPending}
                onClick={() => {
                  save.reset();
                  setForm(toForm(brand));
                }}
              >
                Discard changes
              </Button>
              <Button
                variant="primary"
                size={50}
                className="text-base font-semibold"
                disabled={!dirty || !valid}
                loading={save.isPending}
                onClick={() => save.mutate(f)}
              >
                Save brand
              </Button>
            </div>
          )
        }
      />
      {ro && (
        <Alert tone="info" live="none">
          Only Owners can change the brand. You're seeing what's in use.
        </Alert>
      )}
      {save.error && (
        <Alert tone="danger" live="alert">
          {errorMessage(save.error)}
          {save.error instanceof ApiError &&
            save.error.status === 409 &&
            " Someone else saved first: reload to see their changes."}
        </Alert>
      )}
      {!brand.colours && (
        <Alert tone="teal" live="none" title="Cards are using the card design's own colours">
          Pick your colours below and save to put your brand on every new card. Posts that have already been
          rendered keep their image.
        </Alert>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="flex flex-col gap-5">
          <section className="flex flex-col gap-4 rounded-panel border border-line bg-surface p-5">
            <h2 className="text-lg font-bold">Identity</h2>
            <Field label="Brand name" required hint="Shown as the wordmark on every card.">
              {(c) => (
                <Input
                  {...c}
                  value={f.name}
                  maxLength={128}
                  disabled={ro}
                  onChange={(e) => set({ name: e.target.value })}
                />
              )}
            </Field>
            <Field
              label="X handle"
              hint="Without the @. For reference; posts go out from the connected account."
            >
              {(c) => (
                <Input
                  {...c}
                  value={f.handle}
                  maxLength={64}
                  disabled={ro}
                  placeholder="yourbrand"
                  onChange={(e) => set({ handle: e.target.value.replace(/^@/, "") })}
                />
              )}
            </Field>
          </section>

          <section className="flex flex-col gap-4 rounded-panel border border-line bg-surface p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold">Card colours</h2>
              {!ro && (
                <Button
                  size={36}
                  variant="ghost"
                  icon={<RotateCcw size={14} aria-hidden="true" />}
                  disabled={same(f.colours, defaults)}
                  onClick={() => set({ colours: defaults })}
                >
                  Reset to card design
                </Button>
              )}
            </div>
            {COLOUR_FIELDS.map((cf) => (
              <ColourField
                key={cf.key}
                label={cf.label}
                hint={cf.hint}
                value={f.colours[cf.key]}
                disabled={ro}
                onChange={(v) => set({ colours: { ...f.colours, [cf.key]: v } })}
              />
            ))}
          </section>

          <section className="flex flex-col gap-4 rounded-panel border border-line bg-surface p-5">
            <div>
              <h2 className="text-lg font-bold">Story labels</h2>
              <p className="text-md text-muted">
                Added to drafts built on rumours or stories that are still developing.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Rumour label">
                {(c) => (
                  <Input
                    {...c}
                    value={f.rumorLabel}
                    maxLength={32}
                    disabled={ro}
                    onChange={(e) => set({ rumorLabel: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Developing label">
                {(c) => (
                  <Input
                    {...c}
                    value={f.developingLabel}
                    maxLength={32}
                    disabled={ro}
                    onChange={(e) => set({ developingLabel: e.target.value })}
                  />
                )}
              </Field>
            </div>
          </section>
        </div>

        <section
          aria-label="Card preview"
          className="flex flex-col gap-4 self-start rounded-panel border border-line bg-surface p-5 lg:sticky lg:top-4"
        >
          <div>
            <h2 className="text-lg font-bold">Preview</h2>
            <p className="text-md text-muted">Sample cards in your brand, updating as you edit.</p>
          </div>
          <CardBrandPreview brand={preview}>
            <div ref={previewRef} className="flex flex-col gap-3">
              <ScaledTemplate
                width={previewW || 480}
                className="rounded-card"
                templateId="full_time"
                ratio="16:9"
                fields={TEMPLATES.full_time!.sample}
              />
              <div className="grid grid-cols-2 gap-3">
                <ScaledTemplate
                  width={Math.max(120, Math.floor(((previewW || 480) - 12) / 2))}
                  className="rounded-card"
                  templateId="breaking"
                  ratio="4:5"
                  fields={{ ...TEMPLATES.breaking!.sample, label: f.developingLabel || "DEVELOPING" }}
                />
                <ScaledTemplate
                  width={Math.max(120, Math.floor(((previewW || 480) - 12) / 2))}
                  className="rounded-card"
                  templateId="preview"
                  ratio="4:5"
                  fields={TEMPLATES.preview!.sample}
                />
              </div>
            </div>
          </CardBrandPreview>
        </section>
      </div>
    </div>
  );
}
