import { Menu as MenuIcon, Pause, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { cx } from "@/lib/format";
import { usePublishing } from "@/lib/queries";
import { useCan } from "@/lib/session";
import { useShell } from "./ShellContext";
import { BellLink } from "./TopBar";

/** Dark mobile header (< 768 px), per shots 10–12. Pages may continue the dark band below it. */
export function MobileHeader() {
  const { openNavDrawer, openPalette, openPause, openResume } = useShell();
  const pub = usePublishing().data;
  const canPause = useCan("publish.pause");
  const paused = !!pub?.globalPaused;
  const pill = (
    <>
      {paused ? (
        <Pause size={11} fill="currentColor" aria-hidden="true" />
      ) : (
        <span aria-hidden="true" className="h-[7px] w-[7px] rounded-full bg-on-dark-ok-fg" />
      )}
      <span aria-hidden="true">{paused ? "Paused" : "Live"}</span>
      <span className="sr-only">{paused ? "Publishing paused" : "Publishing live"}</span>
    </>
  );
  const pillCls = cx(
    "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-sm font-semibold",
    paused ? "bg-danger-fg text-on-action" : "bg-on-dark-ok-bg text-on-dark-ok-fg",
  );
  return (
    <header className="sticky top-0 z-30 flex items-center gap-1 bg-graphite-900 px-2 py-2 text-white md:hidden">
      <button
        type="button"
        onClick={openNavDrawer}
        aria-label="Open navigation"
        className="flex h-11 w-11 items-center justify-center rounded-button hover:bg-graphite-700"
      >
        <MenuIcon size={22} aria-hidden="true" />
      </button>
      <Link
        to="/"
        className="flex items-center gap-2 whitespace-nowrap font-display text-h3 font-extrabold text-white no-underline hover:text-white"
      >
        <span
          aria-hidden="true"
          className="flex h-7 w-7 items-center justify-center rounded-input bg-teal-brand"
        >
          <svg width="16" height="16" viewBox="0 0 24 24">
            <path d="M4 4h7v16H4z" className="fill-graphite-900" />
            <path d="M14 4h6v7h-6z" className="fill-gfx-white" />
          </svg>
        </span>
        <span className="max-[359px]:sr-only">Sports Media</span>
      </Link>
      <span className="ml-auto" />
      {pub &&
        (canPause ? (
          <button
            type="button"
            onClick={paused ? openResume : openPause}
            className={cx(
              pillCls,
              "relative after:absolute after:-inset-y-2.5 after:inset-x-0 after:content-['']",
            )}
          >
            {pill}
            <span className="sr-only">{paused ? ". Resume publishing…" : ". Pause all publishing…"}</span>
          </button>
        ) : (
          <span role="status" className={pillCls}>
            {pill}
          </span>
        ))}
      <button
        type="button"
        onClick={openPalette}
        aria-label="Search"
        className="flex h-11 w-11 items-center justify-center rounded-button hover:bg-graphite-700"
      >
        <Search size={20} aria-hidden="true" />
      </button>
      <BellLink dark />
    </header>
  );
}
