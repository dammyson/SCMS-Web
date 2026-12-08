import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Select } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ErrorState } from "@/components/ui/Alert";
import { get } from "@/lib/api";
import { diffWords } from "@/lib/diff";
import { cx, PLATFORM_LABEL } from "@/lib/format";
import { fmt, zoneAbbr } from "@/lib/time";
import { TEMPLATES } from "@/features/templates/templates";
import type { Claim, MediaAsset, Platform, Revision, Story } from "@/types/domain";
import type { SaveState } from "./useDraftEditor";

// ─── Story facts ─────────────────────────────────────────────────────────
const FACT_STYLE: Record<Claim["state"], { label: string; card: string; fg: string }> = {
  verified: { label: "Verified", card: "border-line bg-surface", fg: "text-ok-fg" },
  disputed: {
    label: "Disputed · excluded",
    card: "border-danger-border bg-danger-tint",
    fg: "text-danger-fg",
  },
  single_source: {
    label: "Single source · excluded",
    card: "border-warn-tint-border bg-warn-tint",
    fg: "text-warn-fg",
  },
};

export function factSubline(c: Claim, story: Story): string {
  if (c.state === "disputed") return "Kept out of all captions";
  if (c.state === "single_source") return "Kept out until a second source confirms";
  if (c.excludedFromDrafts) return "Excluded by an editor";
  const srcs = [
    ...new Set(story.evidence.filter((e) => c.evidenceIds.includes(e.id)).map((e) => e.sourceName)),
  ];
  return srcs.length > 1 ? `${srcs.length} sources agree` : (srcs[0] ?? "Source not linked");
}

export function StoryFacts({ story, headingId }: { story: Story; headingId: string }) {
  return (
    <div className="flex flex-col gap-2.5">
      {story.isRumor && (
        <p className="m-0 rounded-[10px] border border-warn-tint-border bg-warn-tint px-3 py-2 text-md font-semibold text-warn-fg">
          Rumor story · only verified facts reach the copy, labelled as unconfirmed
        </p>
      )}
      <ul aria-labelledby={headingId} className="m-0 flex list-none flex-col gap-2.5 p-0">
        {story.claims.map((c) => {
          const s =
            c.state === "verified" && c.excludedFromDrafts
              ? { ...FACT_STYLE.verified, label: "Verified · excluded" }
              : FACT_STYLE[c.state];
          return (
            <li key={c.id} className={cx("flex flex-col gap-1 rounded-[10px] border px-3 py-2.5", s.card)}>
              <span className={cx("text-sm font-bold", s.fg)}>{s.label}</span>
              <span className="text-md font-semibold leading-[1.4] text-ink">{c.text}</span>
              <span className="text-sm text-muted">{factSubline(c, story)}</span>
            </li>
          );
        })}
      </ul>
      <Link
        to={`/stories/${story.id}`}
        className="flex min-h-[44px] items-center justify-center rounded-[10px] border border-dashed border-line-dashed px-3 text-md font-semibold text-ink-2 no-underline hover:bg-surface-2 hover:text-ink"
      >
        + Add fact or request verification
      </Link>
    </div>
  );
}

// ─── Autosave status (aria-live) ─────────────────────────────────────────
export function SaveStatus({
  state,
  savedAt,
  tz,
  onRetry,
}: {
  state: SaveState;
  savedAt?: string;
  tz: string;
  onRetry: () => void;
}) {
  const stamp = (at: string) => `${fmt(at, "HH:mm:ss", tz)} ${zoneAbbr(tz, at)}`;
  let body: React.ReactNode = null;
  switch (state.kind) {
    case "saving":
      body = (
        <span className="inline-flex items-center gap-1.5 text-muted">
          <Spinner size={14} /> Saving…
        </span>
      );
      break;
    case "dirty":
      body = <span className="text-muted">Unsaved changes</span>;
      break;
    case "error":
      body = (
        <span className="inline-flex items-center gap-2 text-danger-fg">
          Couldn’t save
          <Button size={32} variant="ghost-danger" onClick={onRetry} className="px-2 underline">
            Retry
          </Button>
        </span>
      );
      break;
    case "conflict":
      body = <span className="text-danger-fg">Not saved · edit conflict</span>;
      break;
    case "locked":
      body = <span className="text-muted">Read-only</span>;
      break;
    case "saved":
      body = (
        <span className="inline-flex items-center gap-1.5 text-ok-fg">
          <Check size={14} strokeWidth={2.6} aria-hidden="true" /> Saved to server · {stamp(state.at)}
        </span>
      );
      break;
    default:
      body = savedAt ? (
        <span className="inline-flex items-center gap-1.5 text-ok-fg">
          <Check size={14} strokeWidth={2.6} aria-hidden="true" /> Saved to server · {stamp(savedAt)}
        </span>
      ) : null;
  }
  return (
    <div role="status" aria-live="polite" className="text-md font-semibold">
      {body}
    </div>
  );
}

// ─── Compare versions ────────────────────────────────────────────────────
function Diff({ a, b }: { a: string; b: string }) {
  const parts = useMemo(() => diffWords(a, b), [a, b]);
  return (
    <p className="m-0 whitespace-pre-line break-words text-base leading-[1.6]">
      {parts.map((p, i) =>
        p.kind === "same" ? (
          <span key={i}>{p.text}</span>
        ) : p.kind === "del" ? (
          <del key={i} className="bg-danger-tint text-danger-ink">
            <span className="sr-only">[removed: </span>
            {p.text}
            <span className="sr-only">]</span>
          </del>
        ) : (
          <ins key={i} className="bg-ok-tint text-ok-fg no-underline">
            <span className="sr-only">[added: </span>
            {p.text}
            <span className="sr-only">]</span>
          </ins>
        ),
      )}
    </p>
  );
}

function revisionRows(r: Revision): Array<{ key: string; label: string; text: string }> {
  return [
    { key: "headline", label: "Headline", text: r.headline },
    ...r.platforms.map((p) => ({
      key: `cap-${p.platform}`,
      label: `${PLATFORM_LABEL[p.platform]} caption`,
      text: p.caption,
    })),
    { key: "hashtags", label: "Hashtags", text: r.hashtags.join(" ") },
    { key: "attribution", label: "Source attribution", text: r.attribution },
    {
      key: "graphic",
      label: "Graphic",
      text: r.creative
        ? `${TEMPLATES[r.creative.templateId]?.name ?? r.creative.templateId} · ${Object.values(r.creative.fields).filter(Boolean).join(" · ")}`
        : "None",
    },
  ];
}

export function CompareDialog({
  open,
  onOpenChange,
  revisions,
  current,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  revisions: Revision[];
  current: Revision;
}) {
  const others = revisions.filter((r) => r.id !== current.id).sort((a, b) => b.number - a.number);
  const [baseId, setBaseId] = useState<string>(others[0]?.id ?? "");
  const base = others.find((r) => r.id === baseId) ?? others[0];
  const rowsA = base ? revisionRows(base) : [];
  const rowsB = revisionRows(current);
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      width={880}
      title="Compare versions"
      description={
        base
          ? `Revision ${base.number} → revision ${current.number} (the one you’re editing). Removed words are struck through, added words highlighted.`
          : undefined
      }
    >
      {!base ? (
        <p className="m-0 text-muted">There’s only one revision of this draft so far.</p>
      ) : (
        <div className="flex flex-col gap-4">
          <label className="flex max-w-[280px] flex-col gap-1.5 text-md font-semibold">
            Compare with
            <Select value={base.id} onChange={(e) => setBaseId(e.target.value)}>
              {others.map((r) => (
                <option key={r.id} value={r.id}>
                  Revision {r.number} · {r.status.replace("_", " ")}
                </option>
              ))}
            </Select>
          </label>
          <div className="grid grid-cols-1 gap-x-6 md:grid-cols-[160px_1fr_1fr]">
            <span className="hidden text-sm font-bold uppercase tracking-label text-muted md:block">
              Field
            </span>
            <span className="hidden text-sm font-bold uppercase tracking-label text-muted md:block">
              Revision {base.number}
            </span>
            <span className="hidden text-sm font-bold uppercase tracking-label text-muted md:block">
              Changes in revision {current.number}
            </span>
            {rowsB.map((row) => {
              const old = rowsA.find((x) => x.key === row.key)?.text ?? "";
              const changed = old !== row.text;
              return (
                <div key={row.key} className="contents">
                  <span className="mt-3 border-t border-line-soft pt-3 text-md font-semibold text-ink md:pt-3">
                    {row.label}
                    {!changed && <span className="block text-sm font-normal text-muted">No change</span>}
                  </span>
                  <p className="m-0 whitespace-pre-line break-words pt-1 text-base text-ink-2 md:mt-3 md:border-t md:border-line-soft md:pt-3">
                    <span className="sr-only">Revision {base.number}: </span>
                    {old || "—"}
                  </p>
                  <div className="pt-1 md:mt-3 md:border-t md:border-line-soft md:pt-3">
                    <span className="sr-only">Revision {current.number}: </span>
                    <Diff a={old} b={row.text} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Dialog>
  );
}

// ─── Media picker ────────────────────────────────────────────────────────
type Asset = MediaAsset & { title: string };
const CLEARANCE = {
  cleared: { label: "Cleared", tone: "ok", dot: "circle" },
  pending: { label: "Clearance pending", tone: "warn", dot: "rsquare" },
  expired: { label: "Licence expired", tone: "danger", dot: "square" },
  blocked: { label: "Not licensed", tone: "danger", dot: "square" },
} as const;

export const useMedia = (enabled = true) =>
  useQuery({
    queryKey: ["media"],
    queryFn: () => get<{ items: Asset[] }>("/media"),
    enabled,
    staleTime: 60_000,
  });

export function blockReason(a: Asset, targets: Platform[]): string | undefined {
  if (a.clearance !== "cleared")
    return a.clearance === "expired"
      ? "Licence expired · can’t be published"
      : a.clearance === "pending"
        ? "Clearance pending · ask the rights owner"
        : "No licence for social use";
  const missing = targets.filter((t) => !a.permittedPlatforms.includes(t));
  if (missing.length) return `Not cleared for ${missing.map((m) => PLATFORM_LABEL[m]).join(", ")}`;
  return undefined;
}

export function MediaPicker({
  open,
  onOpenChange,
  targets,
  onPick,
  tz,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  targets: Platform[];
  onPick: (a: Asset) => void;
  tz: string;
}) {
  const q = useMedia(open);
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      width={640}
      title="Choose a rights-cleared image"
      description="Only images cleared for every platform this post goes to can be used. Others are shown so you know why they’re unavailable."
    >
      {q.isPending ? (
        <div className="flex justify-center p-6">
          <Spinner />
        </div>
      ) : q.isError ? (
        <ErrorState message="The media library didn’t load." onRetry={() => void q.refetch()} />
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {q.data.items
            .filter((a) => a.type !== "video")
            .map((a) => {
              const reason = blockReason(a, targets);
              return (
                <li
                  key={a.id}
                  className={cx(
                    "flex items-center gap-3 rounded-card border p-2.5",
                    reason ? "border-line-soft bg-surface-2" : "border-line",
                  )}
                >
                  <img
                    src={a.thumbnailUrl}
                    alt=""
                    width={72}
                    height={48}
                    className="h-12 w-[72px] flex-none rounded-[6px] object-cover"
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-md font-semibold text-ink">{a.title}</span>
                    <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
                      <StatusBadge meta={CLEARANCE[a.clearance]} />
                      {a.expiresAt && <span>Expires {fmt(a.expiresAt, "d MMM yyyy", tz)}</span>}
                      {a.creditRequired && <span>Credit: {a.creditRequired}</span>}
                    </span>
                    {reason && <span className="text-sm font-semibold text-danger-fg">{reason}</span>}
                  </span>
                  <Button
                    size={36}
                    variant="secondary"
                    disabled={!!reason}
                    disabledReason={reason}
                    onClick={() => {
                      onPick(a);
                      onOpenChange(false);
                    }}
                  >
                    Use<span className="sr-only"> {a.title}</span>
                  </Button>
                </li>
              );
            })}
        </ul>
      )}
    </Dialog>
  );
}
