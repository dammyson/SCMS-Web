import { Link } from "react-router-dom";
import { cx } from "@/lib/format";
import { useNavCounts } from "@/lib/queries";
import { MOBILE_TABS } from "./nav";

export function MobileTabBar({ active }: { active?: string }) {
  const counts = useNavCounts().data;
  return (
    <nav
      aria-label="Main sections"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="m-0 grid list-none grid-cols-4 p-0">
        {MOBILE_TABS.map((t) => {
          const Icon = t.icon;
          const n = t.count ? counts?.[t.count] : undefined;
          const current = t.key === active;
          return (
            <li key={t.key}>
              <Link
                to={t.to}
                aria-current={current ? "page" : undefined}
                className={cx(
                  "relative flex h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold no-underline",
                  current ? "text-teal-action" : "text-ink-2 hover:text-ink",
                )}
              >
                <Icon size={22} strokeWidth={current ? 2 : 1.8} aria-hidden="true" />
                {t.label}
                {!!n && (
                  <span className="tabular absolute left-1/2 top-1.5 ml-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger-fg px-1 text-[10px] font-bold text-on-action">
                    <span className="sr-only">, </span>
                    {n}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
