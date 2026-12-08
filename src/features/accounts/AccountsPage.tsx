import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AccountCard } from "@/components/domain/AccountCard";
import { ErrorState } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { RadioCards } from "@/components/ui/Checkbox";
import { ConfirmDialog, Dialog, DialogClose } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { del, errorMessage, get, post } from "@/lib/api";
import { channelName, PLATFORM_LABEL, PLATFORMS, plural } from "@/lib/format";
import { qk } from "@/lib/queries";
import { useCan, useTz } from "@/lib/session";
import type { Platform } from "@/types/domain";
import type { AccountView } from "@/features/approvals/api";

type OpResult = { ok: boolean; account: AccountView; message: string };

export function Component() {
  const tz = useTz();
  const qc = useQueryClient();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const isOwner = useCan("admin.accounts");
  const q = useQuery({ queryKey: ["accounts"], queryFn: () => get<{ items: AccountView[] }>("/accounts") });
  const [disconnect, setDisconnect] = useState<AccountView | null>(null);
  const [reconnect, setReconnect] = useState<AccountView | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [results, setResults] = useState<Record<string, { ok: boolean; message: string }>>({});
  const focusId = params.get("reconnect") ?? params.get("id");

  // Deep links from the queue: ?reconnect=acc-ig opens the reconnect step for that account.
  useEffect(() => {
    const id = params.get("reconnect");
    const acc = q.data?.items.find((a) => a.id === id);
    if (acc && isOwner) setReconnect(acc);
    if (focusId) document.getElementById(`acc-${focusId}`)?.scrollIntoView({ block: "center" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data]);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["accounts"] });
    void qc.invalidateQueries({ queryKey: ["queue"] });
    void qc.invalidateQueries({ queryKey: ["schedule"] });
    void qc.invalidateQueries({ queryKey: qk.navCounts });
    void qc.invalidateQueries({ queryKey: qk.publishing });
  };
  const op = useMutation({
    mutationFn: ({ a, action }: { a: AccountView; action: "test" | "reconnect" | "pause" | "resume" }) =>
      post<OpResult>(`/accounts/${a.id}/${action}`),
    onSuccess: (r, { a, action }) => {
      refresh();
      setResults((x) => ({ ...x, [a.id]: { ok: r.ok, message: r.message } }));
      if (action === "reconnect") {
        setReconnect(null);
        if (params.has("reconnect")) setParams({}, { replace: true });
      }
      toast({
        title: r.message,
        tone: r.ok ? undefined : "error",
        body: action === "reconnect" ? "Retry the failed targets from the Publish Queue." : undefined,
      });
    },
    onError: (e, { a }) => setResults((x) => ({ ...x, [a.id]: { ok: false, message: errorMessage(e) } })),
  });
  const remove = useMutation({
    mutationFn: (a: AccountView) => del<{ cancelled: number }>(`/accounts/${a.id}`),
    onSuccess: (r, a) => {
      setDisconnect(null);
      refresh();
      toast({
        title: `${channelName(a)} disconnected`,
        body: `${plural(r.cancelled, "scheduled post")} cancelled for this account.`,
      });
    },
  });
  const connect = useMutation({
    mutationFn: (platform: Platform) => post<AccountView>("/accounts/connect", { platform }),
    onSuccess: (_r, p) => {
      setConnectOpen(false);
      refresh();
      toast({
        title: `${PLATFORM_LABEL[p]} connected`,
        body: "Run Test connection before scheduling to it.",
      });
    },
  });

  const items = q.data?.items ?? [];
  const missing = PLATFORMS.filter((p) => !items.some((a) => a.platform === p));

  return (
    <div className="flex flex-col gap-[18px]">
      <PageHeader
        title="Social Accounts"
        subtitle="Connected through each platform’s official API. Secrets are never shown here."
        actions={
          isOwner && (
            <Button
              variant="primary"
              size={44}
              className="rounded-[10px] px-[18px]"
              onClick={() => setConnectOpen(true)}
            >
              + Connect account
            </Button>
          )
        }
      />
      {q.isPending ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(320px,1fr))] gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : q.isError ? (
        <ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} />
      ) : (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] gap-4">
          {items.map((a) => (
            <AccountCard
              key={a.id}
              account={a}
              tz={tz}
              highlighted={a.id === focusId}
              result={results[a.id]}
              busy={op.isPending && op.variables?.a.id === a.id ? op.variables.action : undefined}
              onTest={() => op.mutate({ a, action: "test" })}
              onReconnect={() => setReconnect(a)}
              onPause={() => op.mutate({ a, action: a.paused ? "resume" : "pause" })}
              onDisconnect={() => setDisconnect(a)}
            />
          ))}
          {missing.map((p) => (
            <EmptyState
              key={p}
              title={`${PLATFORM_LABEL[p]} isn’t connected`}
              action={
                isOwner ? (
                  <Button size={40} onClick={() => setConnectOpen(true)}>
                    Connect {PLATFORM_LABEL[p]}
                  </Button>
                ) : undefined
              }
            >
              Posts can’t target {PLATFORM_LABEL[p]} until an Owner connects it.
            </EmptyState>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!disconnect}
        onOpenChange={(o) => !o && setDisconnect(null)}
        title={disconnect ? `Disconnect ${channelName(disconnect)}?` : "Disconnect"}
        consequences={
          disconnect
            ? [
                `${plural(disconnect.scheduledCount, "scheduled post")} for this account ${disconnect.scheduledCount === 1 ? "is" : "are"} cancelled.`,
                "Nothing already published is removed.",
                "The stored token reference is revoked. Reconnecting needs a fresh sign-in with the platform.",
              ]
            : []
        }
        acknowledge={
          disconnect
            ? `I understand ${plural(disconnect.scheduledCount, "scheduled post")} will be cancelled`
            : undefined
        }
        confirmLabel="Disconnect"
        cancelLabel="Keep connected"
        onConfirm={() => disconnect && remove.mutate(disconnect)}
        pending={remove.isPending}
        error={remove.error ? errorMessage(remove.error) : undefined}
      />

      <Dialog
        open={!!reconnect}
        onOpenChange={(o) => {
          if (!o) {
            setReconnect(null);
            if (params.has("reconnect")) setParams({}, { replace: true });
          }
        }}
        width={480}
        title={reconnect ? `Reconnect ${PLATFORM_LABEL[reconnect.platform]}` : "Reconnect"}
        description={
          reconnect
            ? `You’ll sign in to ${PLATFORM_LABEL[reconnect.platform]} and approve access for ${reconnect.handle.split(" · ")[0]}. The new token is stored in the vault; it’s never shown here.`
            : undefined
        }
        footer={
          <>
            <DialogClose asChild>
              <Button size={44}>Cancel</Button>
            </DialogClose>
            <Button
              size={44}
              variant="primary"
              loading={op.isPending}
              onClick={() => reconnect && op.mutate({ a: reconnect, action: "reconnect" })}
            >
              Continue to {reconnect ? PLATFORM_LABEL[reconnect.platform] : "platform"}
            </Button>
          </>
        }
      >
        <p className="m-0 text-md text-muted">
          {reconnect ? PLATFORM_LABEL[reconnect.platform] : "The platform"}’s sign-in opens in a new window.
          Approve access there, then close it to come back.
        </p>
      </Dialog>

      <ConnectDialog
        open={connectOpen}
        onOpenChange={setConnectOpen}
        missing={missing}
        pending={connect.isPending}
        error={connect.error ? errorMessage(connect.error) : undefined}
        onConnect={(p) => connect.mutate(p)}
      />
    </div>
  );
}
Component.displayName = "AccountsPage";

function ConnectDialog({
  open,
  onOpenChange,
  missing,
  pending,
  error,
  onConnect,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  missing: Platform[];
  pending: boolean;
  error?: string;
  onConnect: (p: Platform) => void;
}) {
  const [p, setP] = useState<Platform | "">("");
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) setP(missing[0] ?? "");
        onOpenChange(o);
      }}
      width={480}
      title="Connect an account"
      description="Pick the platform. You’ll be sent to it to sign in and grant publishing access through its official API."
      footer={
        <>
          <DialogClose asChild>
            <Button size={44}>Cancel</Button>
          </DialogClose>
          <Button
            size={44}
            variant="primary"
            disabled={!p}
            loading={pending}
            onClick={() => p && onConnect(p)}
          >
            Continue{p ? ` to ${PLATFORM_LABEL[p]}` : ""}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {missing.length === 0 ? (
          <p className="m-0 text-muted">
            X, Instagram and Facebook are all connected. Disconnect one first to connect a different account.
          </p>
        ) : (
          <RadioCards<Platform>
            label="Platform"
            value={p || missing[0]!}
            onValueChange={setP}
            className="flex flex-col gap-2"
            options={PLATFORMS.map((x) => ({
              value: x,
              label: PLATFORM_LABEL[x],
              description: missing.includes(x) ? undefined : "Already connected",
              disabled: !missing.includes(x),
            }))}
          />
        )}
        <p className="m-0 text-md text-muted">
          The platform’s sign-in opens in a new window. Approve access there, then close it to come back.
          Allow pop-ups for this site if nothing opens.
        </p>
        {error && (
          <p role="alert" className="m-0 rounded-card bg-danger-bg px-3.5 py-2.5 text-md text-danger-ink">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
