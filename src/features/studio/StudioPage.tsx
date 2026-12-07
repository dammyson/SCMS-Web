import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Sparkles, Undo2 } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PlatformPreview, ScoreCardPreview } from "@/components/domain/PlatformPreview";
import { ReadinessList } from "@/components/domain/ReadinessList";
import { Alert, ErrorState, ForbiddenInline } from "@/components/ui/Alert";
import { Button, IconButton } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/Chip";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { Breadcrumb, PageHeader } from "@/components/ui/PageHeader";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs, TabsContent, TabsList } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { ApiError, errorMessage, get, post } from "@/lib/api";
import { captionCount, CATEGORY_LABEL, cx, formatBytes, PLATFORM_LABEL } from "@/lib/format";
import { useMedia as useMediaQuery } from "@/lib/useMedia";
import { validatePlatform } from "@/lib/rules";
import { useCan, useTz } from "@/lib/session";
import { fmt, timeWithZone } from "@/lib/time";
import { TEMPLATE_LIST, TEMPLATES, type Fields } from "@/features/templates/templates";
import { STATUS_META, type Category, type Platform, type Ratio, type ReadinessCheck, type Render, type Revision, type TemplateId } from "@/types/domain";
import { draftKey, LANGUAGES, TONES, type BranchPayload, type DraftPayload, type RenderPayload } from "./api";
import { CompareDialog, MediaPicker, SaveStatus, StoryFacts, useMedia } from "./parts";
import { useDraftEditor } from "./useDraftEditor";

const RATIOS: Ratio[] = ["4:5", "1:1", "16:9"];
const sig = (templateId: TemplateId, ratio: Ratio, fields: Fields, image?: string) => JSON.stringify([templateId, ratio, fields, image ?? null]);

export function Component() {
  const { draftId = "" } = useParams();
  const q = useQuery({
    queryKey: draftKey(draftId),
    queryFn: () => get<DraftPayload>(`/drafts/${draftId}`),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  if (q.isPending) return <PageSkeleton />;
  if (q.isError) {
    const e = q.error as ApiError;
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Content Studio" size="studio" />
        {e.status === 403 ? <ForbiddenInline message={e.message} /> : <ErrorState title={e.status === 404 ? "This draft doesn’t exist" : undefined} message={e.message} onRetry={e.status === 404 ? undefined : () => void q.refetch()} />}
        {e.status === 404 && (
          <Link to="/studio" className="text-md font-semibold">
            Open the latest draft
          </Link>
        )}
      </div>
    );
  }
  return <Studio data={q.data} refetch={() => q.refetch()} />;
}
Component.displayName = "StudioPage";

function Studio({ data, refetch }: { data: DraftPayload; refetch: () => Promise<{ data?: DraftPayload }> }) {
  const tz = useTz();
  const toast = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const canEdit = useCan("content.edit");
  const wide = useMediaQuery("(min-width: 1200px)");
  const ed = useDraftEditor(data);
  const [platform, setPlatform] = useState<Platform>(data.revision.platforms[0]?.platform ?? "x");
  const [ratio, setRatio] = useState<Ratio>(data.revision.creative?.render?.ratio ?? "4:5");
  const [renderedSig, setRenderedSig] = useState<string | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [branchOpen, setBranchOpen] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [pane, setPane] = useState("editor");
  const ids = { facts: useId(), draft: useId(), preview: useId(), ready: useId(), submitWhy: useId() };

  const rev = ed.rev ?? data.revision;
  const story = data.story;
  const locked = rev.locked;
  const blockedBySave = ed.save.kind === "conflict" || ed.save.kind === "locked";
  const readOnly = !canEdit || locked || blockedBySave;
  const creative = rev.creative;
  const media = useMedia(!!creative?.imageAssetId);
  const asset = media.data?.items.find((m) => m.id === creative?.imageAssetId);
  const currentSig = creative ? sig(creative.templateId, ratio, creative.fields, creative.imageAssetId) : "";

  // A server render we didn't make in this session counts as matching what's on screen.
  useEffect(() => {
    if (creative?.render?.status === "ready") setRenderedSig((s) => s ?? sig(creative.templateId, creative.render!.ratio, creative.fields, creative.imageAssetId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rev.id]);
  useEffect(() => {
    setRenderedSig(null);
    setRatio(data.revision.creative?.render?.ratio ?? "4:5");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rev.id]);

  const targets = rev.platforms.map((p) => p.platform);
  const localPlatforms = useMemo(() => rev.platforms.map((p) => validatePlatform(p, rev)), [rev]);
  // Readiness comes from the server; the Format line is recomputed locally so typing gives instant feedback.
  const checks: ReadinessCheck[] = useMemo(
    () =>
      ed.readiness.map((c) => {
        if (c.key !== "format") return c;
        const bad = localPlatforms.filter((p) => !p.valid);
        return bad.length ? { ...c, passed: false, detail: bad.map((p) => `${PLATFORM_LABEL[p.platform]}: ${p.problems.join(", ")}`).join(" · ") } : c;
      }),
    [ed.readiness, localPlatforms],
  );
  const blockers = checks.filter((c) => c.blocking && !c.passed);

  const invalidateLists = () => {
    void qc.invalidateQueries({ queryKey: ["nav-counts"] });
    void qc.invalidateQueries({ queryKey: ["approvals"] });
    void qc.invalidateQueries({ queryKey: ["drafts"] });
  };

  // ── Server actions ──
  // Every server action saves pending edits first, so it acts on what's on screen.
  const useAction = <T,>(fn: () => Promise<T>, onOk: (r: T) => void) =>
    useMutation({
      mutationFn: async () => {
        setActionError(null);
        if (!(await ed.flush())) throw new Error("Your latest changes aren’t saved yet. Retry the save first.");
        return fn();
      },
      onSuccess: onOk,
      onError: setActionError,
    });

  const regenHeadline = useAction(
    () => post<DraftPayload & { branched: boolean }>(`/drafts/${data.draft.id}/revisions/${rev.id}/regenerate`, { field: "headline" }),
    (r) => {
      const before = rev.headline;
      ed.adopt(r);
      toast({
        title: "New headline generated",
        body: r.revision.headline === before ? "No better option was found." : `Was: “${before}”`,
        action: r.revision.headline !== before ? { label: "Undo", onClick: () => ed.edit((x) => ({ ...x, headline: before }), "headline") } : undefined,
      });
    },
  );
  const regenCaptions = useAction(
    () => post<DraftPayload & { branched: boolean }>(`/drafts/${data.draft.id}/revisions/${rev.id}/regenerate`, { field: `caption:${platform}` }),
    (r) => {
      ed.adopt(r);
      toast({ title: `New ${PLATFORM_LABEL[platform]} captions generated`, body: "From verified facts only. The first option is selected." });
    },
  );
  const render = useAction(
    () =>
      post<RenderPayload>(`/drafts/${data.draft.id}/revisions/${rev.id}/render`, {
        templateId: creative?.templateId,
        ratio,
        fields: creative?.fields,
        imageAssetId: creative?.imageAssetId ?? null,
      }),
    (r) => {
      ed.acceptServer({ creative: { ...creative!, render: r.render } }, r.version, r.readiness);
      if (r.render.status === "ready") setRenderedSig(currentSig);
    },
  );
  const branch = useAction(
    () => post<BranchPayload>(`/drafts/${data.draft.id}/revisions`, { from: rev.id }),
    (r) => {
      setBranchOpen(false);
      ed.adopt(r);
      invalidateLists();
      toast({
        title: `Revision ${r.revision.number} started`,
        body: r.invalidatedApproval
          ? `Revision ${r.revision.number - 1}’s approval was withdrawn${r.cancelledJobs ? ` and ${r.cancelledJobs} scheduled ${r.cancelledJobs === 1 ? "delivery was" : "deliveries were"} cancelled` : ""}.`
          : "Edit away. It needs approval before it can be scheduled.",
      });
    },
  );
  const submit = useAction(
    () => post<DraftPayload>(`/drafts/${data.draft.id}/submit`, {}),
    (r) => {
      ed.adopt(r);
      invalidateLists();
      toast({ title: "Sent for review", body: `${r.approver?.name ?? "An approver"} will review revision ${r.revision.number}.`, action: { label: "Open approvals", onClick: () => navigate("/approvals") } });
    },
  );

  const reload = async () => {
    const r = await refetch();
    if (r.data) ed.adopt(r.data);
  };
  const copyMine = async () => {
    const text = [rev.headline, "", ...rev.platforms.map((p) => `${PLATFORM_LABEL[p.platform]}:\n${p.caption}`), "", rev.hashtags.join(" "), rev.attribution].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: "Your changes are on the clipboard", body: "Reload, then paste back what you need." });
    } catch {
      toast({ title: "Couldn’t copy", body: "Select the text in the editor and copy it manually.", tone: "error" });
    }
  };

  // ── Edit helpers ──
  const setField = <K extends keyof Revision>(k: K, v: Revision[K]) => ed.edit((r) => ({ ...r, [k]: v }), String(k));
  const setPlatformField = (p: Platform, patch: Partial<Revision["platforms"][number]>, key: string) =>
    ed.edit((r) => ({ ...r, platforms: r.platforms.map((x) => (x.platform === p ? { ...x, ...patch } : x)) }), `${p}:${key}`);
  const setCreative = (patch: Partial<NonNullable<Revision["creative"]>>, key: string) =>
    ed.edit((r) => ({ ...r, creative: { templateId: "breaking", fields: {}, ...r.creative, ...patch } }), `creative:${key}`);

  const statusMeta = STATUS_META.draft[rev.status];
  const otherRevisions = data.draft.revisions.length > 1;
  const pv = localPlatforms.find((p) => p.platform === platform) ?? localPlatforms[0];
  const account = data.accounts.find((a) => a.platform === pv?.platform);
  const nextNumber = Math.max(...data.draft.revisions.map((r) => r.number)) + 1;

  const header = (
    <PageHeader
      size="studio"
      align="center"
      breadcrumb={
        <Breadcrumb>
          {story ? <Link to={`/stories/${story.id}`}>Story {story.id}</Link> : "Story"} / Draft
        </Breadcrumb>
      }
      title="Content Studio"
      actions={
        <>
          <SaveStatus state={ed.save} savedAt={rev.updatedAt ?? data.draft.serverSavedAt} tz={tz} onRetry={ed.retrySave} />
          <StatusBadge meta={{ ...statusMeta, label: `${statusMeta.label} · Revision ${rev.number}` }} size="md" />
          <Button size={40} onClick={() => setCompareOpen(true)} disabled={!otherRevisions} disabledReason="Only one revision so far">
            Compare versions
          </Button>
          <IconButton label="Undo" size={40} variant="secondary" onClick={ed.undo} disabled={!ed.canUndo || readOnly}>
            <Undo2 size={16} aria-hidden="true" />
          </IconButton>
        </>
      }
    />
  );

  const banners = (
    <>
      {ed.save.kind === "conflict" && (
        <Alert
          tone="danger"
          live="alert"
          title={`${ed.save.by} saved a newer version`}
          action={
            <div className="flex flex-wrap gap-2">
              <Button size={40} variant="primary" onClick={() => void reload()}>
                Reload
              </Button>
              <Button size={40} onClick={() => void copyMine()}>
                Copy my changes
              </Button>
            </div>
          }
        >
          {ed.save.at ? `They saved at ${timeWithZone(ed.save.at, tz)}. ` : ""}Your latest changes weren’t saved, and editing is paused so nothing is overwritten. Copy your changes, then reload to continue from their version.
        </Alert>
      )}
      {ed.save.kind === "locked" && (
        <Alert tone="warn" title="This revision can’t be edited any more" action={<Button size={40} onClick={() => void reload()}>Reload</Button>}>
          {ed.save.message}
        </Alert>
      )}
      {!canEdit && <Alert tone="info">View only. Analysts can read drafts but can’t edit or submit them.</Alert>}
      {canEdit && locked && <LockBanner rev={rev} data={data} onStart={() => (rev.status === "approved" ? setBranchOpen(true) : branch.mutate())} starting={branch.isPending} nextNumber={nextNumber} />}
      {actionError != null && (
        <Alert tone="danger" live="alert">
          {errorMessage(actionError)}
        </Alert>
      )}
    </>
  );

  // ── Columns ──
  const factsPane = (
    <section aria-labelledby={ids.facts} className="flex flex-col gap-2.5 rounded-panel border border-line bg-surface p-4">
      <h2 id={ids.facts} className="m-0 font-display text-h3 font-extrabold">
        Story facts
      </h2>
      {story ? <StoryFacts story={story} headingId={ids.facts} /> : <p className="m-0 text-muted">This draft isn’t linked to a story.</p>}
    </section>
  );

  const editorPane = (
    <section aria-labelledby={ids.draft} className="flex min-w-0 flex-col gap-3.5 rounded-panel border border-line bg-surface p-[18px]">
      <h2 id={ids.draft} className="m-0 font-display text-h3 font-extrabold">
        Draft
      </h2>
      <fieldset disabled={readOnly} className="m-0 flex min-w-0 flex-col gap-3.5 border-0 p-0">
        <legend className="sr-only">Draft fields{readOnly ? " (read-only)" : ""}</legend>
        <Field label="Headline">
          {(c) => (
            <span className="flex gap-2">
              <Input {...c} inputSize={42} value={rev.headline} onChange={(e) => setField("headline", e.target.value)} className="min-w-0 flex-1 text-lg font-semibold" />
              <IconButton label="Regenerate headline" size={44} variant="secondary" className="h-[42px] w-[42px] text-teal-action" onClick={() => regenHeadline.mutate()} disabled={regenHeadline.isPending}>
                <Sparkles size={16} aria-hidden="true" />
              </IconButton>
            </span>
          )}
        </Field>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2.5">
          <Field label="Category">
            {(c) => (
              <Select {...c} value={rev.category} onChange={(e) => setField("category", e.target.value as Category)}>
                {(Object.keys(CATEGORY_LABEL) as Category[]).map((k) => (
                  <option key={k} value={k}>
                    {CATEGORY_LABEL[k]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Language">
            {(c) => (
              <Select {...c} value={rev.language} onChange={(e) => setField("language", e.target.value)}>
                {LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Tone">
            {(c) => (
              <Select {...c} value={rev.tone} onChange={(e) => setField("tone", e.target.value as Revision["tone"])}>
                {TONES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>

        {data.excluded.length > 0 && (
          <p className="m-0 rounded-[10px] border border-danger-border bg-danger-tint px-3 py-2 text-md text-danger-ink">
            <strong>Kept out of the copy:</strong> {data.excluded.map((c) => `“${c.text}” (${c.state.replace("_", " ")})`).join("; ")}. Generated captions use verified facts only.
          </p>
        )}

        <Tabs value={platform} onValueChange={(v) => setPlatform(v as Platform)}>
          <TabsList label="Platform version" items={rev.platforms.map((p) => ({ value: p.platform, label: PLATFORM_LABEL[p.platform] }))} />
          {localPlatforms.map((p) => (
            <TabsContent key={p.platform} value={p.platform} className="flex flex-col gap-3 pt-3.5">
              <CaptionEditor p={p} onPick={(text) => setPlatformField(p.platform, { caption: text }, "pick")} onEdit={(text) => setPlatformField(p.platform, { caption: text }, "caption")} onAlt={(text) => setPlatformField(p.platform, { altText: text }, "alt")} onRegenerate={() => regenCaptions.mutate()} regenerating={regenCaptions.isPending} />
            </TabsContent>
          ))}
        </Tabs>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2.5">
          <HashtagsField key={rev.id} value={rev.hashtags} onChange={(v) => setField("hashtags", v)} />
          <Field label="Source attribution">{(c) => <Input {...c} value={rev.attribution} onChange={(e) => setField("attribution", e.target.value)} />}</Field>
        </div>

        <div className="flex flex-col gap-2.5 border-t border-line-soft pt-3.5">
          <h3 className="m-0 text-base font-bold">Creative</h3>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
            <Field label="Template">
              {(c) => (
                <Select
                  {...c}
                  value={creative?.templateId ?? ""}
                  onChange={(e) => {
                    const id = e.target.value as TemplateId;
                    const def = TEMPLATES[id]!;
                    // Carry over matching fields; seed headline-like fields from the draft, never sample data.
                    const seed: Record<string, string | undefined> = { headline: rev.headline, detail: rev.headline, date: creative?.fields.date ?? fmt(rev.createdAt, "EEE d MMM yyyy", tz).toUpperCase() };
                    const fields = Object.fromEntries(def.fields.map((f) => [f.key, creative?.fields[f.key] ?? seed[f.key] ?? (f.kind === "select" ? f.options![0]! : "")]));
                    setCreative({ templateId: id, fields, imageAssetId: def.supportsImage ? creative?.imageAssetId : undefined }, "template");
                  }}
                >
                  {!creative && <option value="">Choose a template</option>}
                  {TEMPLATE_LIST.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} · {t.version}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Image" hint={creative && !TEMPLATES[creative.templateId]?.supportsImage ? "This template has no photo slot" : undefined}>
              {(c) => (
                <Select
                  {...c}
                  value={creative?.imageAssetId ?? ""}
                  disabled={!creative || !TEMPLATES[creative.templateId]?.supportsImage}
                  onChange={(e) => {
                    if (e.target.value === "__pick") setPickerOpen(true);
                    else setCreative({ imageAssetId: e.target.value || undefined }, "image");
                  }}
                >
                  <option value="">Text-only (no photo)</option>
                  {asset && <option value={asset.id}>{asset.title}</option>}
                  <option value="__pick">Choose rights-cleared image…</option>
                </Select>
              )}
            </Field>
            <div className="flex flex-col gap-1.5">
              <span id={`${ids.draft}-ratio`} className="text-md font-semibold">
                Ratio
              </span>
              <div role="group" aria-labelledby={`${ids.draft}-ratio`} className="flex gap-1">
                {RATIOS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={ratio === r}
                    onClick={() => setRatio(r)}
                    className={cx(
                      "relative h-10 flex-1 rounded-input text-md font-semibold after:absolute after:-inset-y-[2px] after:inset-x-0 after:content-['']",
                      ratio === r ? "bg-graphite-900 text-white" : "border border-line-input bg-surface text-ink hover:bg-surface-2",
                    )}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {creative && <GraphicText templateId={creative.templateId} fields={creative.fields} onChange={(k, v) => setCreative({ fields: { ...creative.fields, [k]: v } }, `field:${k}`)} />}
          <RenderRow
            render={creative?.render}
            stale={!!creative?.render && creative.render.status === "ready" && renderedSig !== null && renderedSig !== currentSig}
            pending={render.isPending}
            onRender={() => render.mutate()}
            disabled={!creative}
            tz={tz}
            downloadHref={creative ? `/render/${creative.templateId}?ratio=${encodeURIComponent(ratio)}&data=${encodeURIComponent(JSON.stringify(creative.fields))}` : undefined}
          />
        </div>
      </fieldset>
    </section>
  );

  const previewCard = pv && (
    <section aria-labelledby={ids.preview} className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={ids.preview} className="m-0 font-display text-h3 font-extrabold">
          Preview · {PLATFORM_LABEL[pv.platform]}
        </h2>
        {!wide && <SegmentedControl label="Preview platform" value={platform} onChange={setPlatform} options={targets.map((t) => ({ value: t, label: PLATFORM_LABEL[t] }))} size={34} />}
      </div>
      <PlatformPreview
        name="Sports Media"
        handle={account?.handle.split(" · ")[0] ?? "Account not connected"}
        caption={pv.caption}
        media={
          creative && (
            <ScoreCardPreview
              templateId={creative.templateId}
              ratio={ratio}
              fields={creative.fields}
              imageUrl={asset?.thumbnailUrl}
              label={`${TEMPLATES[creative.templateId]?.name ?? "Graphic"}: ${Object.values(creative.fields).filter(Boolean).join(", ")}`}
            />
          )
        }
        meta={pv.problems.length ? pv.problems.join(" · ") : previewMeta(pv.platform, creative, ratio, pv.altText)}
        metaTone={pv.problems.length ? "danger" : "muted"}
      />
      {!account && <p className="m-0 text-md font-semibold text-danger-fg">No connected {PLATFORM_LABEL[pv.platform]} account. Reconnect it in Social Accounts before publishing.</p>}
    </section>
  );

  const submitWhy = locked
    ? rev.status === "in_review"
      ? `Revision ${rev.number} is already in review.`
      : `Revision ${rev.number} is locked. Start revision ${nextNumber} to make changes.`
    : blockedBySave
      ? "Resolve the editing problem above first."
      : blockers.length
        ? `Fix ${blockers.length === 1 ? "the item" : `the ${blockers.length} items`} marked ! above to submit.`
        : undefined;

  const readinessCard = (
    <section aria-labelledby={ids.ready} className="flex flex-col gap-2 rounded-panel border border-line bg-surface p-4">
      <h2 id={ids.ready} className="m-0 mb-1 font-display text-h3 font-extrabold">
        Readiness
      </h2>
      <ReadinessList checks={checks} />
      {canEdit && (
        <>
          <Button
            variant="primary"
            size={46}
            className="mt-2 w-full rounded-[10px]"
            disabled={!!submitWhy}
            aria-describedby={submitWhy ? ids.submitWhy : undefined}
            loading={submit.isPending}
            onClick={() => submit.mutate()}
          >
            Submit for review
          </Button>
          {submitWhy && (
            <span id={ids.submitWhy} className={cx("text-center text-sm font-semibold", blockers.length && !locked ? "text-danger-fg" : "text-muted")}>
              {submitWhy}
            </span>
          )}
        </>
      )}
      <span className="text-center text-sm text-muted">You can’t approve your own draft.{data.approver ? ` Approver: ${data.approver.name.replace(/\.$/, "")}.` : ""}</span>
    </section>
  );

  const dialogs = (
    <>
      {compareOpen && <CompareDialog open onOpenChange={setCompareOpen} revisions={data.draft.revisions} current={rev} />}
      <MediaPicker open={pickerOpen} onOpenChange={setPickerOpen} targets={targets} tz={tz} onPick={(a) => setCreative({ imageAssetId: a.id }, "image")} />
      <ConfirmDialog
        open={branchOpen}
        onOpenChange={setBranchOpen}
        title={`Start revision ${nextNumber}?`}
        description={`Revision ${rev.number} is approved. Editing it makes a new revision instead.`}
        consequences={[
          `Revision ${rev.number}’s approval is withdrawn and it’s marked superseded.`,
          `Scheduled deliveries for revision ${rev.number} that haven’t gone out are cancelled.`,
          `Revision ${nextNumber} has to be submitted and approved before it can be scheduled.`,
          "Posts that already went out stay up. Flag a correction from the Publish Queue if they need one.",
        ]}
        confirmLabel={`Start revision ${nextNumber}`}
        confirmVariant="primary"
        onConfirm={() => branch.mutate()}
        pending={branch.isPending}
        error={branch.error ? errorMessage(branch.error) : undefined}
      />
    </>
  );

  return (
    <div className="flex flex-col gap-4">
      {header}
      {banners}
      {wide ? (
        <div className="flex items-start gap-4">
          <div className="w-[clamp(240px,22%,300px)] flex-none">{factsPane}</div>
          <div className="min-w-0 flex-1">{editorPane}</div>
          <div className="flex w-[clamp(300px,28%,380px)] flex-none flex-col gap-3.5">
            {previewCard}
            {readinessCard}
          </div>
        </div>
      ) : (
        <Tabs value={pane} onValueChange={setPane}>
          <TabsList label="Studio panels" grid items={[{ value: "evidence", label: "Evidence" }, { value: "editor", label: "Editor" }, { value: "preview", label: "Preview" }]} />
          <TabsContent value="evidence" className="pt-4">
            {factsPane}
          </TabsContent>
          <TabsContent value="editor" className="flex flex-col gap-4 pt-4">
            {editorPane}
            {readinessCard}
          </TabsContent>
          <TabsContent value="preview" className="pt-4">
            {previewCard}
          </TabsContent>
        </Tabs>
      )}
      {dialogs}
    </div>
  );
}

function previewMeta(p: Platform, creative: Revision["creative"], ratio: Ratio, alt?: string) {
  if (!creative) return `${PLATFORM_LABEL[p]} · text only · no graphic`;
  const render = creative.render;
  const img = render?.status === "ready" ? `image ${render.ratio} attached` : `not rendered yet · preview at ${ratio}`;
  return `${PLATFORM_LABEL[p]} · ${img} · ${alt?.trim() ? "alt text set" : "no alt text"}`;
}

// ─── Locked revision banner ──────────────────────────────────────────────
function LockBanner({ rev, data, onStart, starting, nextNumber }: { rev: Revision; data: DraftPayload; onStart: () => void; starting: boolean; nextNumber: number }) {
  const a = data.approval?.revisionId === rev.id ? data.approval : undefined;
  if (rev.status === "in_review")
    return (
      <Alert tone="info" title={`Revision ${rev.number} is in review${a?.assigneeName ? ` with ${a.assigneeName}` : ""}`} action={a ? <Link to={`/approvals/${a.id}`} className="text-md font-semibold">Open review</Link> : undefined}>
        It’s locked so the approver sees exactly what will be published. If something needs to change, ask them to request changes.
      </Alert>
    );
  const start = (
    <Button size={40} variant={rev.status === "approved" ? "secondary" : "primary"} onClick={onStart} loading={starting}>
      Start revision {nextNumber}
    </Button>
  );
  if (rev.status === "approved")
    return (
      <Alert tone="warn" title={`Revision ${rev.number} is approved`} action={start}>
        Approved revisions can’t be changed. Editing starts revision {nextNumber}, which withdraws this approval and cancels its unsent deliveries.
      </Alert>
    );
  if (rev.status === "changes_requested")
    return (
      <Alert tone="warn" title={`${a?.decidedByName ?? "The approver"} ${a?.status === "rejected" ? "rejected" : "requested changes on"} revision ${rev.number}`} action={start}>
        {a?.decision?.reason ? `${a.decision.reason}. ` : ""}
        {a?.decision?.note ? `“${a.decision.note}”` : "Start a new revision to make the changes."}
      </Alert>
    );
  return (
    <Alert tone="info" title={`Revision ${rev.number} is ${rev.status}`}>
      This revision is read-only.
    </Alert>
  );
}

// ─── Caption options + editor for one platform ───────────────────────────
function CaptionEditor({
  p,
  onPick,
  onEdit,
  onAlt,
  onRegenerate,
  regenerating,
}: {
  p: Revision["platforms"][number];
  onPick: (t: string) => void;
  onEdit: (t: string) => void;
  onAlt: (t: string) => void;
  onRegenerate: () => void;
  regenerating: boolean;
}) {
  const name = PLATFORM_LABEL[p.platform];
  const count = captionCount(p.platform, p.caption);
  const over = count.count > count.limit;
  const counterId = useId();
  return (
    <>
      {p.captionOptions.length > 0 && (
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="pb-2 text-md font-semibold">Generated captions · pick one to edit</legend>
          {p.captionOptions.map((opt, i) => {
            const sel = opt === p.caption;
            return (
              <label key={i} className={cx("flex cursor-pointer gap-2.5 rounded-[10px] border p-3", sel ? "border-teal-action bg-teal-tint" : "border-line hover:bg-surface-2")}>
                <input type="radio" name={`cap-${p.platform}`} checked={sel} onChange={() => onPick(opt)} className="mt-[3px] h-4 w-4 accent-teal-action" />
                <span className="flex flex-1 flex-col gap-1.5">
                  <span className="whitespace-pre-line leading-[1.5]">{opt}</span>
                  <span className="text-sm tabular-nums text-muted">{captionCount(p.platform, opt).label}</span>
                </span>
              </label>
            );
          })}
        </fieldset>
      )}
      <Field
        label={`${name} caption`}
        labelAside={
          <Button size={32} variant="ghost" icon={<RefreshCw size={14} aria-hidden="true" />} onClick={onRegenerate} loading={regenerating} className="text-teal-ink">
            {p.captionOptions.length ? "New options" : "Generate options"}
          </Button>
        }
      >
        {(c) => (
          <>
            <Textarea {...c} aria-describedby={cx(c["aria-describedby"], counterId)} aria-invalid={over || undefined} rows={p.platform === "x" ? 3 : 5} value={p.caption} onChange={(e) => onEdit(e.target.value)} />
            <span id={counterId} className={cx("text-sm tabular-nums", over ? "font-semibold text-danger-fg" : "text-muted")}>
              {count.label}
              {over && " · over the limit"}
            </span>
          </>
        )}
      </Field>
      <Field label={`Alt text${p.platform === "instagram" ? " (required)" : ""}`} hint="Describe the graphic for people using screen readers.">
        {(c) => <Input {...c} value={p.altText ?? ""} onChange={(e) => onAlt(e.target.value)} aria-invalid={p.platform === "instagram" && !p.altText?.trim() ? true : undefined} />}
      </Field>
    </>
  );
}

function HashtagsField({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join(" "));
  const parse = (t: string) => t.split(/[\s,]+/).filter(Boolean).map((h) => (h.startsWith("#") ? h : `#${h}`));
  // Follow external changes (undo, regenerate) without fighting the user's spacing while typing.
  useEffect(() => {
    if (parse(text).join(" ") !== value.join(" ")) setText(value.join(" "));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <Field label="Hashtags">
      {(c) => (
        <Input
          {...c}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            onChange(parse(e.target.value));
          }}
        />
      )}
    </Field>
  );
}

function GraphicText({ templateId, fields, onChange }: { templateId: TemplateId; fields: Fields; onChange: (k: string, v: string) => void }) {
  const def = TEMPLATES[templateId];
  if (!def) return null;
  return (
    <details className="rounded-[10px] border border-line-soft px-3 py-2">
      <summary className="flex min-h-[40px] cursor-pointer items-center text-md font-semibold">Graphic text</summary>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-2.5 pb-2 pt-1">
        {def.fields.map((f) => {
          const v = fields[f.key] ?? "";
          const over = v.length > f.max;
          return (
            <Field key={f.key} label={f.label} error={over ? `${v.length} / ${f.max} · too long for the template` : undefined} hint={over ? undefined : `${v.length} / ${f.max}`}>
              {(c) =>
                f.kind === "select" ? (
                  <Select {...c} value={v} onChange={(e) => onChange(f.key, e.target.value)}>
                    {f.options!.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <Input {...c} value={v} onChange={(e) => onChange(f.key, e.target.value)} />
                )
              }
            </Field>
          );
        })}
      </div>
    </details>
  );
}

function RenderRow({ render, stale, pending, onRender, disabled, tz, downloadHref }: { render?: Render; stale: boolean; pending: boolean; onRender: () => void; disabled: boolean; tz: string; downloadHref?: string }) {
  const failed = render?.status === "failed";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button size={40} variant="outline" onClick={onRender} loading={pending} disabled={disabled}>
          {failed ? "Retry render" : "Render"}
        </Button>
        <span role="status" aria-live="polite" className="text-md font-semibold">
          {pending ? (
            <span className="text-muted">Rendering…</span>
          ) : render?.status === "ready" ? (
            stale ? (
              <span className="text-warn-fg">Out of date · render again to match your changes</span>
            ) : (
              <span className="text-ok-fg">
                Rendered {render.renderedAt ? timeWithZone(render.renderedAt, tz) : ""} · {render.width}×{render.height} · PNG {formatBytes(render.sizeBytes ?? 0)}
              </span>
            )
          ) : failed ? (
            <span className="text-danger-fg">Render failed</span>
          ) : (
            <span className="text-muted">Not rendered yet</span>
          )}
        </span>
        {render?.status === "ready" && !stale && downloadHref && (
          <a href={render.url ?? downloadHref} target="_blank" rel="noreferrer" className="ml-auto text-md font-semibold">
            Download<span className="sr-only"> graphic (opens in a new tab)</span>
          </a>
        )}
      </div>
      {failed && (
        <Alert tone="danger" live="none">
          {render?.error ?? "The renderer didn’t return an image."} Fix it and choose Retry render.
        </Alert>
      )}
    </div>
  );
}
