// Many games at once: one roundup post, or a post per game (drafted, carded and sent for approval).
// Nothing here publishes: every post still goes through Approvals, where an approver schedules it.
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Alert } from "@/components/ui/Alert";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { SegmentedControl } from "@/components/ui/Chip";
import { Dialog, DialogClose } from "@/components/ui/Dialog";
import { Field, Input } from "@/components/ui/Field";
import { errorMessage, post } from "@/lib/api";
import { plural } from "@/lib/format";
import { useTz } from "@/lib/session";
import { fmt } from "@/lib/time";
import type { DraftPayload, RenderPayload } from "@/features/studio/api";
import { captureCard, POST_SIZE } from "@/features/templates/capture";
import { missingFields, TEMPLATES, type Fields } from "@/features/templates/templates";
import type { Platform, Ratio, TemplateId } from "@/types/domain";

const PLATFORM_RATIO: Record<Platform, Ratio> = { x: "16:9", instagram: "4:5", facebook: "1:1" };
const SPORTFLUX: Partial<Record<TemplateId, TemplateId>> = {
  full_time: "sf_result",
  breaking: "sf_breaking",
  transfer: "sf_transfer",
  preview: "sf_matchday",
};

export interface Picked {
  id: string;
  title: string;
}

// ─── One roundup post ────────────────────────────────────────────────────
export function RoundupDialog({
  open,
  onOpenChange,
  stories,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  stories: Picked[];
}) {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const run = async () => {
    setError(undefined);
    try {
      setBusy("Collecting the verified scores…");
      const r = await post<{ id: string; games: number }>("/stories/roundup", {
        storyIds: stories.map((s) => s.id),
        title,
      });
      setBusy(`Writing the roundup for ${plural(r.games, "game")}…`);
      const d = await post<DraftPayload>(`/stories/${r.id}/drafts`, {});
      onOpenChange(false);
      navigate(`/studio/${d.draft.id}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (busy) return;
        if (o) setError(undefined);
        onOpenChange(o);
      }}
      width={520}
      title="One roundup post"
      description={`Puts the ${plural(stories.length, "chosen game")} on a single Results roundup card, with one caption covering them all.`}
      footer={
        <>
          <DialogClose asChild>
            <Button size={44} disabled={!!busy}>
              Cancel
            </Button>
          </DialogClose>
          <Button size={44} variant="primary" loading={!!busy} onClick={() => void run()}>
            Make roundup draft
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <ul className="m-0 flex max-h-[180px] list-disc flex-col gap-1 overflow-y-auto pl-5 text-md">
          {stories.map((s) => (
            <li key={s.id}>{s.title}</li>
          ))}
        </ul>
        <Field label="Story title (optional)" hint="Only you see this; the card has its own title.">
          {(c) => (
            <Input
              {...c}
              value={title}
              maxLength={200}
              placeholder="e.g. Saturday 3pm results"
              onChange={(e) => setTitle(e.target.value)}
            />
          )}
        </Field>
        <p className="m-0 text-md text-muted">
          Each game needs a verified score (or fixture). Games without one are left out and named. The
          original stories aren't changed, so you can still post each game on its own. You'll land in Studio
          to check the card and caption, then send it for approval as usual. Up to 8 games fit on the card.
        </p>
        {busy && (
          <p role="status" className="m-0 flex items-center gap-2 text-md font-semibold">
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            {busy}
          </p>
        )}
        {error && (
          <Alert tone="danger" title="Couldn't make the roundup">
            {error}
          </Alert>
        )}
      </div>
    </Dialog>
  );
}

// ─── A post per game ─────────────────────────────────────────────────────
type StepState = "waiting" | "working" | "done" | "attention" | "failed";
interface Step {
  story: Picked;
  state: StepState;
  note?: string;
  draftId?: string;
}

export function BulkPostsDialog({
  open,
  onOpenChange,
  stories,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  stories: Picked[];
}) {
  const tz = useTz();
  const qc = useQueryClient();
  const [style, setStyle] = useState<"sportflux" | "classic">("sportflux");
  const [submit, setSubmit] = useState(true);
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [running, setRunning] = useState(false);
  const stop = useRef(false);

  const update = (i: number, patch: Partial<Step>) =>
    setSteps((xs) => xs && xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const one = async (i: number, story: Picked) => {
    update(i, { state: "working", note: "Writing the draft…" });
    const d = await post<DraftPayload>(`/stories/${story.id}/drafts`, {});
    const draftId = d.draft.id;
    update(i, { draftId });
    const rev = d.revision;
    const base = rev.creative;
    if (!base)
      return update(i, { state: "attention", note: "No card picked. Open it in Studio to choose one." });
    const templateId = (style === "sportflux" ? SPORTFLUX[base.templateId] : undefined) ?? base.templateId;
    const def = TEMPLATES[templateId];
    const fields: Fields = { ...base.fields };
    if (def?.fields.some((f) => f.key === "date") && !fields.date)
      fields.date = fmt(new Date(), "EEE d MMM yyyy", tz).toUpperCase();
    for (const f of def?.fields ?? [])
      if (f.kind === "select" && !fields[f.key]) fields[f.key] = f.options?.[0] ?? "";
    const missing = missingFields(templateId, fields);
    if (missing.length)
      return update(i, {
        state: "attention",
        note: `Card needs ${missing.join(", ")}. Finish it in Studio.`,
      });

    update(i, { note: "Making the card…" });
    const ratios = [...new Set(rev.platforms.map((p) => PLATFORM_RATIO[p.platform]))].filter(
      (r) => POST_SIZE[r],
    );
    const images: Record<string, string> = {};
    for (const r of ratios) images[r] = await captureCard(templateId, r, fields);
    const r = await post<RenderPayload>(`/drafts/${draftId}/revisions/${rev.id}/render`, {
      templateId,
      ratio: ratios[0] ?? "4:5",
      fields,
      imageAssetId: null,
      images,
    });
    if (r.render.status !== "ready")
      return update(i, {
        state: "attention",
        note: r.render.error ?? "The card didn't render. Try it in Studio.",
      });

    if (!submit) return update(i, { state: "done", note: "Draft and card ready (not sent for approval)." });
    update(i, { note: "Sending for approval…" });
    try {
      await post(`/drafts/${draftId}/submit`, {});
    } catch (e) {
      return update(i, { state: "attention", note: `Ready, but not sent: ${errorMessage(e)}` });
    }
    update(i, { state: "done", note: "Sent for approval." });
  };

  const start = async () => {
    stop.current = false;
    setRunning(true);
    setSteps(stories.map((story) => ({ story, state: "waiting" })));
    // One at a time: keeps AI usage steady and each card capture uses the page's fonts in turn.
    for (const [i, story] of stories.entries()) {
      if (stop.current) {
        update(i, { state: "failed", note: "Stopped before starting." });
        continue;
      }
      try {
        await one(i, story);
      } catch (e) {
        update(i, { state: "failed", note: errorMessage(e) });
      }
    }
    setRunning(false);
    void qc.invalidateQueries({ queryKey: ["stories"] });
    void qc.invalidateQueries({ queryKey: ["approvals"] });
  };

  const counts = steps
    ? {
        done: steps.filter((s) => s.state === "done").length,
        attention: steps.filter((s) => s.state === "attention" || s.state === "failed").length,
      }
    : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (running) return;
        if (o) setSteps(null);
        onOpenChange(o);
      }}
      width={620}
      title={`A post for each game (${stories.length})`}
      description="Each game gets its own AI draft and card. Nothing is published here: every post still needs an approver, who can approve them together and pick one time."
      footer={
        steps ? (
          running ? (
            <Button size={44} onClick={() => (stop.current = true)}>
              Stop after this one
            </Button>
          ) : (
            <>
              <DialogClose asChild>
                <Button size={44}>Close</Button>
              </DialogClose>
              {submit && counts && counts.done > 0 && (
                <ButtonLink to="/approvals?f=all" variant="primary" size={44}>
                  Go to Approvals
                </ButtonLink>
              )}
            </>
          )
        ) : (
          <>
            <DialogClose asChild>
              <Button size={44}>Cancel</Button>
            </DialogClose>
            <Button size={44} variant="primary" onClick={() => void start()}>
              Make {plural(stories.length, "post")}
            </Button>
          </>
        )
      }
    >
      {!steps ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <span className="text-md font-semibold">Card style</span>
            <SegmentedControl
              label="Card style"
              value={style}
              onChange={setStyle}
              options={[
                { value: "sportflux", label: "SportFlux" },
                { value: "classic", label: "Classic" },
              ]}
            />
            <span className="text-sm text-muted">
              The card type follows each story: full-time result, match preview, transfer or news.
            </span>
          </div>
          <Checkbox
            checked={submit}
            onCheckedChange={setSubmit}
            label="Send each for approval when it's ready"
            description="Untick to review every draft in Studio first."
          />
          <ul className="m-0 flex max-h-[220px] list-disc flex-col gap-1 overflow-y-auto pl-5 text-md">
            {stories.map((s) => (
              <li key={s.id}>{s.title}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {counts && !running && (
            <Alert tone={counts.attention ? "warn" : "ok"} title="Finished">
              {plural(counts.done, "post")} ready{submit ? " and waiting for approval" : ""}
              {counts.attention ? `; ${counts.attention} need a look in Studio.` : "."}
            </Alert>
          )}
          <ol
            className="m-0 flex max-h-[360px] list-none flex-col gap-2 overflow-y-auto p-0"
            aria-live="polite"
          >
            {steps.map((s) => (
              <li
                key={s.story.id}
                className="flex items-start gap-2.5 rounded-card border border-line-soft px-3 py-2.5"
              >
                <span className="mt-0.5 shrink-0" aria-hidden="true">
                  {s.state === "done" ? (
                    <CheckCircle2 size={18} className="text-ok-fg" />
                  ) : s.state === "working" ? (
                    <Loader2 size={18} className="animate-spin text-teal-ink" />
                  ) : s.state === "waiting" ? (
                    <span className="block size-[18px] rounded-full border-2 border-line-strong" />
                  ) : (
                    <CircleAlert
                      size={18}
                      className={s.state === "failed" ? "text-danger-fg" : "text-warn-fg"}
                    />
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-semibold">{s.story.title}</span>
                  <span className="text-sm text-ink-2">{s.state === "waiting" ? "Waiting" : s.note}</span>
                </span>
                {s.draftId && !running && (
                  <Link to={`/studio/${s.draftId}`} className="shrink-0 text-sm font-semibold">
                    Open<span className="sr-only"> draft for {s.story.title}</span>
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </Dialog>
  );
}
