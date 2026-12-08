import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { RadioCards } from "@/components/ui/Checkbox";
import { ConfirmDialog, Dialog, DialogClose } from "@/components/ui/Dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { channelName, PLATFORM_LABEL, plural } from "@/lib/format";
import type { SocialAccount } from "@/types/domain";
import type { JobView } from "./api";

type CorrectionAction = "delete_repost" | "reply" | "edit";

const errBox = (error?: string) =>
  error ? (
    <p role="alert" className="m-0 rounded-card bg-danger-bg px-3.5 py-2.5 text-md text-danger-ink">
      {error}
    </p>
  ) : null;

/** Flag correction: what's wrong, corrected text, how to correct it. Records the outcome on the job. */
export function CorrectionDialog({
  job,
  onOpenChange,
  pending,
  error,
  onSubmit,
}: {
  job: JobView | null;
  onOpenChange: (o: boolean) => void;
  pending: boolean;
  error?: string;
  onSubmit: (b: { issue: string; text: string; action: CorrectionAction }) => void;
}) {
  const [issue, setIssue] = useState("");
  const [text, setText] = useState("");
  const [action, setAction] = useState<CorrectionAction>("reply");
  const [touched, setTouched] = useState(false);
  const isX = job?.platform === "x";
  const problems = {
    issue: !issue.trim() ? "Describe what’s wrong." : undefined,
    text: action !== "delete_repost" && !text.trim() ? "Write the corrected text." : undefined,
  };
  return (
    <Dialog
      open={!!job}
      onOpenChange={(o) => {
        if (o) return;
        setIssue("");
        setText("");
        setAction("reply");
        setTouched(false);
        onOpenChange(false);
      }}
      width={560}
      title="Flag a correction"
      description={
        job
          ? `${PLATFORM_LABEL[job.platform]} post for “${job.postTitle}”${job.externalPostId ? ` (post ${job.externalPostId})` : ""}. The outcome is recorded on the delivery and in the activity log.`
          : undefined
      }
      footer={
        <>
          <DialogClose asChild>
            <Button size={44}>Cancel</Button>
          </DialogClose>
          <Button
            size={44}
            variant="primary"
            loading={pending}
            onClick={() => {
              setTouched(true);
              if (!problems.issue && !problems.text)
                onSubmit({ issue: issue.trim(), text: text.trim(), action });
            }}
          >
            Record correction
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <Field label="What’s wrong?" required error={touched ? problems.issue : undefined}>
          {(c) => (
            <Textarea
              {...c}
              rows={2}
              value={issue}
              onChange={(e) => setIssue(e.target.value)}
              placeholder="e.g. The score in the caption is wrong"
            />
          )}
        </Field>
        <Field
          label="Corrected text"
          required={action !== "delete_repost"}
          error={touched ? problems.text : undefined}
          hint={
            action === "delete_repost"
              ? "Optional: the repost uses the approved revision unless you add text here."
              : undefined
          }
        >
          {(c) => <Textarea {...c} rows={3} value={text} onChange={(e) => setText(e.target.value)} />}
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-md font-semibold">How to correct it</span>
          <RadioCards<CorrectionAction>
            label="How to correct it"
            value={action}
            onValueChange={setAction}
            className="flex flex-col gap-2"
            options={[
              {
                value: "reply",
                label: "Reply with a correction",
                description: "Keeps the original up with a visible correction underneath.",
              },
              {
                value: "delete_repost",
                label: "Delete & repost",
                description: "Removes the original and queues a corrected post.",
              },
              {
                value: "edit",
                label: isX ? "Edit in place · not available on X" : "Edit in place",
                description: isX ? "X doesn’t allow editing this post." : "Supported on this platform.",
                disabled: isX,
              },
            ]}
          />
        </div>
        {errBox(error)}
      </div>
    </Dialog>
  );
}

/** Reconcile an unknown delivery as posted: needs the post URL or ID. */
export function LinkPostDialog({
  job,
  onOpenChange,
  pending,
  error,
  onSubmit,
}: {
  job: JobView | null;
  onOpenChange: (o: boolean) => void;
  pending: boolean;
  error?: string;
  onSubmit: (url: string) => void;
}) {
  const [url, setUrl] = useState("");
  const [touched, setTouched] = useState(false);
  return (
    <Dialog
      open={!!job}
      onOpenChange={(o) => {
        if (o) return;
        setUrl("");
        setTouched(false);
        onOpenChange(false);
      }}
      width={480}
      title="It was posted — link it"
      description={
        job
          ? `Paste the ${PLATFORM_LABEL[job.platform]} post URL or ID. The delivery is marked published and nothing is sent again.`
          : undefined
      }
      footer={
        <>
          <DialogClose asChild>
            <Button size={44}>Cancel</Button>
          </DialogClose>
          <Button
            size={44}
            variant="dark"
            loading={pending}
            onClick={() => {
              setTouched(true);
              if (url.trim()) onSubmit(url.trim());
            }}
          >
            Link post
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field
          label="Post URL or ID"
          required
          error={touched && !url.trim() ? "Paste the post URL or ID so we can link it." : undefined}
        >
          {(c) => (
            <Input
              {...c}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              inputMode="url"
              autoComplete="off"
            />
          )}
        </Field>
        {errBox(error)}
      </div>
    </Dialog>
  );
}

export function PauseAccountDialog({
  open,
  onOpenChange,
  accounts,
  pending,
  error,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  accounts: SocialAccount[];
  pending: boolean;
  error?: string;
  onConfirm: (id: string) => void;
}) {
  const live = accounts.filter((a) => !a.paused);
  const [id, setId] = useState("");
  const acc = live.find((a) => a.id === id);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(o) => {
        if (o) setId("");
        onOpenChange(o);
      }}
      title="Pause an account"
      description="Stops new deliveries to one account. Other accounts keep publishing."
      consequences={
        acc
          ? [
              `Deliveries to ${channelName(acc)} are held, not cancelled (${plural(acc.scheduledCount, "scheduled post")}).`,
              "Anything already sending finishes.",
              "Resume it from Social Accounts; held deliveries then go out in order.",
            ]
          : ["Choose the account to pause."]
      }
      confirmLabel={acc ? `Pause ${PLATFORM_LABEL[acc.platform]}` : "Pause account"}
      confirmVariant="danger"
      cancelLabel="Cancel"
      confirmDisabled={!acc}
      onConfirm={() => acc && onConfirm(acc.id)}
      pending={pending}
      error={error}
    >
      <Field label="Account">
        {(c) => (
          <Select {...c} value={id} onChange={(e) => setId(e.target.value)}>
            <option value="">Choose an account…</option>
            {live.map((a) => (
              <option key={a.id} value={a.id}>
                {channelName(a)}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </ConfirmDialog>
  );
}

export function CancelUnsentDialog({
  open,
  onOpenChange,
  jobs,
  accounts,
  pending,
  error,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  jobs: JobView[];
  accounts: SocialAccount[];
  pending: boolean;
  error?: string;
  onConfirm: (accountId?: string) => void;
}) {
  const [id, setId] = useState("");
  const unsent = jobs.filter(
    (j) => (j.status === "scheduled" || j.status === "queued") && (!id || j.accountId === id),
  );
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(o) => {
        if (o) setId("");
        onOpenChange(o);
      }}
      title="Cancel unsent jobs"
      consequences={[
        `${plural(unsent.length, "delivery", "deliveries")} that haven’t started are cancelled${id ? "" : " across every account"}.`,
        "Deliveries already sending, published or failed are not touched.",
        "Cancelled posts have to be scheduled again from Approvals.",
      ]}
      confirmLabel={`Cancel ${plural(unsent.length, "job")}`}
      cancelLabel="Keep them"
      confirmDisabled={unsent.length === 0}
      onConfirm={() => onConfirm(id || undefined)}
      pending={pending}
      error={error}
    >
      <Field label="Which account">
        {(c) => (
          <Select {...c} value={id} onChange={(e) => setId(e.target.value)}>
            <option value="">All accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {channelName(a)}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </ConfirmDialog>
  );
}
