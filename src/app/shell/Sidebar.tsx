import { LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Avatar } from "@/components/ui/Avatar";
import { Tooltip } from "@/components/ui/Tooltip";
import { cx, ROLE_LABEL } from "@/lib/format";
import { useNavCounts } from "@/lib/queries";
import { useSignOut, useUser } from "@/lib/session";
import { NAV } from "./nav";

export function Logo({ compact, className }: { compact?: boolean; className?: string }) {
  return (
    <Link
      to="/"
      className={cx("flex items-center gap-2.5 text-white no-underline hover:text-white", className)}
      aria-label={compact ? "Sports Media home" : undefined}
    >
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-teal-brand"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <path d="M4 4h7v16H4z" className="fill-graphite-900" />
          <path d="M14 4h6v7h-6z" className="fill-gfx-white" />
        </svg>
      </span>
      {!compact && (
        <span className="font-display text-[17px] font-extrabold tracking-[-0.01em]">Sports Media</span>
      )}
    </Link>
  );
}

/**
 * Primary navigation. `rail` = 72 px icon rail (1025–1280 or user-collapsed);
 * `onNavigate` closes the drawer on small screens.
 */
export function Sidebar({
  active,
  rail,
  onToggleRail,
  onNavigate,
  inDrawer,
}: {
  active?: string;
  rail?: boolean;
  onToggleRail?: () => void;
  onNavigate?: () => void;
  inDrawer?: boolean;
}) {
  const counts = useNavCounts().data;
  const user = useUser();
  const signOut = useSignOut();
  const navigate = useNavigate();

  return (
    <nav
      aria-label="Primary"
      className={cx(
        "flex h-full flex-col gap-[18px] overflow-y-auto bg-graphite-900 pb-5 pt-[18px] text-base text-nav-text",
        rail ? "px-3" : "px-3",
      )}
    >
      <div className={cx("flex items-center", rail ? "flex-col gap-3" : "justify-between px-2")}>
        <Logo compact={rail} />
        {onToggleRail && !inDrawer && (
          <button
            type="button"
            onClick={onToggleRail}
            aria-label={rail ? "Expand navigation" : "Collapse navigation"}
            aria-expanded={!rail}
            className="relative flex h-9 w-9 items-center justify-center rounded-input text-muted-dark after:absolute after:-inset-1 after:content-[''] hover:bg-graphite-700 hover:text-white"
          >
            {rail ? (
              <PanelLeftOpen size={18} aria-hidden="true" />
            ) : (
              <PanelLeftClose size={18} aria-hidden="true" />
            )}
          </button>
        )}
      </div>
      {NAV.map((g) => (
        <div key={g.name} className="flex flex-col gap-0.5">
          {rail ? (
            <span className="sr-only">{g.name}</span>
          ) : (
            <span className="px-2.5 pb-1.5 text-xs font-semibold uppercase tracking-[0.09em] text-nav-label">
              {g.name}
            </span>
          )}
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {g.items.map((it) => {
              const current = it.key === active;
              const count = it.count ? counts?.[it.count] : undefined;
              const Icon = it.icon;
              const link = (
                <Link
                  to={it.to}
                  onClick={onNavigate}
                  aria-current={current ? "page" : undefined}
                  className={cx(
                    "relative flex h-9 items-center gap-2.5 rounded-input px-2.5 no-underline after:absolute after:-inset-y-[2px] after:inset-x-0 after:content-['']",
                    rail && "justify-center px-0",
                    current
                      ? "bg-graphite-700 font-semibold text-white hover:text-white"
                      : "font-medium text-nav-fg hover:bg-graphite-800 hover:text-white",
                  )}
                >
                  <Icon size={18} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                  <span className={rail ? "sr-only" : "flex-1 truncate"}>{it.label}</span>
                  {!!count && (
                    <span
                      className={cx(
                        "tabular flex h-5 min-w-[22px] items-center justify-center rounded-full bg-graphite-700 px-1.5 text-xs font-bold text-white",
                        rail && "absolute -right-1 -top-1 h-4 min-w-4 px-1 text-[10px]",
                        current && "bg-graphite-800",
                      )}
                    >
                      <span className="sr-only">, </span>
                      {count}
                    </span>
                  )}
                </Link>
              );
              return (
                <li key={it.key}>
                  {rail ? (
                    <Tooltip content={it.label} side="right">
                      {link}
                    </Tooltip>
                  ) : (
                    link
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <div
        className={cx(
          "mt-auto flex items-center gap-2.5 border-t border-graphite-700 pt-3",
          rail ? "flex-col px-0" : "px-2.5",
        )}
      >
        <Avatar name={user.displayName} size={32} />
        {!rail && (
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-semibold text-white">{user.displayName}</span>
            <span className="truncate text-sm text-muted-dark">{ROLE_LABEL[user.role]}</span>
          </span>
        )}
        <button
          type="button"
          aria-label="Sign out"
          onClick={async () => {
            await signOut();
            navigate("/login");
          }}
          className={cx(
            "relative flex h-9 w-9 items-center justify-center rounded-input text-muted-dark after:absolute after:-inset-1 after:content-[''] hover:bg-graphite-700 hover:text-white",
            !rail && "ml-auto",
          )}
        >
          <LogOut size={18} strokeWidth={1.9} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
