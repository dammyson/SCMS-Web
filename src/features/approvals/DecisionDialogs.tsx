import { useState } from "react";
import {
  defaultSlot,
  scheduleError,
  scheduleFromIso,
  ScheduleFields,
  scheduleToIso,
  type ScheduleValue,
} from "@/components/domain/ScheduleFields";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog, DialogClose } from "@/components/ui/Dialog";
import { Field, Select, Textarea } from "@/components/ui/Field";
import { PLATFORM_LABEL } from "@/lib/format";
import { timeWithZone } from "@/lib/time";
import type { Platform } from "@/types/domain";
import { REJECT_REASONS, type AccountView, type ApprovalDetail } from "./api";

const joinNames = (ps: Platform[]) => ps.map((p) => PLATFORM_LABEL[p]).join(", ");

function accountNote(accounts: AccountView[] | undefined, p: Platform): string | undefined {
  const a = accounts?.find((x) => x.platform === p);
  if (!a) return "Not connected · this target will be skipped";
  if (a.paused) return "Account paused · deliveries are held until it’s resumed";
  if (a.tokenHealth === "rejected" || a.tokenHealth === "expired")
    return "Token rejected · reconnect before it publishes, or it will fail";
  if (a.tokenHealth === "expiring") return "Token expiring soon";
  return undefined;
}

export function ScheduleDialog({
  open,
  onOpenChange,
  detail,
  accounts,
  tz,
  pending,
  error,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  detail: ApprovalDetail;
  accounts?: AccountView[];
  tz: string;
  pending: boolean;
  error?: string;
  onSubmit: (at: string, targets: Platform[]) => void;
}) {
  const initial = () =>
    scheduleFromIso(
      detail.scheduled?.at && Date.parse(detail.scheduled.at) > defaultSlot(0).getTime()
        ? detail.scheduled.at
        : defaultSlot().toISOString(),
      tz,
      detail.targets,
    );
  const [v, setV] = useState<ScheduleValue>(initial);
  const [touched, setTouched] = useState(false);
  const problem = scheduleError(v, tz);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) {
          setV(initial());
          setTouched(false);
        }
        onOpenChange(o);
      }}
      width={480}
      title="Approve & schedule"
      description={`Approves revision ${detail.revisionNumber ?? ""} and schedules one delivery per platform. Times are in ${tz.replace("_", " ")}.`}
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
              if (!problem) onSubmit(scheduleToIso(v, tz), v.targets);
            }}
          >
            Approve & schedule
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <ScheduleFields
          value={v}
          onChange={setV}
          tz={tz}
          available={detail.targets}
          targetNote={(p) => accountNote(accounts, p)}
          error={touched ? problem : undefined}
        />
        {!problem && (
          <p className="m-0 text-md text-muted">
            Goes out {v.date ? timeWithZone(scheduleToIso(v, tz), tz) : ""} on {v.date} to{" "}
            {joinNames(v.targets)}.
          </p>
        )}
        {error && (
          <p role="alert" className="m-0 rounded-card bg-danger-bg px-3.5 py-2.5 text-md text-danger-ink">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

export function PublishNowDialog({
  open,
  onOpenChange,
  detail,
  accounts,
  paused,
  pending,
  error,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  detail: ApprovalDetail;
  accounts?: AccountView[];
  paused: boolean;
  pending: boolean;
  error?: string;
  onConfirm: () => void;
}) {
  const notes = detail.targets.map((p) => [p, accountNote(accounts, p)] as const).filter(([, n]) => n);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Approve & publish now?"
      description={`“${detail.title}” goes out straight away.`}
      consequences={[
        `Revision ${detail.revisionNumber ?? ""} is approved and locked.`,
        `One delivery per platform: ${joinNames(detail.targets)}. Each is tracked separately in the Publish Queue.`,
        ...(paused ? ["Publishing is paused, so the deliveries wait until it’s resumed."] : []),
        ...notes.map(([p, n]) => `${PLATFORM_LABEL[p]}: ${n}.`),
      ]}
      confirmLabel="Approve & publish now"
      confirmVariant="primary"
      cancelLabel="Not yet"
      onConfirm={onConfirm}
      pending={pending}
      error={error}
    />
  );
}

export function RequestChangesDialog({
  open,
  onOpenChange,
  pending,
  error,
  onSubmit,
  submitter,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  pending: boolean;
  error?: string;
  onSubmit: (note: string) => void;
  submitter: string;
}) {
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);
  const empty = !note.trim();
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) {
          setNote("");
          setTouched(false);
        }
        onOpenChange(o);
      }}
      width={480}
      title="Request changes"
      description={`${submitter} gets your note and can start a new revision. Nothing is published.`}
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
              if (!empty) onSubmit(note.trim());
            }}
          >
            Send to editor
          </Button>
        </>
      }
    >
      <Field
        label="What needs to change?"
        required
        error={touched && empty ? "Tell the editor what to change." : undefined}
        hint={`${note.length} / 500`}
      >
        {(c) => (
          <Textarea {...c} rows={4} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        )}
      </Field>
      {error && (
        <p role="alert" className="m-0 mt-3 rounded-card bg-danger-bg px-3.5 py-2.5 text-md text-danger-ink">
          {error}
        </p>
      )}
    </Dialog>
  );
}

export function RejectDialog({
  open,
  onOpenChange,
  detail,
  pending,
  error,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  detail: ApprovalDetail;
  pending: boolean;
  error?: string;
  onSubmit: (reason: string, note: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(o) => {
        if (o) {
          setReason("");
          setNote("");
        }
        onOpenChange(o);
      }}
      title={`Reject revision ${detail.revisionNumber ?? ""}`}
      consequences={[
        "Nothing is scheduled or published.",
        `${detail.submittedByName} sees the reason and your note.`,
        "The draft stays; they can start a new revision.",
      ]}
      confirmLabel={reason ? "Reject" : "Reject — choose a reason first"}
      cancelLabel="Cancel"
      onConfirm={() => reason && onSubmit(reason, note.trim())}
      pending={pending}
      confirmDisabled={!reason}
      error={error}
    >
      <div className="flex flex-col gap-3">
        <Field label="Reason (required, shared with the editor)">
          {(c) => (
            <Select {...c} value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">Choose a reason…</option>
              {REJECT_REASONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Note" hint={`${note.length} / 500`}>
          {(c) => (
            <Textarea
              {...c}
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          )}
        </Field>
      </div>
    </ConfirmDialog>
  );
}
