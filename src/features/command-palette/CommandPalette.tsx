// Phase 6 replaces this with the full cmdk palette.
import { Dialog } from "@/components/ui/Dialog";

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Search">
      <p className="m-0 text-muted">Search arrives in a later phase.</p>
    </Dialog>
  );
}
