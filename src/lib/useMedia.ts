import { useSyncExternalStore } from "react";

/** Subscribe to a media query. Matches Tailwind screens: md 768, lg 1025, 2xl 1281. */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const useIsDesktop = () => useMedia("(min-width: 1025px)"); // sidebar visible
export const useIsWide = () => useMedia("(min-width: 1281px)"); // full sidebar
export const useIsMobile = () => !useMedia("(min-width: 768px)");
