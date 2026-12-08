import type { ReactNode } from "react";

/** Dark band that continues the mobile header (title + filter chips), shown < 768 px only. */
export function MobileBand({ children }: { children: ReactNode }) {
  return (
    <div className="-mx-4 -mt-5 mb-3 flex flex-col gap-3 bg-graphite-900 px-4 pb-3 text-white md:hidden">
      {children}
    </div>
  );
}
