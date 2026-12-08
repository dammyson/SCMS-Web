import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Alert, ErrorState } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, Input, Select } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { Tabs, TabsContent, TabsList } from "@/components/ui/Tabs";
import { Tag } from "@/components/ui/Tag";
import { useToast } from "@/components/ui/Toast";
import { errorMessage, get, patch, post } from "@/lib/api";
import type { Catalog, CatalogLeague, CatalogPlayer, CatalogTeam } from "@/lib/live/handlers/admin";

const KEY = ["catalog"] as const;
type Kind = "leagues" | "teams" | "players";
type Entry = CatalogLeague | CatalogTeam | CatalogPlayer;

const TITLE: Record<Kind, string> = { leagues: "Leagues", teams: "Teams", players: "Players" };
const NOUN: Record<Kind, string> = { leagues: "league", teams: "team", players: "player" };
const SHOW = 200;

const ALIAS_HINT =
  "Other names the feeds use (separate with commas). Stories are matched to this entry when any of them appears.";

const parseAliases = (s: string) =>
  s
    .split(",")
    .map((a) => a.trim())
    .filter(Boolean);

function matches(e: Entry, term: string) {
  const t = term.trim().toLowerCase();
  return !t || e.name.toLowerCase().includes(t) || e.aliases.some((a) => a.toLowerCase().includes(t));
}

function Aliases({ list }: { list: string[] }) {
  if (!list.length) return <span className="text-muted">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {list.slice(0, 6).map((a) => (
        <Tag key={a}>{a}</Tag>
      ))}
      {list.length > 6 && <span className="text-sm text-muted">+{list.length - 6} more</span>}
    </span>
  );
}

interface EditState {
  kind: Kind;
  entry: Entry | null;
}

function EditDialog({
  state,
  sportId,
  catalog,
  onClose,
}: {
  state: EditState;
  sportId: string;
  catalog: Catalog;
  onClose: () => void;
}) {
  const { kind, entry } = state;
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState(entry?.name ?? "");
  const [aliases, setAliases] = useState(entry?.aliases.join(", ") ?? "");
  const [shortName, setShortName] = useState((entry as CatalogTeam | null)?.shortName ?? "");
  const [leagueId, setLeagueId] = useState((entry as CatalogTeam | null)?.leagueId ?? "");
  const [teamId, setTeamId] = useState((entry as CatalogPlayer | null)?.teamId ?? "");
  const [touched, setTouched] = useState(false);

  const leagues = catalog.leagues.filter((l) => l.sportId === sportId);
  const teams = catalog.teams.filter((t) => t.sportId === sportId);

  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = { name, aliases: parseAliases(aliases) };
      if (kind === "teams") Object.assign(body, { shortName, leagueId });
      if (kind === "players") body.teamId = teamId;
      return entry
        ? patch<Entry>(`/catalog/${kind}/${entry.id}`, body)
        : post<Entry>(`/catalog/${kind}`, { ...body, sportId });
    },
    onSuccess: async (e) => {
      await qc.invalidateQueries({ queryKey: KEY });
      toast({ title: entry ? `${e.name} saved` : `${e.name} added` });
      onClose();
    },
  });

  const nameError = touched && !name.trim() ? "Enter a name." : undefined;

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={entry ? `Edit ${entry.name}` : `Add a ${NOUN[kind]}`}
      width={560}
      footer={
        <>
          <DialogClose asChild>
            <Button>Cancel</Button>
          </DialogClose>
          <Button
            variant="primary"
            loading={save.isPending}
            onClick={() => {
              setTouched(true);
              if (name.trim()) save.mutate();
            }}
          >
            {entry ? "Save" : `Add ${NOUN[kind]}`}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {save.error && (
          <Alert tone="danger" live="alert">
            {errorMessage(save.error)}
          </Alert>
        )}
        <Field label="Name" required error={nameError}>
          {(c) => (
            <Input {...c} value={name} maxLength={128} autoFocus onChange={(e) => setName(e.target.value)} />
          )}
        </Field>
        {kind === "teams" && (
          <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
            <Field label="League">
              {(c) => (
                <Select {...c} value={leagueId} onChange={(e) => setLeagueId(e.target.value)}>
                  <option value="">No league</option>
                  {leagues.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Short name" hint="e.g. NCY">
              {(c) => (
                <Input
                  {...c}
                  value={shortName}
                  maxLength={32}
                  onChange={(e) => setShortName(e.target.value)}
                />
              )}
            </Field>
          </div>
        )}
        {kind === "players" && (
          <Field label="Team">
            {(c) => (
              <Select {...c} value={teamId} onChange={(e) => setTeamId(e.target.value)}>
                <option value="">No team</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="Also known as" hint={ALIAS_HINT}>
          {(c) => (
            <Input
              {...c}
              value={aliases}
              placeholder={kind === "players" ? "Mensah, A. Mensah" : "North City FC, NCFC"}
              onChange={(e) => setAliases(e.target.value)}
            />
          )}
        </Field>
      </div>
    </Dialog>
  );
}

export function Component() {
  const q = useQuery({ queryKey: KEY, queryFn: () => get<Catalog>("/catalog") });
  const [sport, setSport] = useState<string>("");
  const [tab, setTab] = useState<Kind>("leagues");
  const [term, setTerm] = useState("");
  const [editing, setEditing] = useState<EditState | null>(null);

  const data = q.data;
  // Start on the sport with the most entries (the list is alphabetical, so Basketball would come first).
  const busiest = data?.sports
    .map((sp) => ({
      id: sp.id,
      n: [...data.leagues, ...data.teams, ...data.players].filter((e) => e.sportId === sp.id).length,
    }))
    .sort((a, b) => b.n - a.n)[0]?.id;
  const sportId = sport || busiest || "";
  const lists = useMemo(() => {
    if (!data) return null;
    const inSport = <T extends Entry>(l: T[]) => l.filter((e) => e.sportId === sportId);
    return { leagues: inSport(data.leagues), teams: inSport(data.teams), players: inSport(data.players) };
  }, [data, sportId]);

  if (q.isPending) return <SkeletonCard lines={6} />;
  if (q.isError || !data || !lists) return <ErrorState onRetry={() => void q.refetch()} />;

  const leagueName = new Map(data.leagues.map((l) => [l.id, l.name]));
  const teamName = new Map(data.teams.map((t) => [t.id, t.name]));
  const canEdit = data.canEdit;

  const columns: Record<Kind, string[]> = {
    leagues: ["Name", "Also known as"],
    teams: ["Name", "League", "Also known as"],
    players: ["Name", "Team", "Also known as"],
  };

  const table = (kind: Kind) => {
    const all = lists[kind] as Entry[];
    const rows = all.filter((e) => matches(e, term));
    if (!all.length)
      return (
        <EmptyState
          title={`No ${kind} yet`}
          action={
            canEdit && (
              <Button variant="primary" onClick={() => setEditing({ kind, entry: null })}>
                Add a {NOUN[kind]}
              </Button>
            )
          }
        >
          Add {kind} so incoming stories are tagged with them.
        </EmptyState>
      );
    if (!rows.length) return <EmptyState title="Nothing matches">Try another name or alias.</EmptyState>;
    return (
      <>
        <div className="overflow-x-auto rounded-panel border border-line bg-surface">
          <table className="w-full min-w-[560px] border-collapse text-base">
            <caption className="sr-only">{kind}</caption>
            <thead>
              <tr className="text-left text-sm uppercase tracking-[0.06em] text-muted">
                {columns[kind].map((h) => (
                  <th key={h} scope="col" className="px-4 py-3 font-semibold">
                    {h}
                  </th>
                ))}
                {canEdit && (
                  <th scope="col" className="px-4 py-3 text-right font-semibold">
                    <span className="sr-only">Actions</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, SHOW).map((e) => (
                <tr key={e.id} className="border-t border-line align-top">
                  <th scope="row" className="px-4 py-3 text-left font-semibold">
                    {e.name}
                    {kind === "teams" && (e as CatalogTeam).shortName && (
                      <span className="ml-2 text-sm font-medium text-muted">
                        {(e as CatalogTeam).shortName}
                      </span>
                    )}
                  </th>
                  {kind === "teams" && (
                    <td className="px-4 py-3">
                      {leagueName.get((e as CatalogTeam).leagueId ?? "") ?? (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                  )}
                  {kind === "players" && (
                    <td className="px-4 py-3">
                      {teamName.get((e as CatalogPlayer).teamId ?? "") ?? (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <Aliases list={e.aliases} />
                  </td>
                  {canEdit && (
                    <td className="px-4 py-2 text-right">
                      <Button
                        size={36}
                        variant="ghost"
                        icon={<Pencil size={14} aria-hidden="true" />}
                        aria-label={`Edit ${e.name}`}
                        onClick={() => setEditing({ kind, entry: e })}
                      >
                        Edit
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length > SHOW && (
          <p className="text-md text-muted">
            Showing {SHOW} of {rows.length}. Search to find the rest.
          </p>
        )}
      </>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Sports & Leagues"
        subtitle="The competitions, teams and players stories are tagged with"
        actions={
          canEdit && (
            <Button
              variant="primary"
              size={50}
              className="text-base font-semibold"
              icon={<Plus size={16} aria-hidden="true" />}
              disabled={!sportId}
              onClick={() => setEditing({ kind: tab, entry: null })}
            >
              Add {NOUN[tab]}
            </Button>
          )
        }
      />
      {!canEdit && (
        <Alert tone="info" live="none">
          Only Owners can add or rename entries. Ask one if a team or player is missing.
        </Alert>
      )}
      {!data.sports.length ? (
        <EmptyState title="No sports set up">The server's seed data adds sports; none were found.</EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            {data.sports.length > 1 && (
              <Field label="Sport" className="w-56">
                {(c) => (
                  <Select {...c} value={sportId} onChange={(e) => setSport(e.target.value)}>
                    {data.sports.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
            <Field label="Search" className="w-full max-w-sm">
              {(c) => (
                <div className="relative">
                  <Search
                    size={16}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                  />
                  <Input
                    {...c}
                    type="search"
                    value={term}
                    placeholder="Name or alias"
                    className="pl-9"
                    onChange={(e) => setTerm(e.target.value)}
                  />
                </div>
              )}
            </Field>
          </div>
          <Tabs value={tab} onValueChange={(v) => setTab(v as Kind)}>
            <TabsList
              label="Catalog"
              items={(["leagues", "teams", "players"] as Kind[]).map((k) => ({
                value: k,
                label: (
                  <span>
                    {TITLE[k]} <span className="tabular text-muted">{lists[k].length}</span>
                  </span>
                ),
              }))}
            />
            {(["leagues", "teams", "players"] as Kind[]).map((k) => (
              <TabsContent key={k} value={k} className="flex flex-col gap-3 pt-4">
                {table(k)}
              </TabsContent>
            ))}
          </Tabs>
        </>
      )}
      {editing && (
        <EditDialog
          key={editing.entry?.id ?? `new-${editing.kind}`}
          state={editing}
          sportId={sportId}
          catalog={data}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
