import * as RAlert from "@radix-ui/react-alert-dialog";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pause, Play } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { errorMessage, post } from "@/lib/api";
import { PLATFORM_LABEL } from "@/lib/format";
import { usePublishing } from "@/lib/queries";
import { timeWithZone } from "@/lib/time";
import { useTz } from "@/lib/session";
import type { Platform } from "@/types/domain";

export const PAUSE_REASONS = [
  "Incorrect information published",
  "Legal or rights hold",
  "Account security concern",
  "Other",
];

const content =
  "fixed left-1/2 top-[max(16px,min(120px,10vh))] z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-[520px] -translate-x-1/2 flex-col gap-[18px] overflow-y-auto rounded-[18px] bg-surface p-7 shadow-dialog";

function useInvalidatePublishing() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

export function PauseAllDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const pub = usePublishing().data;
  const [reason, setReason] = useState(PAUSE_REASONS[0]!);
  const [typed, setTyped] = useState("");
  const id = useId();
  const toast = useToast();
  const refresh = useInvalidatePublishing();
  const ready = typed.trim().toUpperCase() === "PAUSE";
  const m = useMutation({
    mutationFn: () => post("/publishing/pause", { reason, confirm: typed }),
    onSuccess: async () => {
      await refresh();
      close(false);
      toast({
        title: "All publishing paused",
        body: "Scheduled jobs are held until someone resumes.",
        tone: "info",
      });
    },
  });
  const close = (o: boolean) => {
    if (!o) {
      setTyped("");
      m.reset();
    }
    onOpenChange(o);
  };
  const accounts = [...new Set(pub?.accounts.map((a) => PLATFORM_LABEL[a.platform as Platform]))].join(" · ");
  return (
    <RAlert.Root open={open} onOpenChange={close}>
      <RAlert.Portal>
        <RAlert.Overlay className="fixed inset-0 z-40 bg-scrim" />
        <RAlert.Content className={content}>
          <span
            aria-hidden="true"
            className="flex h-[52px] w-[52px] items-center justify-center rounded-[14px] bg-danger-bg text-danger-fg"
          >
            <Pause size={24} fill="currentColor" />
          </span>
          <div className="flex flex-col gap-2">
            <RAlert.Title className="m-0 font-display text-[24px] font-extrabold">
              Pause all publishing?
            </RAlert.Title>
            <RAlert.Description className="m-0 leading-normal text-ink-2">
              Every account stops posting right away. Use this for errors, legal holds or a compromised
              account.
            </RAlert.Description>
          </div>
          <ul
            aria-label="What happens"
            className="m-0 flex list-none flex-col gap-2 rounded-[12px] bg-surface-2 px-4 py-3.5 text-md"
          >
            <li className="flex justify-between gap-3">
              <span>Scheduled jobs held</span>
              <strong className="tabular">{pub?.heldJobs ?? "…"}</strong>
            </li>
            <li className="flex justify-between gap-3">
              <span>Publishing right now (can’t be recalled)</span>
              <strong className="tabular">{pub?.inFlightJobs ?? "…"}</strong>
            </li>
            <li className="flex justify-between gap-3">
              <span>Accounts affected</span>
              <strong>{accounts || "…"}</strong>
            </li>
          </ul>
          <div className="flex flex-col gap-1.5 text-md font-semibold">
            <label htmlFor={`${id}-r`}>Reason (logged in Activity)</label>
            <select
              id={`${id}-r`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="field-input h-11 font-normal"
            >
              {PAUSE_REASONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5 text-md font-semibold">
            <label htmlFor={`${id}-t`}>Type PAUSE to confirm</label>
            <input
              id={`${id}-t`}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="field-input h-11 text-lg font-semibold tracking-[0.08em]"
            />
          </div>
          {m.isError && (
            <p role="alert" className="m-0 rounded-card bg-danger-bg px-3.5 py-2.5 text-md text-danger-ink">
              {errorMessage(m.error)}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <RAlert.Cancel asChild>
              <Button size={46}>Keep publishing</Button>
            </RAlert.Cancel>
            <Button
              size={46}
              variant="danger"
              className="font-bold"
              disabled={!ready}
              loading={m.isPending}
              onClick={() => m.mutate()}
            >
              Pause everything
            </Button>
          </div>
        </RAlert.Content>
      </RAlert.Portal>
    </RAlert.Root>
  );
}

export function ResumeDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const pub = usePublishing().data;
  const toast = useToast();
  const refresh = useInvalidatePublishing();
  const m = useMutation({
    mutationFn: () => post("/publishing/resume"),
    onSuccess: async () => {
      await refresh();
      onOpenChange(false);
      toast({ title: "Publishing resumed", body: "Held jobs that are past due go out now, in order." });
    },
  });
  return (
    <RAlert.Root open={open} onOpenChange={onOpenChange}>
      <RAlert.Portal>
        <RAlert.Overlay className="fixed inset-0 z-40 bg-scrim" />
        <RAlert.Content className={content}>
          <span
            aria-hidden="true"
            className="flex h-[52px] w-[52px] items-center justify-center rounded-[14px] bg-ok-bg text-ok-fg"
          >
            <Play size={24} fill="currentColor" />
          </span>
          <div className="flex flex-col gap-2">
            <RAlert.Title className="m-0 font-display text-[24px] font-extrabold">
              Resume publishing?
            </RAlert.Title>
            <RAlert.Description className="m-0 leading-normal text-ink-2">
              Accounts start posting again. Check the reason for the pause is resolved first.
            </RAlert.Description>
          </div>
          <ul
            aria-label="What happens"
            className="m-0 flex list-disc flex-col gap-1.5 rounded-[12px] bg-surface-2 py-3.5 pl-8 pr-4 text-md"
          >
            <li>
              <strong className="tabular">{pub?.heldJobs ?? "…"}</strong> held jobs are released. Any that are
              past due post right away, oldest first.
            </li>
            <li>Accounts paused individually stay paused.</li>
            <li>The resume is logged in Activity with your name.</li>
          </ul>
          {m.isError && (
            <p role="alert" className="m-0 rounded-card bg-danger-bg px-3.5 py-2.5 text-md text-danger-ink">
              {errorMessage(m.error)}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <RAlert.Cancel asChild>
              <Button size={46}>Stay paused</Button>
            </RAlert.Cancel>
            <Button size={46} variant="primary" loading={m.isPending} onClick={() => m.mutate()}>
              Resume publishing
            </Button>
          </div>
        </RAlert.Content>
      </RAlert.Portal>
    </RAlert.Root>
  );
}

/** Red banner shown on Overview and Queue while paused. */
export function PausedBanner({ onResume }: { onResume?: () => void }) {
  const pub = usePublishing().data;
  const tz = useTz();
  if (!pub?.globalPaused) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-danger-border bg-danger-bg px-5 py-[18px] text-danger-ink-2"
    >
      <span className="flex flex-col gap-1">
        <strong className="text-h3 text-danger-ink">
          Publishing paused{pub.pausedByName ? ` by ${pub.pausedByName}` : ""}
          {pub.pausedAt ? ` at ${timeWithZone(pub.pausedAt, tz)}` : ""}
        </strong>
        <span>
          {pub.heldJobs} scheduled jobs are held. Nothing will post until someone resumes.
          {pub.reason ? ` Reason: ${pub.reason}.` : ""}
        </span>
      </span>
      {onResume && (
        <Button variant="dark" onClick={onResume}>
          Resume publishing…
        </Button>
      )}
    </div>
  );
}
