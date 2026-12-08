// Approve several posts together and send them at one time (e.g. every full-time result at once).
// Uses the same approve-and-schedule action as a single review, one post after another; your own
// submissions and posts with blocking problems are left out, exactly as in the single review.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, Loader2 } from "lucide-react";
import { useMemo, useState } from "react";
import {
  defaultSlot,
  scheduleError,
  scheduleFromIso,
  ScheduleFields,
  scheduleToIso,
  type ScheduleValue,
} from "@/components/domain/ScheduleFields";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { SegmentedControl } from "@/components/ui/Chip";
import { Dialog, DialogClose } from "@/components/ui/Dialog";
import { errorMessage, get, post } from "@/lib/api";
import { PLATFORM_LABEL, PLATFORMS, plural } from "@/lib/format";
import { useMe, useTz } from "@/lib/session";
import { timeWithZone } from "@/lib/time";
import type { Platform } from "@/types/domain";
import type { InboxResponse, InboxRow } from "./api";

type Result = { state: "working" | "done" | "failed"; note?: string };

function why(row: InboxRow, me?: string): string | undefined {
  if (row.status !== "pending") return "Changes were requested";
  if (row.submittedBy === me) return "Your own post: another approver has to review it";
  if (row.storyHasDispute) return row.dispute ?? "Its story has a disputed fact";
  if (row.checks.some((c) => c.blocking && !c.passed)) return "Has a blocking problem: open it to review";
  return undefined;
}

export function BulkApproveButton({ disabled }: { disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size={40}
        variant="primary"
        onClick={() => setOpen(true)}
        disabled={disabled && !open}
        title={disabled ? "Needs at least two posts waiting" : undefined}
      >
        Approve several
      </Button>
      {open && <BulkApproveDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function BulkApproveDialog({ onClose }: { onClose: () => void }) {
  const tz = useTz();
  const me = useMe().data?.id;
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["approvals", "all"],
    queryFn: () => get<InboxResponse>("/approvals?filter=all"),
  });
  const rows = useMemo(() => q.data?.items ?? [], [q.data]);
  const eligible = rows.filter((r) => !why(r, me));
  const [chosen, setChosen] = useState<string[] | null>(null);
  const picked = chosen ?? eligible.map((r) => r.id);
  const platforms = PLATFORMS.filter((p) => rows.some((r) => picked.includes(r.id) && r.targets.includes(p)));
  const [mode, setMode] = useState<"schedule" | "now">("schedule");
  const [when, setWhen] = useState<ScheduleValue>(() =>
    scheduleFromIso(defaultSlot().toISOString(), tz, PLATFORMS),
  );
  const [touched, setTouched] = useState(false);
  const [results, setResults] = useState<Record<string, Result> | null>(null);
  const running = !!results && Object.values(results).some((r) => r.state === "working");
  const scheduleValue = { ...when, targets: when.targets.filter((t) => platforms.includes(t)) };
  const problem = !picked.length
    ? "Pick at least one post."
    : mode === "schedule"
      ? scheduleError(scheduleValue, tz)
      : scheduleValue.targets.length
        ? undefined
        : "Pick at least one platform.";

  const run = async () => {
    setTouched(true);
    if (problem) return;
    const at = mode === "schedule" ? scheduleToIso(scheduleValue, tz) : undefined;
    const list = rows.filter((r) => picked.includes(r.id));
    setResults(Object.fromEntries(list.map((r) => [r.id, { state: "working" as const }])));
    for (const r of list) {
      const targets = r.targets.filter((t) => scheduleValue.targets.includes(t));
      try {
        if (!targets.length) throw new Error("None of its platforms are selected.");
        await post(
          `/approvals/${r.id}/approve`,
          at ? { mode: "schedule", at, targets } : { mode: "now", targets },
        );
        setResults((x) => ({
          ...x,
          [r.id]: { state: "done", note: targets.map((t) => PLATFORM_LABEL[t]).join(", ") },
        }));
      } catch (e) {
        setResults((x) => ({ ...x, [r.id]: { state: "failed", note: errorMessage(e) } }));
      }
    }
    void qc.invalidateQueries({ queryKey: ["approvals"] });
    void qc.invalidateQueries({ queryKey: ["schedule"] });
  };

  const done = results ? Object.values(results).filter((r) => r.state === "done").length : 0;
  const failed = results ? Object.values(results).filter((r) => r.state === "failed").length : 0;

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && !running && onClose()}
      width={640}
      title="Approve several posts"
      description={`Approves each chosen post and sends them all at the same time. Times are in ${tz.replace("_", " ")}.`}
      footer={
        results ? (
          <Button size={44} onClick={onClose} disabled={running}>
            Close
          </Button>
        ) : (
          <>
            <DialogClose asChild>
              <Button size={44}>Cancel</Button>
            </DialogClose>
            <Button size={44} variant="primary" onClick={() => void run()} disabled={!picked.length}>
              {mode === "now"
                ? `Approve & publish ${plural(picked.length, "post")} now`
                : `Approve & schedule ${plural(picked.length, "post")}`}
            </Button>
          </>
        )
      }
    >
      {q.isPending ? (
        <p className="m-0 flex items-center gap-2 text-md">
          <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Loading posts waiting for
          approval…
        </p>
      ) : q.isError ? (
        <Alert tone="danger" title="Couldn't load the approvals">
          {errorMessage(q.error)}
        </Alert>
      ) : !rows.length ? (
        <p className="m-0 text-md text-muted">Nothing is waiting for approval.</p>
      ) : (
        <div className="flex flex-col gap-4">
          {results && !running && (
            <Alert tone={failed ? "warn" : "ok"} title="Finished">
              {plural(done, "post")} approved
              {mode === "now" ? " and sent to the Publish Queue" : " and scheduled"}
              {failed ? `; ${failed} couldn't be (see below).` : "."}
            </Alert>
          )}
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 flex w-full items-center justify-between text-md font-semibold">
              Posts
              {!results && eligible.length > 1 && (
                <button
                  type="button"
                  className="text-sm font-semibold text-teal-ink"
                  onClick={() =>
                    setChosen(picked.length === eligible.length ? [] : eligible.map((r) => r.id))
                  }
                >
                  {picked.length === eligible.length ? "Select none" : "Select all"}
                </button>
              )}
            </legend>
            <ul className="m-0 flex max-h-[260px] list-none flex-col gap-1.5 overflow-y-auto p-0">
              {rows.map((r) => {
                const blocked = why(r, me);
                const res = results?.[r.id];
                return (
                  <li
                    key={r.id}
                    className="flex items-start gap-2 rounded-card border border-line-soft px-3 py-2"
                  >
                    {res ? (
                      <span className="mt-0.5 shrink-0" aria-hidden="true">
                        {res.state === "done" ? (
                          <CheckCircle2 size={18} className="text-ok-fg" />
                        ) : res.state === "working" ? (
                          <Loader2 size={18} className="animate-spin text-teal-ink" />
                        ) : (
                          <CircleAlert size={18} className="text-danger-fg" />
                        )}
                      </span>
                    ) : null}
                    <div className="min-w-0 flex-1">
                      {res || blocked ? (
                        <span className="flex flex-col gap-0.5">
                          <span className={blocked && !res ? "font-semibold text-muted" : "font-semibold"}>
                            {r.title}
                          </span>
                          <span className="text-sm text-ink-2">
                            {res ? (res.state === "working" ? "Waiting…" : res.note) : blocked}
                          </span>
                        </span>
                      ) : (
                        <Checkbox
                          checked={picked.includes(r.id)}
                          onCheckedChange={(on) =>
                            setChosen(on ? [...picked, r.id] : picked.filter((id) => id !== r.id))
                          }
                          label={r.title}
                          description={`${r.targets.map((t) => PLATFORM_LABEL[t]).join(", ")} · from ${r.submittedByName}`}
                        />
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </fieldset>

          {!results && (
            <>
              <div className="flex flex-col gap-2">
                <span className="text-md font-semibold">When</span>
                <SegmentedControl
                  label="When"
                  value={mode}
                  onChange={setMode}
                  options={[
                    { value: "schedule", label: "At a set time" },
                    { value: "now", label: "Now" },
                  ]}
                />
              </div>
              {mode === "schedule" ? (
                <ScheduleFields
                  value={scheduleValue}
                  onChange={(v) => setWhen({ ...v, targets: v.targets })}
                  tz={tz}
                  available={platforms as Platform[]}
                  error={touched ? problem : undefined}
                />
              ) : (
                <>
                  <ScheduleFieldsTargets
                    platforms={platforms}
                    value={scheduleValue.targets}
                    onChange={(t) => setWhen({ ...when, targets: t })}
                  />
                  <Alert tone="warn" live="none" title="These go out straight away">
                    Each approved post is published to its platforms immediately.
                  </Alert>
                  {touched && problem && (
                    <p role="alert" className="m-0 text-md font-semibold text-danger-fg">
                      {problem}
                    </p>
                  )}
                </>
              )}
              {mode === "schedule" && !problem && (
                <p className="m-0 text-md text-muted">
                  All {plural(picked.length, "post")} go out{" "}
                  {timeWithZone(scheduleToIso(scheduleValue, tz), tz)} on {scheduleValue.date}.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </Dialog>
  );
}

function ScheduleFieldsTargets({
  platforms,
  value,
  onChange,
}: {
  platforms: Platform[];
  value: Platform[];
  onChange: (t: Platform[]) => void;
}) {
  return (
    <div role="group" aria-label="Publish to" className="flex flex-col gap-2">
      <span className="text-md font-semibold">Publish to</span>
      {platforms.map((p) => (
        <Checkbox
          key={p}
          checked={value.includes(p)}
          onCheckedChange={(on) => onChange(on ? [...value, p] : value.filter((t) => t !== p))}
          label={PLATFORM_LABEL[p]}
        />
      ))}
    </div>
  );
}
