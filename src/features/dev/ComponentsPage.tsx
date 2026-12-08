// /dev/components — the brand sheet (shot 17) rebuilt from the real components, plus every
// primitive in its states. Used for visual QA and the axe smoke test.
import { useState } from "react";
import { Alert, ErrorState, ForbiddenInline } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { Button, IconButton } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Checkbox, RadioCards, Switch } from "@/components/ui/Checkbox";
import { ChipSelect, FilterChip, SegmentedControl } from "@/components/ui/Chip";
import { ConfirmDialog, Dialog, Drawer } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, Input, PasswordInput, Select, Textarea } from "@/components/ui/Field";
import { KeyHint } from "@/components/ui/KeyHint";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { HEALTH_META, StatusBadge } from "@/components/ui/StatusBadge";
import { sortRows, Table, type SortState } from "@/components/ui/Table";
import { Tabs, TabsContent, TabsList } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { Settings } from "lucide-react";
import { STATUS_META, type StatusMeta } from "@/types/domain";

const SWATCHES: Array<[string, string, string]> = [
  ["Graphite 900", "bg-graphite-900", "nav, graphics"],
  ["Ink", "bg-ink", "body text"],
  ["Muted", "bg-muted", "secondary text"],
  ["Off-white", "bg-canvas", "canvas"],
  ["Surface", "bg-surface", "cards"],
  ["Line", "bg-line", "borders"],
  ["Teal action", "bg-teal-action", "buttons, links"],
  ["Teal brand", "bg-teal-brand", "mark, on dark"],
  ["Amber", "bg-warn-fg", "developing"],
  ["Red", "bg-danger-fg", "failed, disputed"],
  ["Green", "bg-ok-fg", "confirmed"],
  ["Blue", "bg-info-fg", "scheduled, info"],
];

const ROWS = [
  { id: "r1", source: "StatsRelay", tier: 1, status: "published" as const },
  { id: "r2", source: "League Media Centre", tier: 1, status: "failed" as const },
  { id: "r3", source: "Harbor Athletic", tier: 2, status: "unknown" as const },
];

export function Component() {
  const toast = useToast();
  const [chip, setChip] = useState(true);
  const [multi, setMulti] = useState<string[]>([]);
  const [seg, setSeg] = useState<"today" | "24h" | "7d">("today");
  const [check, setCheck] = useState(true);
  const [sw, setSw] = useState(true);
  const [radio, setRadio] = useState<"schedule" | "now">("schedule");
  const [sort, setSort] = useState<SortState>({ key: "source", dir: "asc" });
  const [sel, setSel] = useState<string[]>([]);
  const [page, setPage] = useState(2);
  const [dialog, setDialog] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [drawer, setDrawer] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Developer"
        title="Components"
        subtitle="Every primitive from the design system, in its states."
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
        <section
          aria-labelledby="brand-h"
          className="flex flex-col justify-between gap-10 rounded-sheet bg-graphite-900 p-7 text-white"
        >
          <h2 id="brand-h" className="sr-only">
            Brand
          </h2>
          <div className="flex items-center gap-4">
            <span
              aria-hidden="true"
              className="flex h-[52px] w-[52px] items-center justify-center rounded-[14px] bg-teal-brand"
            >
              <svg width="30" height="30" viewBox="0 0 24 24">
                <path d="M4 4h7v16H4z" className="fill-graphite-900" />
                <path d="M14 4h6v7h-6z" className="fill-gfx-white" />
              </svg>
            </span>
            <span className="flex flex-col">
              <span className="font-display text-[32px] font-extrabold leading-none">Sports Media</span>
              <span className="text-sm text-muted-dark">Working name · brand pending</span>
            </span>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-label text-teal-brand">
              Proposed identity · “Halfspace”
            </span>
            <p className="m-0 leading-normal text-nav-text">
              The mark is a tall block and a small square: one verified fact, one fresh update. Graphite and
              off-white carry the news; teal is reserved for actions and the brand accent.
            </p>
          </div>
        </section>
        <section aria-labelledby="tokens-h" className="flex flex-col gap-3">
          <h2 id="tokens-h" className="m-0 font-display text-h3 font-extrabold">
            Color tokens
          </h2>
          <ul className="m-0 grid list-none grid-cols-2 gap-2.5 p-0 sm:grid-cols-4">
            {SWATCHES.map(([name, cls, use]) => (
              <li key={name} className="flex flex-col gap-1">
                <span aria-hidden="true" className={`h-10 rounded-input border border-line ${cls}`} />
                <span className="text-sm font-semibold">{name}</span>
                <span className="text-xs text-muted">{use}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Type" />
          <div className="mt-3 flex flex-col gap-3">
            <span className="text-xs text-muted">Display · Archivo 900 · 56/1.0</span>
            <span className="font-display text-display font-black">Late winner</span>
            <span className="text-xs text-muted">Heading · Archivo 800 · 34 / 24 / 18</span>
            <span className="font-display text-h1 font-extrabold">Approvals</span>
            <span className="text-xs text-muted">Body · Inter 400–600 · 14/1.5</span>
            <span>North City beat East United 2–1 in Matchweek 15 of the Continental League.</span>
            <span className="text-xs text-muted">Score numerals · tabular-nums</span>
            <span className="tabular font-display text-h1 font-extrabold">2 – 1 · 10:45 · 128/280</span>
          </div>
        </Card>
        <Card>
          <CardHeader title="Status labels · always text, shape + color" />
          <div className="mt-3 flex flex-col gap-3">
            {(["story", "draft", "delivery"] as const).map((d) => (
              <div key={d} className="flex flex-col gap-1.5">
                <span className="eyebrow">{d}</span>
                <div className="flex flex-wrap gap-1.5">
                  {Object.values(STATUS_META[d] as Record<string, StatusMeta>).map((m) => (
                    <StatusBadge key={m.label} meta={m} />
                  ))}
                </div>
              </div>
            ))}
            <div className="flex flex-col gap-1.5">
              <span className="eyebrow">Account health</span>
              <div className="flex flex-wrap gap-1.5">
                {Object.values(HEALTH_META).map((m) => (
                  <StatusBadge key={m.label} meta={m} />
                ))}
              </div>
            </div>
            <p className="m-0 text-sm text-muted">
              Dot shape carries meaning without color: circle = ok / neutral, rounded square = in progress or
              needs a look, square = failure or dispute.
            </p>
          </div>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title="Controls" />
          <div className="mt-3 flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <Button variant="primary">Primary</Button>
              <Button>Secondary</Button>
              <Button variant="destructive">Destructive…</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="dark">Dark</Button>
              <Button variant="ghost-danger">Reject…</Button>
              <Button variant="primary" disabled>
                Disabled · reason shown
              </Button>
              <Button variant="primary" loading>
                Saving
              </Button>
              <IconButton label="Settings" variant="secondary">
                <Settings size={18} aria-hidden="true" />
              </IconButton>
            </div>
            <Field label="Field label">{(p) => <Input {...p} defaultValue="Value" />}</Field>
            <Field label="Alt text" required error="Describe the image for screen readers before submitting.">
              {(p) => <Input {...p} />}
            </Field>
            <Field label="Password">{(p) => <PasswordInput {...p} defaultValue="correct-horse-7" />}</Field>
            <Field label="Reason">
              {(p) => (
                <Select {...p}>
                  <option>Incorrect information published</option>
                  <option>Other</option>
                </Select>
              )}
            </Field>
            <Field label="Note" hint="Optional">
              {(p) => <Textarea {...p} rows={3} />}
            </Field>
            <div className="flex flex-wrap items-center gap-2">
              <FilterChip pressed={chip} onPressedChange={setChip}>
                Chip · {chip ? "on" : "off"}
              </FilterChip>
              <ChipSelect
                label="League"
                value={multi}
                onChange={setMulti}
                options={[
                  { value: "cl", label: "Continental League" },
                  { value: "nc", label: "National Cup" },
                ]}
              />
            </div>
            <SegmentedControl
              label="Range"
              value={seg}
              onChange={setSeg}
              options={[
                { value: "today", label: "Today" },
                { value: "24h", label: "24 h" },
                { value: "7d", label: "7 days" },
              ]}
            />
            <Checkbox checked={check} onCheckedChange={setCheck} label="Trust this device for 30 days" />
            <Switch checked={sw} onCheckedChange={setSw} label="Email" showState />
            <RadioCards
              label="When"
              value={radio}
              onValueChange={setRadio}
              options={[
                { value: "schedule", label: "Schedule", description: "Pick a time" },
                { value: "now", label: "Publish now", description: "Goes out right away" },
              ]}
            />
          </div>
        </Card>
        <Card>
          <CardHeader title="Empty, loading, error" />
          <div className="mt-3 flex flex-col gap-3">
            <EmptyState title="No stories match these filters">
              Sources synced 2 min ago. Widen freshness or clear filters.
            </EmptyState>
            <SkeletonCard />
            <ForbiddenInline message="The server refused (403). Ask an Owner to change your role." />
            <ErrorState onRetry={() => undefined} />
            <Alert tone="warn" title="Harbor Athletic feed is failing." live="none">
              Its items may be missing here.
            </Alert>
            <Button
              onClick={() =>
                toast({
                  title: "Draft saved · revision 3",
                  action: { label: "Undo", onClick: () => undefined },
                })
              }
            >
              Show toast
            </Button>
          </div>
        </Card>
        <Card>
          <CardHeader title="Shape & space" />
          <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0 text-md">
            <li>
              <strong>Radius</strong> · 5 tag · 8 input · 10 button · 14 card · 16 panel · 20 sheet · 999 pill
            </li>
            <li>
              <strong>Spacing</strong> · 4 · 8 · 12 · 16 · 20 · 24 · 32 · 48 · 72
            </li>
            <li>
              <strong>Targets</strong> · min 44 × 44 · table actions 36 with 44 hit area
            </li>
            <li>
              <strong>Icons</strong> · 1.8–2px stroke, 16 / 18 / 22 px
            </li>
          </ul>
          <div className="mt-4 flex items-center gap-3">
            <Avatar name="Priya Raman" size={44} />
            <Avatar name="Dana Okafor" size={32} />
            <KeyHint>⌘K</KeyHint>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => setDialog(true)}>Dialog</Button>
            <Button variant="destructive" onClick={() => setConfirm(true)}>
              Confirm…
            </Button>
            <Button onClick={() => setDrawer(true)}>Drawer</Button>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="Table & tabs" />
        <Tabs defaultValue="table" className="mt-3">
          <TabsList
            label="Examples"
            items={[
              { value: "table", label: "Table" },
              { value: "pagination", label: "Pagination" },
            ]}
          />
          <TabsContent value="table" className="pt-3">
            <Table
              caption="Example sources"
              columns={[
                { key: "source", header: "Source", sortable: true, cell: (r) => r.source },
                { key: "tier", header: "Tier", sortable: true, cell: (r) => `Tier ${r.tier}` },
                {
                  key: "status",
                  header: "Status",
                  cell: (r) => <StatusBadge domain="delivery" status={r.status} />,
                },
              ]}
              rows={sortRows(ROWS, sort, (r, k) => (k === "tier" ? r.tier : r.source))}
              rowKey={(r) => r.id}
              rowLabel={(r) => r.source}
              sort={sort}
              onSort={setSort}
              selection={sel}
              onSelectionChange={setSel}
            />
          </TabsContent>
          <TabsContent value="pagination" className="pt-3">
            <Pagination page={page} pageCount={8} onPage={setPage} />
          </TabsContent>
        </Tabs>
      </Card>

      <Dialog
        open={dialog}
        onOpenChange={setDialog}
        title="Example dialog"
        description="Focus is trapped; Esc closes and focus returns to the button."
        footer={<Button onClick={() => setDialog(false)}>Close</Button>}
      >
        <p className="m-0">Dialog body.</p>
      </Dialog>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Disconnect Instagram?"
        consequences={["Scheduled Instagram posts are cancelled.", "You'll need an Owner to reconnect."]}
        confirmLabel="Disconnect"
        typeToConfirm="DISCONNECT"
        onConfirm={() => setConfirm(false)}
      />
      <Drawer open={drawer} onOpenChange={setDrawer} title="Example drawer">
        <p className="m-0 p-5">Drawer body.</p>
      </Drawer>
    </div>
  );
}
Component.displayName = "ComponentsPage";
