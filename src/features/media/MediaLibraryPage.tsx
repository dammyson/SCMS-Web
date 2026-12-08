import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageOff, Upload } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Alert, ErrorState, ForbiddenInline } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { FilterChip } from "@/components/ui/Chip";
import { Dialog, DialogClose, Drawer } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs, TabsList } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { ApiError, errorMessage, get, patch, post } from "@/lib/api";
import { cx } from "@/lib/format";
import type { LibraryAsset, MediaTab } from "@/lib/live/handlers/admin";
import type { StatusMeta } from "@/types/domain";

const TABS: Array<{ value: MediaTab; label: string; noun: string }> = [
  { value: "upload", label: "Photos", noun: "photo" },
  { value: "logo", label: "Logos", noun: "logo" },
  { value: "render", label: "Rendered cards", noun: "card" },
];

type Filter = "all" | "cleared" | "pending" | "blocked";

const CLEARANCE: Record<LibraryAsset["clearance"], StatusMeta> = {
  cleared: { label: "Cleared to post", tone: "ok", dot: "circle" },
  pending: { label: "Needs rights", tone: "warn", dot: "rsquare" },
  rejected: { label: "Blocked", tone: "danger", dot: "square" },
  expired: { label: "Rights expired", tone: "neutral", dot: "square" },
};

const kb = (n: number | null) =>
  n == null ? "" : n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`;
const dims = (a: LibraryAsset) => (a.width && a.height ? `${a.width}×${a.height}` : "");
const day = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

function Thumb({ a, className }: { a: LibraryAsset; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (!a.previewUrl || broken)
    return (
      <div className={cx("grid place-items-center bg-surface-2 text-muted", className)}>
        <ImageOff size={24} aria-hidden="true" />
        <span className="sr-only">
          {a.status === "ready" ? "Preview unavailable" : "Upload not finished"}
        </span>
      </div>
    );
  return (
    <img
      src={a.previewUrl}
      alt={a.altText || a.filename}
      loading="lazy"
      onError={() => setBroken(true)}
      className={cx("bg-surface-2 object-contain", className)}
    />
  );
}

/** Licence, holder and commercial use: all three are needed before an image can be cleared. */
interface Rights {
  license: string;
  holder: string;
  commercial: boolean;
}
const rightsComplete = (r: Rights) => !!r.license.trim() && !!r.holder.trim() && r.commercial;

function RightsFields({
  value,
  onChange,
  disabled,
}: {
  value: Rights;
  onChange: (r: Rights) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-md font-semibold">Rights</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Licence" hint="e.g. Agency subscription, Club media pack, Own photo">
          {(c) => (
            <Input
              {...c}
              value={value.license}
              maxLength={100}
              disabled={disabled}
              onChange={(e) => onChange({ ...value, license: e.target.value })}
            />
          )}
        </Field>
        <Field label="Rights holder" hint="Who owns the image">
          {(c) => (
            <Input
              {...c}
              value={value.holder}
              maxLength={200}
              disabled={disabled}
              onChange={(e) => onChange({ ...value, holder: e.target.value })}
            />
          )}
        </Field>
      </div>
      <Checkbox
        label="The licence allows commercial use on social media"
        checked={value.commercial}
        disabled={disabled}
        onCheckedChange={(v) => onChange({ ...value, commercial: v })}
      />
    </fieldset>
  );
}

function UploadDialog({ kind, onClose }: { kind: "upload" | "logo"; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [altText, setAltText] = useState("");
  const [credit, setCredit] = useState("");
  const [rights, setRights] = useState<Rights>({ license: "", holder: "", commercial: false });
  const [clear, setClear] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!rightsComplete(rights)) setClear(false);
  }, [rights]);

  const upload = useMutation({
    mutationFn: () =>
      post<LibraryAsset>("/media-library/upload", { file, kind, altText, credit, ...rights, clear }),
    onSuccess: async (a) => {
      await qc.invalidateQueries({ queryKey: ["media-library"] });
      await qc.invalidateQueries({ queryKey: ["media"] });
      toast({
        title:
          a.clearance === "cleared" ? "Uploaded and cleared to post" : "Uploaded. Add its rights to post it.",
      });
      onClose();
    },
  });

  const fileError = !file
    ? "Choose a PNG or JPEG."
    : !["image/png", "image/jpeg"].includes(file.type)
      ? "Use a PNG or JPEG image."
      : file.size > 15 * 1024 * 1024
        ? "That image is over 15 MB."
        : undefined;
  const altError = !altText.trim() ? "Describe the image." : undefined;

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={kind === "logo" ? "Upload a logo" : "Upload a photo"}
      description="Location and camera details are removed from the file when it's stored."
      width={640}
      footer={
        <>
          <DialogClose asChild>
            <Button>Cancel</Button>
          </DialogClose>
          <Button
            variant="primary"
            loading={upload.isPending}
            onClick={() => {
              setTouched(true);
              if (!fileError && !altError) upload.mutate();
            }}
          >
            Upload
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {upload.error && (
          <Alert tone="danger" live="alert">
            {errorMessage(upload.error)}
          </Alert>
        )}
        <Field
          label="Image"
          required
          error={touched ? fileError : undefined}
          hint="PNG or JPEG, up to 15 MB."
        >
          {(c) => (
            <input
              {...c}
              type="file"
              accept="image/png,image/jpeg"
              className="text-md file:mr-3 file:h-10 file:cursor-pointer file:rounded-button file:border file:border-line-input file:bg-surface file:px-3 file:font-semibold"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          )}
        </Field>
        {preview && (
          <img src={preview} alt="" className="max-h-56 w-full rounded-card bg-surface-2 object-contain" />
        )}
        <Field
          label="Alt text"
          required
          error={touched ? altError : undefined}
          hint="What's in the picture, for people using screen readers. Posted with the image on X."
        >
          {(c) => (
            <Textarea
              {...c}
              rows={2}
              maxLength={1000}
              value={altText}
              onChange={(e) => setAltText(e.target.value)}
            />
          )}
        </Field>
        <Field label="Credit" hint="Shown where the image is used, e.g. “Photo: J. Smith / Agency”.">
          {(c) => <Input {...c} value={credit} maxLength={300} onChange={(e) => setCredit(e.target.value)} />}
        </Field>
        <RightsFields value={rights} onChange={setRights} />
        <Checkbox
          label="Clear it for posting now"
          description={
            rightsComplete(rights)
              ? "It can be used on cards and posts straight away."
              : "Add the licence and rights holder and confirm commercial use first. Until then it's saved as “Needs rights”."
          }
          checked={clear}
          disabled={!rightsComplete(rights)}
          onCheckedChange={setClear}
        />
      </div>
    </Dialog>
  );
}

function DetailsDrawer({
  asset,
  canEdit,
  onClose,
}: {
  asset: LibraryAsset;
  canEdit: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const render = asset.kind === "render";
  const ro = !canEdit || render || asset.status !== "ready";
  const [altText, setAltText] = useState(asset.altText);
  const [credit, setCredit] = useState(asset.credit);
  const [rights, setRights] = useState<Rights>({
    license: asset.license,
    holder: asset.holder,
    commercial: asset.commercial,
  });
  const [expires, setExpires] = useState(asset.expiresAt?.slice(0, 10) ?? "");

  const save = useMutation({
    mutationFn: (clearance?: "cleared" | "pending" | "rejected") =>
      patch<LibraryAsset>(`/media-library/${asset.id}`, {
        expectedVersion: asset.version,
        altText,
        credit,
        ...rights,
        expiresAt: expires ? new Date(`${expires}T23:59:59`).toISOString() : null,
        ...(clearance ? { clearance } : {}),
      }),
    onSuccess: async (a) => {
      await qc.invalidateQueries({ queryKey: ["media-library"] });
      await qc.invalidateQueries({ queryKey: ["media"] });
      toast({ title: a.clearance === asset.clearance ? "Saved" : `Now: ${CLEARANCE[a.clearance].label}` });
      onClose();
    },
  });

  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={asset.filename}
      width={520}
      footer={
        ro ? (
          <DialogClose asChild>
            <Button>Close</Button>
          </DialogClose>
        ) : (
          <div className="flex flex-wrap justify-end gap-2">
            {asset.clearance !== "rejected" && (
              <Button
                variant="ghost-danger"
                disabled={save.isPending}
                onClick={() => save.mutate("rejected")}
              >
                Block
              </Button>
            )}
            <Button disabled={save.isPending} onClick={() => save.mutate(undefined)}>
              Save details
            </Button>
            {asset.clearance !== "cleared" && (
              <Button
                variant="primary"
                loading={save.isPending}
                disabledReason={rightsComplete(rights) ? undefined : "Add the rights first"}
                disabled={!rightsComplete(rights)}
                onClick={() => save.mutate("cleared")}
              >
                Save and clear to post
              </Button>
            )}
          </div>
        )
      }
    >
      <div className="flex flex-col gap-4">
        <Thumb a={asset} className="max-h-72 w-full rounded-card" />
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge meta={CLEARANCE[asset.clearance]} />
          <span className="text-md text-muted">
            {[dims(asset), kb(asset.sizeBytes), `added ${day(asset.createdAt)} by ${asset.uploadedBy}`]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>
        {save.error && (
          <Alert tone="danger" live="alert">
            {errorMessage(save.error)}
            {save.error instanceof ApiError &&
              save.error.status === 409 &&
              " Close and reopen to see the latest."}
          </Alert>
        )}
        {render ? (
          <Alert tone="info" live="none">
            Made in Content Studio from a template. Its rights follow the template and the images used in it,
            so there's nothing to edit here.
          </Alert>
        ) : asset.status !== "ready" ? (
          <Alert tone="warn" live="none">
            This upload never finished. Upload the image again.
          </Alert>
        ) : (
          !canEdit && (
            <Alert tone="info" live="none">
              You can view images but not change their rights.
            </Alert>
          )
        )}
        <Field label="Alt text">
          {(c) => (
            <Textarea
              {...c}
              rows={2}
              maxLength={1000}
              value={altText}
              disabled={ro}
              onChange={(e) => setAltText(e.target.value)}
            />
          )}
        </Field>
        {!render && (
          <>
            <Field label="Credit">
              {(c) => (
                <Input
                  {...c}
                  value={credit}
                  maxLength={300}
                  disabled={ro}
                  onChange={(e) => setCredit(e.target.value)}
                />
              )}
            </Field>
            <RightsFields value={rights} onChange={setRights} disabled={ro} />
            <Field label="Rights end" hint="Leave empty if they don't expire.">
              {(c) => (
                <Input
                  {...c}
                  type="date"
                  value={expires}
                  disabled={ro}
                  onChange={(e) => setExpires(e.target.value)}
                />
              )}
            </Field>
          </>
        )}
      </div>
    </Drawer>
  );
}

export function Component() {
  const [tab, setTab] = useState<MediaTab>("upload");
  const [filter, setFilter] = useState<Filter>("all");
  const [uploading, setUploading] = useState(false);
  const [open, setOpen] = useState<LibraryAsset | null>(null);
  const q = useQuery({
    queryKey: ["media-library", tab],
    queryFn: () => get<{ items: LibraryAsset[]; canEdit: boolean }>(`/media-library?tab=${tab}`),
  });
  const items = useMemo(() => q.data?.items ?? [], [q.data]);
  const counts = useMemo(
    () => ({
      all: items.length,
      cleared: items.filter((a) => a.clearance === "cleared").length,
      pending: items.filter((a) => a.clearance === "pending").length,
      blocked: items.filter((a) => a.clearance === "rejected" || a.clearance === "expired").length,
    }),
    [items],
  );
  const shown = items.filter(
    (a) =>
      filter === "all" ||
      (filter === "blocked"
        ? a.clearance === "rejected" || a.clearance === "expired"
        : a.clearance === filter),
  );
  const forbidden = q.error instanceof ApiError && q.error.isForbidden;
  const canEdit = !!q.data?.canEdit;
  const cur = TABS.find((t) => t.value === tab)!;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Media Library"
        subtitle="Photos and logos for cards and posts, with the rights to use them"
        actions={
          canEdit &&
          tab !== "render" && (
            <Button
              variant="primary"
              size={50}
              className="text-base font-semibold"
              icon={<Upload size={16} aria-hidden="true" />}
              onClick={() => setUploading(true)}
            >
              Upload {cur.noun}
            </Button>
          )
        }
      />
      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v as MediaTab);
          setFilter("all");
        }}
      >
        <TabsList label="Media type" items={TABS.map((t) => ({ value: t.value, label: t.label }))} />
      </Tabs>
      {tab === "render" ? (
        <p className="text-md text-muted">
          Cards made in Content Studio. These are the images that get posted.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by rights">
          {(
            [
              ["all", "All"],
              ["cleared", "Cleared"],
              ["pending", "Needs rights"],
              ["blocked", "Blocked or expired"],
            ] as Array<[Filter, string]>
          ).map(([k, label]) => (
            <FilterChip key={k} pressed={filter === k} onPressedChange={() => setFilter(k)} count={counts[k]}>
              {label}
            </FilterChip>
          ))}
        </div>
      )}
      {q.isPending ? (
        <SkeletonCard lines={4} />
      ) : forbidden ? (
        <ForbiddenInline message={(q.error as ApiError).message} />
      ) : q.isError ? (
        <ErrorState onRetry={() => void q.refetch()} />
      ) : !shown.length ? (
        <EmptyState
          title={items.length ? "Nothing matches this filter" : `No ${cur.label.toLowerCase()} yet`}
          action={
            canEdit &&
            tab !== "render" &&
            !items.length && (
              <Button variant="primary" onClick={() => setUploading(true)}>
                Upload a {cur.noun}
              </Button>
            )
          }
        >
          {tab === "render"
            ? "Render a card in Content Studio and it appears here."
            : items.length
              ? "Try another filter."
              : "Images need their rights recorded before they can go on a card or post."}
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
          {shown.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => setOpen(a)}
                className="flex w-full flex-col overflow-hidden rounded-panel border border-line bg-surface text-left hover:border-line-input focus-visible:outline-offset-2"
              >
                <Thumb a={a} className="aspect-[4/3] w-full" />
                <span className="flex flex-col gap-1.5 p-3">
                  <span className="truncate font-semibold" title={a.filename}>
                    {a.filename}
                  </span>
                  <span className="text-sm text-muted">
                    {[dims(a), day(a.createdAt)].filter(Boolean).join(" · ")}
                  </span>
                  <StatusBadge meta={CLEARANCE[a.clearance]} size="sm" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {uploading && tab !== "render" && <UploadDialog kind={tab} onClose={() => setUploading(false)} />}
      {open && <DetailsDrawer key={open.id} asset={open} canEdit={canEdit} onClose={() => setOpen(null)} />}
    </div>
  );
}
