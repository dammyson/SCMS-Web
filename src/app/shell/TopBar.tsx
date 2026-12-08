import * as Menu from "@radix-ui/react-dropdown-menu";
import { Bell, ChevronDown, Clock, Menu as MenuIcon, Pause, Search } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Avatar } from "@/components/ui/Avatar";
import { Tooltip } from "@/components/ui/Tooltip";
import { cx } from "@/lib/format";
import { useCan, useSignOut, useTz, useUser } from "@/lib/session";
import { useNavCounts, usePublishing } from "@/lib/queries";
import { zoneAbbr, zoneOffset } from "@/lib/time";
import { useShell } from "./ShellContext";

export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

const menuItem =
  "flex min-h-[40px] cursor-pointer items-center rounded-input px-3 text-base text-ink outline-none data-[highlighted]:bg-surface-2 data-[highlighted]:outline data-[highlighted]:outline-[3px] data-[highlighted]:outline-teal-action";

export function PublishingControl({ compact }: { compact?: boolean }) {
  const pub = usePublishing().data;
  const canPause = useCan("publish.pause");
  const { openPause, openResume } = useShell();
  if (!pub) return null;
  if (pub.globalPaused)
    return (
      <div className="flex items-center gap-2">
        <span
          role="status"
          className="inline-flex h-9 items-center gap-2 rounded-full border border-danger-border bg-danger-bg px-3 text-md font-bold text-danger-ink"
        >
          <Pause size={14} fill="currentColor" aria-hidden="true" />
          {compact ? "Paused" : "Publishing paused globally"}
        </span>
        {canPause && (
          <button
            type="button"
            onClick={openResume}
            className="relative h-9 rounded-input border border-line-input bg-surface px-3 text-md font-semibold text-ink after:absolute after:-inset-1 after:content-[''] hover:bg-surface-2"
          >
            Resume…
          </button>
        )}
      </div>
    );
  return (
    <div className="flex items-center gap-2">
      <span
        role="status"
        className="inline-flex h-9 items-center gap-2 rounded-full bg-ok-bg px-3 text-md font-semibold text-ok-fg"
      >
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-ok-fg" />
        {compact ? "Live" : "Publishing live"}
      </span>
      {canPause && (
        <button
          type="button"
          onClick={openPause}
          className="relative inline-flex h-9 items-center gap-1.5 rounded-input border border-danger-outline bg-surface px-3 text-md font-semibold text-danger-fg after:absolute after:-inset-1 after:content-[''] hover:bg-danger-tint"
        >
          <Pause size={12} fill="currentColor" aria-hidden="true" />
          Pause all
        </button>
      )}
    </div>
  );
}

export function TimeZoneChip() {
  const tz = useTz();
  return (
    <Tooltip content={`All times shown in ${tz}`}>
      <span className="inline-flex h-9 items-center gap-1.5 rounded-input bg-chip px-2.5 text-sm font-semibold text-ink-2">
        <Clock size={14} aria-hidden="true" />
        {zoneAbbr(tz)} · {zoneOffset(tz)}
        <span className="sr-only">. All times shown in {tz}</span>
      </span>
    </Tooltip>
  );
}

export function BellLink({ dark }: { dark?: boolean }) {
  const n = useNavCounts().data?.notifications ?? 0;
  return (
    <Link
      to="/notifications"
      aria-label={n ? `Notifications, ${n} unread` : "Notifications"}
      className={cx(
        "relative flex h-11 w-11 items-center justify-center rounded-button",
        dark ? "text-white hover:bg-graphite-700" : "text-ink-2 hover:bg-surface-2",
      )}
    >
      <Bell size={20} strokeWidth={1.8} aria-hidden="true" />
      {n > 0 && (
        <span
          aria-hidden="true"
          className="tabular absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger-fg px-1 text-[10px] font-bold text-on-action"
        >
          {n > 99 ? "99+" : n}
        </span>
      )}
    </Link>
  );
}

export function TopBar({ showMenuButton }: { showMenuButton?: boolean }) {
  const user = useUser();
  const { openPalette, openNavDrawer } = useShell();
  const signOut = useSignOut();
  const navigate = useNavigate();
  return (
    <header className="sticky top-0 z-30 flex min-h-topbar flex-wrap items-center gap-3 border-b border-line bg-surface px-4 py-2.5 lg:px-8">
      {showMenuButton && (
        <button
          type="button"
          onClick={openNavDrawer}
          aria-label="Open navigation"
          className="flex h-11 w-11 items-center justify-center rounded-button text-ink-2 hover:bg-surface-2"
        >
          <MenuIcon size={22} aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        onClick={openPalette}
        aria-keyshortcuts={isMac ? "Meta+K" : "Control+K"}
        className="flex h-[42px] min-w-0 max-w-[480px] flex-[1_1_280px] items-center gap-2.5 rounded-button border border-line-input bg-surface-2 px-3 text-left text-base text-muted hover:border-line-strong"
      >
        <Search size={16} aria-hidden="true" />
        <span className="flex-1 truncate">
          Search stories, sources, posts…<span className="sr-only"> Opens the command palette.</span>
        </span>
        <span
          aria-hidden="true"
          className="rounded-[5px] border border-line-input bg-surface px-1.5 py-0.5 text-xs font-semibold text-ink-2 max-sm:hidden"
        >
          {isMac ? "⌘K" : "Ctrl K"}
        </span>
      </button>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <PublishingControl />
        <span className="max-md:hidden">
          <TimeZoneChip />
        </span>
        <BellLink />
        <Menu.Root>
          <Menu.Trigger className="flex h-11 items-center gap-2 rounded-button pl-1 pr-2 text-md font-semibold text-ink hover:bg-surface-2">
            <span className="sr-only">Account and settings, {user.displayName}</span>
            <Avatar name={user.displayName} size={32} />
            <ChevronDown size={14} aria-hidden="true" />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              align="end"
              sideOffset={6}
              className="z-50 min-w-[220px] rounded-card border border-line bg-surface p-1.5 shadow-drawer"
            >
              <Menu.Label className="px-3 pb-1.5 pt-1 text-sm text-muted">
                Signed in as <strong className="text-ink">{user.displayName}</strong>
              </Menu.Label>
              <Menu.Item className={menuItem} onSelect={() => navigate("/settings/profile")}>
                Settings
              </Menu.Item>
              <Menu.Item className={menuItem} onSelect={() => navigate("/notifications")}>
                Notifications
              </Menu.Item>
              <Menu.Item className={menuItem} onSelect={openPalette}>
                Keyboard shortcuts
              </Menu.Item>
              <Menu.Separator className="my-1 h-px bg-line" />
              <Menu.Item
                className={menuItem}
                onSelect={async () => {
                  await signOut();
                  navigate("/login");
                }}
              >
                Sign out
              </Menu.Item>
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      </div>
    </header>
  );
}
