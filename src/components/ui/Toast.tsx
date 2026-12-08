import * as RToast from "@radix-ui/react-toast";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { cx } from "@/lib/format";

export type ToastTone = "ok" | "error" | "info";
export interface ToastInput {
  title: string;
  body?: string;
  tone?: ToastTone;
  action?: { label: string; onClick: () => void };
}
interface ToastItem extends ToastInput {
  id: number;
}

const Ctx = createContext<(t: ToastInput) => void>(() => undefined);
export const useToast = () => useContext(Ctx);

let seq = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((t: ToastInput) => setItems((xs) => [...xs.slice(-2), { ...t, id: ++seq }]), []);
  const value = useMemo(() => push, [push]);
  return (
    <Ctx.Provider value={value}>
      <RToast.Provider swipeDirection="right" duration={6000} label="Notification">
        {children}
        {items.map((t) => (
          <RToast.Root
            key={t.id}
            type={t.tone === "error" ? "foreground" : "background"}
            onOpenChange={(o) => !o && setItems((xs) => xs.filter((x) => x.id !== t.id))}
            className={cx(
              "flex w-[360px] max-w-[calc(100vw-32px)] items-start gap-3 rounded-card bg-graphite-900 px-4 py-3.5 text-white shadow-dialog",
            )}
          >
            <span className="mt-px shrink-0" aria-hidden="true">
              {t.tone === "error" ? (
                <AlertTriangle size={18} className="text-on-dark-warn-fg" />
              ) : t.tone === "info" ? (
                <Info size={18} />
              ) : (
                <CheckCircle2 size={18} className="text-on-dark-ok-fg" />
              )}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <RToast.Title className="text-base font-semibold">{t.title}</RToast.Title>
              {t.body && <RToast.Description className="text-md text-nav-text">{t.body}</RToast.Description>}
              {t.action && (
                <RToast.Action altText={t.action.label} asChild>
                  <button
                    type="button"
                    onClick={t.action.onClick}
                    className="mt-1 self-start text-md font-semibold text-teal-brand underline"
                  >
                    {t.action.label}
                  </button>
                </RToast.Action>
              )}
            </div>
            <RToast.Close
              aria-label="Dismiss"
              className="relative flex h-7 w-7 items-center justify-center rounded-input text-nav-text after:absolute after:-inset-2 after:content-[''] hover:text-white"
            >
              <X size={16} aria-hidden="true" />
            </RToast.Close>
          </RToast.Root>
        ))}
        <RToast.Viewport className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 outline-none max-md:bottom-20 max-md:left-4 max-md:right-4 max-md:items-center" />
      </RToast.Provider>
    </Ctx.Provider>
  );
}
