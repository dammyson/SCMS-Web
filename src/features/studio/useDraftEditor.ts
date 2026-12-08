// Local editing state for one revision, with debounced autosave (If-Match on the revision version),
// a conflict state when someone else saved first, and an undo stack.
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, patch } from "@/lib/api";
import type { ReadinessCheck, Revision } from "@/types/domain";
import { draftKey, editablePart, type DraftPayload, type SavePayload } from "./api";

export type SaveState =
  | { kind: "idle" }
  | { kind: "dirty" }
  | { kind: "saving" }
  | { kind: "saved"; at: string }
  | { kind: "error"; message: string }
  | { kind: "conflict"; by: string; at?: string }
  | { kind: "locked"; message: string };

const DEBOUNCE_MS = 900;
const COALESCE_MS = 1200;
const MAX_UNDO = 50;

export function useDraftEditor(data: DraftPayload | undefined) {
  const qc = useQueryClient();
  const [rev, setRev] = useState<Revision | null>(null);
  const [readiness, setReadiness] = useState<ReadinessCheck[]>([]);
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const [undoCount, setUndoCount] = useState(0);

  const revRef = useRef<Revision | null>(null);
  const versionRef = useRef(1);
  const editSeq = useRef(0);
  const savedSeq = useRef(0);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const undo = useRef<Revision[]>([]);
  const lastEdit = useRef<{ key?: string; t: number }>({ t: 0 });
  const blocked = useRef(false);

  /** Replace local state with what the server sent (load, reload, branch, regenerate). */
  const adopt = useCallback(
    (p: DraftPayload) => {
      clearTimeout(timer.current);
      revRef.current = p.revision;
      versionRef.current = p.revision.version ?? 1;
      editSeq.current = savedSeq.current = 0;
      undo.current = [];
      blocked.current = false;
      setUndoCount(0);
      setRev(p.revision);
      setReadiness(p.readiness);
      setSave({ kind: "idle" });
      qc.setQueryData(draftKey(p.draft.id), p);
    },
    [qc],
  );

  const draftId = data?.draft.id;
  useEffect(() => {
    if (data && revRef.current?.id !== data.revision.id) adopt(data);
  }, [data, adopt]);

  const doSave = useCallback(async (): Promise<boolean> => {
    const r = revRef.current;
    if (!r || !draftId || blocked.current) return false;
    if (inFlight.current) {
      await inFlight.current;
      return editSeq.current === savedSeq.current ? true : doSave();
    }
    const seq = editSeq.current;
    if (seq === savedSeq.current) return true;
    setSave({ kind: "saving" });
    const run = (async () => {
      try {
        const res = await patch<SavePayload>(`/drafts/${draftId}/revisions/${r.id}`, editablePart(r), {
          "If-Match": String(versionRef.current),
        });
        versionRef.current = res.version;
        savedSeq.current = seq;
        setReadiness(res.readiness);
        if (revRef.current) {
          // Each text save is a new server revision: keep the number in the header in step.
          revRef.current = {
            ...revRef.current,
            version: res.version,
            updatedAt: res.savedAt,
            number: res.revision?.number ?? revRef.current.number,
          };
          setRev(revRef.current);
        }
        setSave(editSeq.current === seq ? { kind: "saved", at: res.savedAt } : { kind: "dirty" });
        return true;
      } catch (e) {
        const err = e instanceof ApiError ? e : undefined;
        if (err?.status === 409 && err.code === "conflict") {
          const b = err.body as { by?: string; at?: string };
          blocked.current = true;
          setSave({ kind: "conflict", by: b.by ?? "Someone", at: b.at });
        } else if (err?.status === 409) {
          blocked.current = true;
          setSave({ kind: "locked", message: err.message });
        } else {
          setSave({ kind: "error", message: err?.message ?? "Couldn't save" });
        }
        return false;
      } finally {
        inFlight.current = null;
      }
    })();
    inFlight.current = run;
    const ok = await run;
    if (ok && editSeq.current !== savedSeq.current) schedule();
    return ok;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftId]);

  const schedule = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void doSave(), DEBOUNCE_MS);
  }, [doSave]);

  /** Apply a change. Consecutive edits to the same field within ~1 s share one undo step. */
  const edit = useCallback(
    (fn: (r: Revision) => Revision, key?: string) => {
      const cur = revRef.current;
      if (!cur || cur.locked || blocked.current) return;
      const t = Date.now();
      if (!key || key !== lastEdit.current.key || t - lastEdit.current.t > COALESCE_MS) {
        undo.current = [...undo.current.slice(-MAX_UNDO + 1), cur];
        setUndoCount(undo.current.length);
      }
      lastEdit.current = { key, t };
      const next = fn(cur);
      revRef.current = next;
      editSeq.current += 1;
      setRev(next);
      setSave({ kind: "dirty" });
      schedule();
    },
    [schedule],
  );

  const undoLast = useCallback(() => {
    const prev = undo.current.pop();
    setUndoCount(undo.current.length);
    if (!prev || !revRef.current) return;
    // Undo restores text, not server work: keep the latest render.
    const cur = revRef.current;
    const next = {
      ...prev,
      version: cur.version,
      updatedAt: cur.updatedAt,
      creative: prev.creative ? { ...prev.creative, render: cur.creative?.render } : prev.creative,
    };
    revRef.current = next;
    lastEdit.current = { t: 0 };
    editSeq.current += 1;
    setRev(next);
    setSave({ kind: "dirty" });
    schedule();
  }, [schedule]);

  /** Save now (before render / submit / regenerate). Resolves true when the server has everything. */
  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    return doSave();
  }, [doSave]);

  /** Server-side change that bumped the version but kept our text (render). */
  const acceptServer = useCallback(
    (patchRev: Partial<Revision>, version: number, checks?: ReadinessCheck[]) => {
      versionRef.current = version;
      if (revRef.current) {
        revRef.current = { ...revRef.current, ...patchRev, version };
        setRev(revRef.current);
      }
      if (checks) setReadiness(checks);
    },
    [],
  );

  // Don't lose typing when leaving the page.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (editSeq.current !== savedSeq.current && !blocked.current) {
        void doSave();
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      clearTimeout(timer.current);
      if (editSeq.current !== savedSeq.current && !blocked.current) void doSave();
    };
  }, [doSave]);

  return {
    rev,
    readiness,
    save,
    edit,
    undo: undoLast,
    canUndo: undoCount > 0,
    flush,
    adopt,
    acceptServer,
    retrySave: () => void doSave(),
    dirty: save.kind === "dirty" || save.kind === "saving" || save.kind === "error",
  };
}
