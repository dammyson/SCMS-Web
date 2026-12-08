import * as RDialog from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Outlet, ScrollRestoration, useLocation, useMatches } from "react-router-dom";
import { OfflineBanner } from "@/components/ui/Alert";
import { CommandPalette } from "@/features/command-palette/CommandPalette";
import { PauseAllDialog, ResumeDialog } from "@/features/incident/PauseDialogs";
import { setCardBrand } from "@/features/templates/brand";
import { get } from "@/lib/api";
import type { Brand } from "@/lib/live/handlers/admin";
import { useIsDesktop, useIsWide } from "@/lib/useMedia";
import { useOnline } from "@/lib/useOnline";
import type { RouteHandle } from "./router";
import { MobileHeader } from "./shell/MobileHeader";
import { MobileTabBar } from "./shell/MobileTabBar";
import { ShellContext, type ShellApi } from "./shell/ShellContext";
import { Sidebar } from "./shell/Sidebar";
import { TopBar } from "./shell/TopBar";

const RAIL_KEY = "sm-nav-rail";

export function AppShell() {
  const matches = useMatches();
  const handle = (matches[matches.length - 1]?.handle ?? {}) as RouteHandle;
  const loc = useLocation();
  const desktop = useIsDesktop();
  const wide = useIsWide();
  const online = useOnline();
  const [userRail, setUserRail] = useState(() => localStorage.getItem(RAIL_KEY) === "1");
  const rail = !wide || userRail;
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const [pause, setPause] = useState(false);
  const [resume, setResume] = useState(false);

  useEffect(() => setDrawer(false), [loc.pathname]);

  // Cards everywhere (previews, Studio and the captured post image) are drawn in the saved brand.
  const brand = useQuery({ queryKey: ["brand"], queryFn: () => get<Brand>("/brand"), staleTime: 5 * 60_000 });
  useEffect(() => {
    if (brand.data) setCardBrand({ name: brand.data.name, colours: brand.data.colours ?? undefined });
  }, [brand.data]);

  useEffect(() => {
    document.title = handle.title ? `${handle.title} · Sports Media` : "Sports Media";
  }, [handle.title]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const api = useMemo<ShellApi>(
    () => ({
      openPalette: () => setPalette(true),
      openPause: () => setPause(true),
      openResume: () => setResume(true),
      openNavDrawer: () => setDrawer(true),
    }),
    [],
  );

  const toggleRail = () =>
    setUserRail((r) => {
      localStorage.setItem(RAIL_KEY, r ? "0" : "1");
      return !r;
    });

  return (
    <ShellContext.Provider value={api}>
      <a
        href="#main"
        className="sr-only z-[70] rounded-button bg-surface px-4 py-3 font-semibold focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <div className="flex min-h-dvh bg-canvas">
        {desktop && (
          <div className={`sticky top-0 h-dvh shrink-0 ${rail ? "w-rail" : "w-sidebar"}`}>
            <Sidebar active={handle.nav} rail={rail} onToggleRail={wide ? toggleRail : undefined} />
          </div>
        )}
        {!desktop && (
          <RDialog.Root open={drawer} onOpenChange={setDrawer}>
            <RDialog.Portal>
              <RDialog.Overlay className="fixed inset-0 z-40 bg-scrim" />
              <RDialog.Content className="fixed inset-y-0 left-0 z-50 w-[280px] max-w-[85vw] shadow-drawer">
                <RDialog.Title className="sr-only">Navigation</RDialog.Title>
                <RDialog.Description className="sr-only">All sections of Sports Media</RDialog.Description>
                <Sidebar active={handle.nav} inDrawer onNavigate={() => setDrawer(false)} />
              </RDialog.Content>
            </RDialog.Portal>
          </RDialog.Root>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          {!online && <OfflineBanner />}
          <MobileHeader />
          <div className="max-md:hidden">
            <TopBar showMenuButton={!desktop} />
          </div>
          <main
            id="main"
            tabIndex={-1}
            className="mx-auto w-full max-w-content flex-1 px-4 pb-24 pt-5 outline-none md:px-6 md:pb-10 lg:px-8 lg:pt-7"
          >
            <Outlet />
          </main>
        </div>
      </div>
      <MobileTabBar active={handle.nav} />
      <CommandPalette open={palette} onOpenChange={setPalette} />
      <PauseAllDialog open={pause} onOpenChange={setPause} />
      <ResumeDialog open={resume} onOpenChange={setResume} />
      <ScrollRestoration />
    </ShellContext.Provider>
  );
}
