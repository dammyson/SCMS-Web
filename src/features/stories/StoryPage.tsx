import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Sparkles } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router-dom";
import { z } from "zod";
import { ClaimCard } from "@/components/domain/ClaimCard";
import { EvidenceItem } from "@/components/domain/EvidenceItem";
import { Alert, ErrorState, ForbiddenInline } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { ConfirmDialog, Dialog, Drawer } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { Breadcrumb } from "@/components/ui/PageHeader";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tag } from "@/components/ui/Tag";
import { useToast } from "@/components/ui/Toast";
import { ApiError, errorMessage, get, patch, post } from "@/lib/api";
import { CATEGORY_LABEL, cx } from "@/lib/format";
import { useCan, useTz } from "@/lib/session";
import { dayKey, fmt, timeWithZone, zonedToUtcIso } from "@/lib/time";
import { now } from "@/lib/clock";
import type { ClaimState, Draft, Story } from "@/types/domain";
import { confidenceLabel, type StoryDetail, type StoryListItem } from "./api";

type Dlg = null | "research" | "merge" | "split" | "rumor" | "reject" | "fact";

export function Component() {
  const { id = "" } = useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const tz = useTz();
  const canEdit = useCan("content.edit");
  const [dlg, setDlg] = useState<Dlg>(null);
  const [err, setErr] = useState<unknown>(null);

  const q = useQuery({ queryKey: ["story", id], queryFn: () => get<StoryDetail>(`/stories/${id}`) });
  const s = q.data;
  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["story", id] }),
      qc.invalidateQueries({ queryKey: ["stories"] }),
      qc.invalidateQueries({ queryKey: ["overview"] }),
    ]);

  const mut = <T,>(fn: (v: T) => Promise<unknown>, done?: (r: unknown, v: T) => void) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useMutation({
      mutationFn: fn,
      onMutate: () => setErr(null),
      onSuccess: async (r, v) => {
        await refresh();
        done?.(r, v);
      },
      onError: (e) => setErr(e),
    });

  const setClaim = mut(
    ({ cid, state }: { cid: string; state: ClaimState }) => patch(`/stories/${id}/claims/${cid}`, { state }),
    (_r, v) => toast({ title: `Fact marked ${v.state.replace("_", " ")}` }),
  );
  const setStatus = mut(
    (b: Partial<Pick<Story, "status" | "isRumor">>) => patch(`/stories/${id}`, b),
    (_r, v) => {
      setDlg(null);
      toast({
        title: v.isRumor
          ? "Marked as rumor — unverified facts stay out of drafts"
          : v.status === "rejected"
            ? "Story rejected"
            : `Story marked ${v.status}`,
      });
    },
  );
  const generate = mut(
    () => post<{ draft: Draft }>(`/stories/${id}/drafts`),
    (r) => navigate(`/studio/${(r as { draft: Draft }).draft.id}`),
  );

  if (q.isPending) return <PageSkeleton label="Loading story" />;
  if (q.isError || !s)
    return q.error instanceof ApiError && q.error.status === 404 ? (
      <EmptyState title="Story not found" action={<Link to="/stories">All stories</Link>}>
        It may have been merged into another story.
      </EmptyState>
    ) : (
      <ErrorState onRetry={() => void q.refetch()} />
    );

  const verifiedCount = s.claims.filter((c) => c.state === "verified").length;
  const conf = Math.round(s.confidence * 100);
  const openDraft = s.drafts.find((d) => d.status !== "superseded");
  const rejected = s.status === "rejected";

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumb>
        <Link to="/news">Live News</Link> <span aria-hidden="true">/</span>{" "}
        <span aria-current="page">Story {s.id}</span>
      </Breadcrumb>

      <section
        aria-labelledby="story-h"
        className="flex flex-col gap-5 rounded-panel border border-line bg-surface p-5 md:p-7"
      >
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {s.isRumor ? (
                <StatusBadge meta={{ label: "Rumor", tone: "warn", dot: "rsquare" }} size="md" />
              ) : (
                <StatusBadge domain="story" status={s.status} size="md" />
              )}
              <Tag className="rounded-full px-2.5 py-[3px]">
                {s.sport[0]!.toUpperCase() + s.sport.slice(1)} · {s.league}
              </Tag>
              <Tag className="rounded-full px-2.5 py-[3px]">{CATEGORY_LABEL[s.category]}</Tag>
            </div>
            <h1
              id="story-h"
              className="m-0 font-display text-[26px] font-extrabold leading-tight md:text-[32px]"
            >
              {s.title}
            </h1>
            <p className="m-0 text-muted">
              {s.eventId && (
                <>
                  Event ID <strong className="font-mono tracking-[0.04em] text-ink">{s.eventId}</strong>{" "}
                  ·{" "}
                </>
              )}
              Created {timeWithZone(s.createdAt, tz)}
              {dayKey(s.createdAt, tz) !== dayKey(now(), tz)
                ? ` ${fmt(s.createdAt, "d MMM", tz)}`
                : ""} from {s.itemCount} {s.itemCount === 1 ? "item" : "items"}
              {s.assigneeName && (
                <>
                  {" "}
                  · Assigned to <strong className="text-ink">{s.assigneeName}</strong>
                </>
              )}
            </p>
          </div>
          <div className="flex min-w-[180px] flex-col items-end gap-1.5 max-sm:items-start">
            <span className="text-md text-muted">Confidence</span>
            <span className="font-display text-[34px] font-extrabold leading-none">
              {confidenceLabel(s.confidence)} · <span className="tabular">{conf}%</span>
            </span>
            <span
              role="img"
              aria-label={`Confidence ${conf} percent, ${confidenceLabel(s.confidence).toLowerCase()}`}
              className="block h-1.5 w-[184px] overflow-hidden rounded-full bg-line"
            >
              <span
                className={cx(
                  "block h-full rounded-full",
                  conf >= 80 ? "bg-ok-fg" : conf >= 50 ? "bg-warn-fg" : "bg-danger-fg",
                )}
                style={{ width: `${conf}%` }}
              />
            </span>
          </div>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line-soft pt-5">
            {openDraft ? (
              <Button
                variant="primary"
                size={50}
                className="text-base font-semibold"
                onClick={() => navigate(`/studio/${openDraft.id}`)}
              >
                Open draft · rev {openDraft.revision}
              </Button>
            ) : (
              <Button
                variant="primary"
                size={50}
                className="text-base font-semibold"
                icon={<Sparkles size={16} aria-hidden="true" />}
                loading={generate.isPending}
                disabled={rejected}
                onClick={() => generate.mutate(undefined)}
              >
                Generate draft
              </Button>
            )}
            {s.status !== "verified" && !rejected && (
              <Button
                size={50}
                className="text-base"
                variant="outline"
                disabled={verifiedCount === 0}
                disabledReason="Verify at least one fact with evidence first"
                loading={setStatus.isPending && setStatus.variables?.status === "verified"}
                onClick={() => setStatus.mutate({ status: "verified" })}
              >
                Mark story verified
              </Button>
            )}
            <Button size={50} className="text-base" onClick={() => setDlg("research")}>
              Request research
            </Button>
            <Button size={50} className="text-base" onClick={() => setDlg("merge")}>
              Merge…
            </Button>
            <Button
              size={50}
              className="text-base"
              disabled={s.claims.length < 2}
              onClick={() => setDlg("split")}
            >
              Split…
            </Button>
            {!s.isRumor && (
              <Button size={50} variant="warn-outline" className="text-base" onClick={() => setDlg("rumor")}>
                Mark as rumor
              </Button>
            )}
            {!rejected && (
              <Button
                size={50}
                variant="ghost-danger"
                className="ml-auto text-base"
                onClick={() => setDlg("reject")}
              >
                Reject story
              </Button>
            )}
          </div>
        )}
        {s.status !== "verified" && canEdit && verifiedCount === 0 && (
          <p className="m-0 text-md text-muted">
            Mark at least one fact verified (⋯ on a claim) before the story can be verified. Unverified facts
            never reach generated copy.
          </p>
        )}
      </section>

      {!!err &&
        (err instanceof ApiError && err.isForbidden ? (
          <ForbiddenInline message={err.message} />
        ) : (
          <Alert tone="danger" live="alert">
            {errorMessage(err)}
          </Alert>
        ))}

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <section
          aria-labelledby="claims-h"
          className="flex flex-col gap-3.5 rounded-panel border border-line bg-surface p-5 md:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="claims-h" className="m-0 font-display text-h2-lg font-extrabold">
              Claims
            </h2>
            {canEdit && (
              <Button size={44} icon={<Plus size={16} aria-hidden="true" />} onClick={() => setDlg("fact")}>
                Add fact with evidence
              </Button>
            )}
          </div>
          {s.claims.length === 0 ? (
            <EmptyState title="No facts yet">
              Add a fact with an evidence link. Facts start as single-source until someone checks them.
            </EmptyState>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
              {s.claims.map((c) => (
                <ClaimCard
                  key={c.id}
                  claim={c}
                  onSetState={canEdit ? (state) => setClaim.mutate({ cid: c.id, state }) : undefined}
                />
              ))}
            </ul>
          )}
          {s.claims.some((c) => c.state !== "verified") && (
            <p className="m-0 rounded-card bg-surface-2 px-4 py-3.5 leading-normal text-ink-2">
              Disputed and single-source claims are excluded from generated drafts until resolved. Choose a
              source to keep, or request verification.
            </p>
          )}
        </section>

        <section
          aria-labelledby="ev-h"
          className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-5 md:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="ev-h" className="m-0 font-display text-h2-lg font-extrabold">
              Evidence
            </h2>
            <span className="text-md text-muted">
              {s.sourceCount} independent · {s.itemCount} items
            </span>
          </div>
          <ul className="m-0 flex list-none flex-col border-t border-line-soft p-0 pt-4">
            {s.evidence.map((e) => (
              <EvidenceItem key={e.id} ev={e} />
            ))}
          </ul>
        </section>
      </div>

      <ResearchDialog
        open={dlg === "research"}
        onClose={() => setDlg(null)}
        storyId={s.id}
        onDone={refresh}
      />
      <MergeDialog open={dlg === "merge"} onClose={() => setDlg(null)} story={s} />
      <SplitDialog open={dlg === "split"} onClose={() => setDlg(null)} story={s} />
      <AddFactDrawer open={dlg === "fact"} onClose={() => setDlg(null)} storyId={s.id} onDone={refresh} />
      <ConfirmDialog
        open={dlg === "rumor"}
        onOpenChange={(o) => !o && setDlg(null)}
        title="Mark this story as a rumor?"
        consequences={[
          `${s.claims.filter((c) => c.state !== "verified").length} unverified facts are excluded from every draft of this story.`,
          "Generated copy must not state them as fact; templates label it UNCONFIRMED.",
          "You can verify individual facts later to bring them back.",
        ]}
        confirmLabel="Mark as rumor"
        confirmVariant="dark"
        cancelLabel="Cancel"
        pending={setStatus.isPending}
        onConfirm={() => setStatus.mutate({ isRumor: true })}
      />
      <ConfirmDialog
        open={dlg === "reject"}
        onOpenChange={(o) => !o && setDlg(null)}
        title="Reject this story?"
        consequences={[
          "It leaves the urgent queue and can't be drafted.",
          openDraft ? "Its open draft stays, but can't be submitted for review." : "No drafts are affected.",
          "The rejection is logged in Activity with your name.",
        ]}
        confirmLabel="Reject story"
        pending={setStatus.isPending}
        onConfirm={() => setStatus.mutate({ status: "rejected" })}
      />
    </div>
  );
}
Component.displayName = "StoryPage";

function ResearchDialog({
  open,
  onClose,
  storyId,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  storyId: string;
  onDone: () => Promise<unknown>;
}) {
  const [note, setNote] = useState("");
  const toast = useToast();
  const m = useMutation({
    mutationFn: () => post(`/stories/${storyId}/research-request`, { note }),
    onSuccess: async () => {
      await onDone();
      onClose();
      setNote("");
      toast({ title: "Research requested", body: "The desk is notified. The story moves to Researching." });
    },
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Request research"
      description="Ask the desk to corroborate this story. Say what's missing."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={m.isPending} onClick={() => m.mutate()}>
            Send request
          </Button>
        </>
      }
    >
      <Field
        label="What needs checking?"
        hint="e.g. a second source for the winning goal minute"
        error={m.isError ? errorMessage(m.error) : undefined}
      >
        {(p) => <Textarea {...p} rows={4} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
    </Dialog>
  );
}

function MergeDialog({ open, onClose, story }: { open: boolean; onClose: () => void; story: StoryDetail }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [other, setOther] = useState("");
  const list = useQuery({
    queryKey: ["stories"],
    enabled: open,
    queryFn: () => get<{ items: StoryListItem[] }>("/stories"),
  });
  const candidates = (list.data?.items ?? []).filter((x) => x.id !== story.id && x.status !== "rejected");
  const m = useMutation({
    mutationFn: () => post("/stories/merge", { storyIds: [story.id, other] }),
    onSuccess: async () => {
      await qc.invalidateQueries();
      onClose();
      toast({ title: `Merged ${other} into ${story.id}` });
    },
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Merge another story into this one"
      description={`Its facts and evidence move into ${story.id}. The other story is closed as merged.`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!other} loading={m.isPending} onClick={() => m.mutate()}>
            Merge into {story.id}
          </Button>
        </>
      }
    >
      <Field label="Story to merge in" error={m.isError ? errorMessage(m.error) : undefined}>
        {(p) => (
          <Select {...p} value={other} onChange={(e) => setOther(e.target.value)} inputSize={44}>
            <option value="">Choose a story…</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id} · {c.title}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </Dialog>
  );
}

function SplitDialog({ open, onClose, story }: { open: boolean; onClose: () => void; story: StoryDetail }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [ids, setIds] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const m = useMutation({
    mutationFn: () => post<Story>(`/stories/${story.id}/split`, { claimIds: ids, title }),
    onSuccess: async (ns) => {
      await qc.invalidateQueries();
      onClose();
      setIds([]);
      navigate(`/stories/${ns.id}`);
    },
  });
  const valid = ids.length > 0 && ids.length < story.claims.length;
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Split into a new story"
      description="Move some facts (and their evidence) into a separate story."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid} loading={m.isPending} onClick={() => m.mutate()}>
            Split {ids.length || ""} {ids.length === 1 ? "fact" : "facts"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
          <legend className="mb-2 text-md font-semibold">Facts to move</legend>
          {story.claims.map((c) => (
            <Checkbox
              key={c.id}
              checked={ids.includes(c.id)}
              onCheckedChange={(v) => setIds(v ? [...ids, c.id] : ids.filter((x) => x !== c.id))}
              label={c.text}
            />
          ))}
        </fieldset>
        <Field label="New story title" hint="Optional — defaults to the first fact">
          {(p) => <Input {...p} value={title} onChange={(e) => setTitle(e.target.value)} inputSize={44} />}
        </Field>
        {m.isError && (
          <Alert tone="danger" live="alert">
            {errorMessage(m.error)}
          </Alert>
        )}
      </div>
    </Dialog>
  );
}

const factSchema = z.object({
  text: z.string().trim().min(3, "Write the fact in one sentence."),
  evidenceUrl: z.string().trim().url("Paste the full evidence link, starting with https://"),
  sourceName: z.string().trim().min(2, "Name the source."),
  date: z.string().min(1, "Pick a date."),
  time: z.string().regex(/^\d\d:\d\d$/, "Use 24-hour time, like 10:24."),
});
type FactForm = z.infer<typeof factSchema>;

function AddFactDrawer({
  open,
  onClose,
  storyId,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  storyId: string;
  onDone: () => Promise<unknown>;
}) {
  const tz = useTz();
  const toast = useToast();
  const [serverErr, setServerErr] = useState<string | null>(null);
  const { register, handleSubmit, formState, reset } = useForm<FactForm>({
    resolver: zodResolver(factSchema),
    defaultValues: {
      text: "",
      evidenceUrl: "",
      sourceName: "",
      date: dayKey(now(), tz),
      time: fmt(now(), "HH:mm", tz),
    },
  });
  const submit = handleSubmit(async (v) => {
    setServerErr(null);
    try {
      await post(`/stories/${storyId}/claims`, {
        text: v.text,
        evidenceUrl: v.evidenceUrl,
        sourceName: v.sourceName,
        publishedAt: zonedToUtcIso(v.date, v.time, tz),
      });
      await onDone();
      reset();
      onClose();
      toast({
        title: "Fact added as single-source",
        body: "It stays out of drafts until someone verifies it.",
      });
    } catch (e) {
      setServerErr(errorMessage(e));
    }
  });
  return (
    <Drawer
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Add fact with evidence"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="add-fact" loading={formState.isSubmitting}>
            Add fact
          </Button>
        </>
      }
    >
      <form id="add-fact" noValidate onSubmit={submit} className="flex flex-col gap-4 p-5">
        <p className="m-0 text-md text-muted">
          New facts start as single-source and are excluded from drafts until verified.
        </p>
        {serverErr && (
          <Alert tone="danger" live="alert">
            {serverErr}
          </Alert>
        )}
        <Field label="Fact" required error={formState.errors.text?.message}>
          {(p) => <Textarea {...p} {...register("text")} rows={3} />}
        </Field>
        <Field label="Evidence URL" required error={formState.errors.evidenceUrl?.message}>
          {(p) => (
            <Input {...p} {...register("evidenceUrl")} type="url" inputSize={44} placeholder="https://" />
          )}
        </Field>
        <Field label="Source" required error={formState.errors.sourceName?.message}>
          {(p) => <Input {...p} {...register("sourceName")} inputSize={44} />}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Published date" error={formState.errors.date?.message}>
            {(p) => <Input {...p} {...register("date")} type="date" inputSize={44} />}
          </Field>
          <Field
            label={`Time (${timeWithZone(now(), tz).split(" ")[1]})`}
            error={formState.errors.time?.message}
          >
            {(p) => <Input {...p} {...register("time")} type="time" inputSize={44} />}
          </Field>
        </div>
      </form>
    </Drawer>
  );
}
