import * as RDialog from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import { Command } from "cmdk";
import { ArrowRight, FileText, Pause, Plus, Search, Send, User, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useShell } from "@/app/shell/ShellContext";
import { statusMeta } from "@/components/ui/StatusBadge";
import { get } from "@/lib/api";
import { CATEGORY_LABEL, cx, PLATFORM_LABEL } from "@/lib/format";
import { useNavCounts, usePublishing } from "@/lib/queries";
import { useCan } from "@/lib/session";
import type { Category, Platform, Role } from "@/types/domain";

interface SearchResp {
  stories: Array<{ id: string; title: string; status: string; category: Category; assignee?: string }>;
  posts: Array<{ id: string; title: string; status: string; targets: Platform[]; draftId: string }>;
  people: Array<{ id: string; name: string; role: Role; desk?: string }>;
}

interface Item {
  id: string;
  group: "Stories" | "Posts" | "People" | "Commands";
  label: string;
  meta?: string;
  keys?: string;
  icon: LucideIcon;
  href?: string;
  run?: () => void;
  /** Extra words cmdk can match commands on. */
  keywords?: string[];
}

/** Approval request status → the reviewer-facing label used across the app. */
const POST_STATUS: Record<string, string> = {
  pending: "In review",
  approved: "Approved",
  changes_requested: "Changes requested",
  rejected: "Rejected",
};

const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  approver: "Approver",
  editor: "Editor",
  analyst: "Analyst",
};

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Global ⌘K palette (spec §15): server search for stories/posts/people plus local commands; ">" limits to commands. */
export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const navigate = useNavigate();
  const shell = useShell();
  const canCompose = useCan("content.edit");
  const canPause = useCan("publish.pause");
  const counts = useNavCounts().data;
  const paused = usePublishing().data?.globalPaused;
  const [raw, setRaw] = useState("");
  const commandsOnly = raw.trimStart().startsWith(">");
  const term = (commandsOnly ? raw.trimStart().slice(1) : raw).trim();
  const debounced = useDebounced(term, 150);
  const search = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => get<SearchResp>(`/search?q=${encodeURIComponent(debounced)}`),
    enabled: open && !commandsOnly && debounced.length > 0,
    staleTime: 10_000,
  });

  useEffect(() => {
    if (!open) setRaw("");
  }, [open]);

  const commands = useMemo<Item[]>(() => {
    const go = (label: string, href: string, keys: string, meta?: string): Item => ({
      id: `go-${href}`,
      group: "Commands",
      label: `Go to ${label}`,
      meta,
      keys,
      icon: ArrowRight,
      href,
      keywords: [label],
    });
    const list: Item[] = [];
    if (canCompose)
      list.push({
        id: "compose",
        group: "Commands",
        label: "Compose a new post",
        meta: "Opens Content Studio",
        keys: "C",
        icon: Plus,
        href: "/studio/new",
        keywords: ["new", "draft", "write"],
      });
    list.push(
      go("Approvals", "/approvals", "G A", counts ? `${counts.approvals} waiting` : undefined),
      go("Publish Queue", "/queue", "G Q", counts?.queue ? `${counts.queue} need attention` : undefined),
      go("Live News", "/news", "G N", counts ? `${counts.news} new items` : undefined),
      go("Stories", "/stories", "G S"),
      go("Calendar", "/calendar", "G C"),
      go("Social Accounts", "/accounts", ""),
      go("Sources", "/sources", ""),
      go(
        "Notifications",
        "/notifications",
        "",
        counts?.notifications ? `${counts.notifications} unread` : undefined,
      ),
      go("Settings", "/settings/profile", ""),
    );
    if (canPause && !paused)
      list.push({
        id: "pause",
        group: "Commands",
        label: "Pause all publishing…",
        meta: "Emergency stop · asks you to confirm",
        icon: Pause,
        run: () => shell.openPause(),
        keywords: ["stop", "incident", "emergency"],
      });
    if (canPause && paused)
      list.push({
        id: "resume",
        group: "Commands",
        label: "Resume publishing…",
        meta: "Publishing is paused globally",
        icon: Pause,
        run: () => shell.openResume(),
        keywords: ["unpause", "incident"],
      });
    return list;
  }, [canCompose, canPause, paused, counts, shell]);

  const results = useMemo<Item[]>(() => {
    if (commandsOnly || !term || !search.data) return [];
    const d = search.data;
    return [
      ...d.stories.map<Item>((s) => ({
        id: `s-${s.id}`,
        group: "Stories",
        label: s.title,
        meta: [statusMeta("story", s.status).label, CATEGORY_LABEL[s.category], s.assignee]
          .filter(Boolean)
          .join(" · "),
        icon: FileText,
        href: `/stories/${s.id}`,
      })),
      ...d.posts.map<Item>((p) => ({
        id: `p-${p.id}`,
        group: "Posts",
        label: p.title,
        meta: [
          POST_STATUS[p.status] ?? statusMeta("draft", p.status).label,
          p.targets.map((t) => PLATFORM_LABEL[t]).join(", "),
        ].join(" · "),
        icon: Send,
        href: `/approvals/${p.id}`,
      })),
      ...d.people.map<Item>((u) => ({
        id: `u-${u.id}`,
        group: "People",
        label: u.name,
        meta: [ROLE_LABEL[u.role], u.desk].filter(Boolean).join(" · "),
        icon: User,
      })),
    ];
  }, [commandsOnly, term, search.data]);

  // Commands are filtered locally; server results are already filtered.
  const cmdMatches = commands.filter(
    (c) =>
      !term || [c.label, ...(c.keywords ?? [])].some((w) => w.toLowerCase().includes(term.toLowerCase())),
  );
  // While searching, matching commands come first; with none, keep the two most-used as suggestions (shot 25).
  const visibleCommands =
    term && !commandsOnly
      ? (cmdMatches.length
          ? cmdMatches
          : commands.filter((c) => c.id === "compose" || c.id === "go-/approvals")
        ).slice(0, 4)
      : cmdMatches;
  const all = [...results, ...visibleCommands];
  const groups = (["Stories", "Posts", "People", "Commands"] as const)
    .map((g) => [g, all.filter((i) => i.group === g)] as const)
    .filter(([, l]) => l.length);
  const [selected, setSelected] = useState("");
  useEffect(() => setSelected(all[0]?.id ?? ""), [all[0]?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (item: Item, newTab: boolean) => {
    if (item.href && newTab) {
      window.open(item.href, "_blank", "noopener");
      return;
    }
    onOpenChange(false);
    if (item.run) item.run();
    else if (item.href) navigate(item.href);
  };

  const loading =
    !commandsOnly && term.length > 0 && (term !== debounced || search.isFetching) && !search.data;

  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-50 bg-scrim" />
        <RDialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-[110px] z-50 flex max-h-[calc(100dvh-126px)] w-[calc(100%-32px)] max-w-[640px] -translate-x-1/2 flex-col overflow-hidden rounded-[18px] bg-surface shadow-palette max-sm:top-4 max-sm:max-h-[calc(100dvh-32px)]"
        >
          <RDialog.Title className="sr-only">Search and commands</RDialog.Title>
          <Command
            label="Search and commands"
            shouldFilter={false}
            loop
            value={selected}
            onValueChange={setSelected}
            className="flex min-h-0 flex-col"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                const item = all.find((i) => i.id === selected);
                if (item) {
                  e.preventDefault();
                  choose(item, true);
                }
              }
            }}
          >
            <div className="flex h-16 flex-none items-center gap-3 border-b border-line-soft px-[18px]">
              <Search size={20} strokeWidth={2} aria-hidden="true" className="flex-none text-muted" />
              <Command.Input
                value={raw}
                onValueChange={setRaw}
                placeholder="Search stories, posts, people… or type > for commands"
                className="min-w-0 flex-1 border-0 bg-transparent text-[17px] font-medium text-ink outline-none placeholder:text-muted focus-visible:outline-none"
              />
              <RDialog.Close className="flex-none rounded-[6px] border border-line px-[7px] py-[3px] text-[11px] font-semibold text-muted">
                Esc<span className="sr-only"> — close</span>
              </RDialog.Close>
            </div>
            <div className="flex max-h-[440px] min-h-0 flex-col overflow-auto p-2">
              <div role="status" aria-live="polite" className="sr-only">
                {loading ? "Searching…" : term ? `${all.length} result${all.length === 1 ? "" : "s"}` : ""}
              </div>
              {loading && results.length === 0 && (
                <p className="m-0 px-2.5 py-2 text-sm text-muted">Searching…</p>
              )}
              {!loading && all.length === 0 && (
                <p className="m-0 p-7 text-center text-muted">
                  No matches for “{term}”. Try a team, source or command.
                </p>
              )}
              {search.isError && (
                <p className="m-0 px-2.5 py-2 text-sm text-danger-fg">
                  Search is unavailable right now. Commands still work.
                </p>
              )}
              <Command.List className={cx(all.length === 0 && "hidden")}>
                {groups.map(([g, list]) => (
                  <Command.Group
                    key={g}
                    heading={g}
                    className="pb-1.5 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.08em] [&_[cmdk-group-heading]]:text-muted [&_[cmdk-group-items]]:flex [&_[cmdk-group-items]]:flex-col [&_[cmdk-group-items]]:gap-0.5"
                  >
                    {list.map((i) => (
                      <Command.Item
                        key={i.id}
                        value={i.id}
                        disabled={!i.href && !i.run}
                        onSelect={() => choose(i, false)}
                        className="group flex min-h-12 cursor-pointer items-center gap-3 rounded-[10px] px-2.5 py-1 text-ink data-[disabled=true]:cursor-default data-[selected=true]:bg-teal-tint"
                      >
                        <span
                          aria-hidden="true"
                          className={cx(
                            "flex h-[30px] w-[30px] flex-none items-center justify-center rounded-[8px] bg-chip text-ink-2",
                            "group-data-[selected=true]:bg-teal-action group-data-[selected=true]:text-on-action",
                          )}
                        >
                          <i.icon size={16} strokeWidth={2} />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate font-semibold">{i.label}</span>
                          {i.meta && <span className="truncate text-sm text-muted">{i.meta}</span>}
                        </span>
                        {i.keys && (
                          <kbd
                            aria-hidden="true"
                            className="flex-none font-sans text-[11px] font-semibold tracking-[0.1em] text-muted"
                          >
                            {i.keys}
                          </kbd>
                        )}
                      </Command.Item>
                    ))}
                  </Command.Group>
                ))}
              </Command.List>
            </div>
            <div
              aria-hidden="true"
              className="flex flex-none flex-wrap gap-4 border-t border-line-soft bg-surface-2 px-[18px] py-2.5 text-sm text-muted max-sm:hidden"
            >
              <span>↑ ↓ to move</span>
              <span>↵ to open</span>
              <span>⌘ ↵ open in new tab</span>
              <span className="ml-auto">Type “&gt;” for commands only</span>
            </div>
          </Command>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}
