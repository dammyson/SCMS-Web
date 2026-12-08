import * as RDialog from "@radix-ui/react-dialog";
import * as RAlert from "@radix-ui/react-alert-dialog";
import { X } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { cx } from "@/lib/format";
import { Button, type ButtonVariant } from "./Button";
import { Checkbox } from "./Checkbox";

const overlay = "fixed inset-0 z-40 bg-scrim data-[state=open]:animate-in";

/** Modal dialog (focus-trapped, Esc closes, focus returns to trigger). */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  width = 560,
  trigger,
}: {
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  width?: number;
  trigger?: ReactNode;
}) {
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <RDialog.Trigger asChild>{trigger}</RDialog.Trigger>}
      <RDialog.Portal>
        <RDialog.Overlay className={overlay} />
        <RDialog.Content
          className="fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-sheet bg-surface shadow-dialog"
          style={{ maxWidth: width }}
          aria-describedby={description ? undefined : undefined}
        >
          <div className="flex items-start justify-between gap-3 px-6 pb-2 pt-6">
            <div className="flex flex-col gap-1.5">
              <RDialog.Title className="m-0 font-display text-h2-lg font-extrabold">{title}</RDialog.Title>
              {description ? (
                <RDialog.Description className="m-0 text-base leading-normal text-ink-2">
                  {description}
                </RDialog.Description>
              ) : (
                <RDialog.Description className="sr-only">Dialog</RDialog.Description>
              )}
            </div>
            <RDialog.Close asChild>
              <button
                type="button"
                aria-label="Close"
                className="relative -mr-2 -mt-1 flex h-9 w-9 items-center justify-center rounded-input text-ink-2 after:absolute after:-inset-1 after:content-[''] hover:bg-surface-2"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </RDialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-3">{children}</div>
          {footer && (
            <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>
          )}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export const DialogClose = RDialog.Close;

/** Side drawer (right; full screen on mobile). */
export function Drawer({
  open,
  onOpenChange,
  title,
  children,
  footer,
  width = 520,
  side = "right",
  hideTitle,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
  side?: "right" | "left";
  hideTitle?: boolean;
}) {
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className={overlay} />
        <RDialog.Content
          className={cx(
            "fixed inset-y-0 z-50 flex w-full flex-col bg-surface shadow-drawer",
            side === "right" ? "right-0" : "left-0",
          )}
          style={{ maxWidth: width }}
        >
          <div
            className={cx(
              "flex items-center justify-between gap-3 border-b border-line px-5 py-4",
              hideTitle && "sr-only",
            )}
          >
            <RDialog.Title className="m-0 font-display text-h2 font-extrabold">{title}</RDialog.Title>
            <RDialog.Description className="sr-only">Panel</RDialog.Description>
            <RDialog.Close asChild>
              <button
                type="button"
                aria-label="Close panel"
                className="relative flex h-9 w-9 items-center justify-center rounded-input text-ink-2 after:absolute after:-inset-1 after:content-[''] hover:bg-surface-2"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </RDialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto">{children}</div>
          {footer && (
            <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-4">{footer}</div>
          )}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

/**
 * Destructive confirmation. Always lists consequences. Optional type-to-confirm word
 * (Pause-all requires "PAUSE") and acknowledgement checkbox.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  consequences,
  confirmLabel,
  confirmVariant = "danger",
  cancelLabel = "Keep it",
  onConfirm,
  typeToConfirm,
  acknowledge,
  pending,
  error,
  confirmDisabled,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  consequences?: ReactNode[];
  confirmLabel: string;
  confirmVariant?: ButtonVariant;
  cancelLabel?: string;
  onConfirm: () => void;
  typeToConfirm?: string;
  acknowledge?: string;
  pending?: boolean;
  error?: ReactNode;
  /** Extra gate, e.g. a required reason select in `children`. */
  confirmDisabled?: boolean;
  children?: ReactNode;
}) {
  const [typed, setTyped] = useState("");
  const [ack, setAck] = useState(false);
  const id = useId();
  const ready = (!typeToConfirm || typed === typeToConfirm) && (!acknowledge || ack) && !confirmDisabled;
  return (
    <RAlert.Root
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setTyped("");
          setAck(false);
        }
        onOpenChange(o);
      }}
    >
      <RAlert.Portal>
        <RAlert.Overlay className={overlay} />
        <RAlert.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-[520px] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-sheet bg-surface p-6 shadow-dialog">
          <RAlert.Title className="m-0 font-display text-h2-lg font-extrabold">{title}</RAlert.Title>
          <RAlert.Description asChild>
            <div className="flex flex-col gap-3 text-base leading-normal text-ink-2">
              {description && <p className="m-0">{description}</p>}
              {consequences && consequences.length > 0 && (
                <div>
                  <p className="m-0 mb-1.5 font-semibold text-ink">What happens:</p>
                  <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
                    {consequences.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </RAlert.Description>
          {children}
          {typeToConfirm && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-type`} className="text-md font-semibold">
                Type <span className="font-mono">{typeToConfirm}</span> to confirm
              </label>
              <input
                id={`${id}-type`}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                className="field-input h-11 font-mono tracking-[0.1em]"
              />
            </div>
          )}
          {acknowledge && (
            <Checkbox checked={ack} onCheckedChange={setAck} label={acknowledge} tone="danger" />
          )}
          {error && (
            <div role="alert" className="rounded-card bg-danger-bg px-3.5 py-2.5 text-md text-danger-ink">
              {error}
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <RAlert.Cancel asChild>
              <Button variant="secondary">{cancelLabel}</Button>
            </RAlert.Cancel>
            <Button variant={confirmVariant} disabled={!ready} loading={pending} onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </div>
        </RAlert.Content>
      </RAlert.Portal>
    </RAlert.Root>
  );
}
