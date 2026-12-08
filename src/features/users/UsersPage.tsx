import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, UserPlus } from "lucide-react";
import { useState } from "react";
import { Alert, ErrorState, ForbiddenInline } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { ConfirmDialog, Dialog, DialogClose } from "@/components/ui/Dialog";
import { Field, Input } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tag } from "@/components/ui/Tag";
import { useToast } from "@/components/ui/Toast";
import { ApiError, errorMessage, get, patch, post } from "@/lib/api";
import { cx } from "@/lib/format";
import { useTz } from "@/lib/session";
import { dayLabel, timeWithZone } from "@/lib/time";
import type { StatusMeta } from "@/types/domain";
import type { BackendRole, Invitation, Person } from "@/lib/live/handlers/people";
import { BACKEND_ROLES } from "@/lib/live/handlers/people";

const KEY = ["people"] as const;

const ROLE_INFO: Record<BackendRole, { label: string; description: string }> = {
  admin: {
    label: "Owner",
    description: "Full access: people, accounts, sources, automation and emergency pause.",
  },
  editor: {
    label: "Editor",
    description: "Builds stories, verifies facts, writes drafts and submits them for review.",
  },
  reviewer: {
    label: "Reviewer",
    description: "Approves, rejects or sends back drafts. Can't approve their own.",
  },
  publisher: { label: "Publisher", description: "Schedules, retries, cancels and reconciles posts." },
  viewer: { label: "Viewer", description: "Read-only access to everything else." },
};

const STATUS: Record<Person["status"], StatusMeta> = {
  active: { label: "Active", tone: "ok", dot: "circle" },
  invited: { label: "Invited", tone: "warn", dot: "rsquare" },
  disabled: { label: "Disabled", tone: "neutral", dot: "square" },
};

/** "Today 09:13 CST", "Thu 10 Dec 09:13 CST": a day always, since invites and sign-ins span days. */
function When({ at }: { at: string }) {
  const tz = useTz();
  return (
    <time dateTime={at}>
      {dayLabel(at, tz)} {timeWithZone(at, tz)}
    </time>
  );
}

const APPROVER_HINT =
  "To approve posts in the app, give someone both Reviewer and Publisher: approving also schedules the post.";

export function Component() {
  const q = useQuery({ queryKey: KEY, queryFn: () => get<{ items: Person[] }>("/people") });
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editing, setEditing] = useState<Person | null>(null);
  const [disabling, setDisabling] = useState<Person | null>(null);
  const qc = useQueryClient();
  const toast = useToast();

  const setStatus = useMutation({
    mutationFn: ({ p, status }: { p: Person; status: "active" | "disabled" }) =>
      patch<Person>(`/people/${p.id}`, { status, expectedVersion: p.version }),
    onSuccess: async (p) => {
      await qc.invalidateQueries({ queryKey: KEY });
      setDisabling(null);
      toast({
        title: p.status === "disabled" ? `${p.name} can no longer sign in` : `${p.name} can sign in again`,
      });
    },
  });

  const items = q.data?.items ?? [];
  const counts = {
    active: items.filter((p) => p.status === "active").length,
    invited: items.filter((p) => p.status === "invited").length,
  };
  const forbidden = q.error instanceof ApiError && q.error.isForbidden;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Users & Roles"
        subtitle={
          q.data
            ? `${counts.active} active · ${counts.invited} invited`
            : "Invite people and choose what they can do"
        }
        actions={
          !forbidden && (
            <Button
              variant="primary"
              size={50}
              className="text-base font-semibold"
              icon={<UserPlus size={16} aria-hidden="true" />}
              onClick={() => setInviteOpen(true)}
            >
              Invite person
            </Button>
          )
        }
      />
      {!forbidden && (
        <Alert tone="info" live="none">
          {APPROVER_HINT} Nobody can approve their own draft.
        </Alert>
      )}
      {setStatus.error && !disabling && (
        <Alert tone="danger" live="alert">
          {errorMessage(setStatus.error)}
        </Alert>
      )}

      {q.isPending ? (
        <SkeletonCard lines={4} />
      ) : forbidden ? (
        <ForbiddenInline message={(q.error as ApiError).message} />
      ) : q.isError ? (
        <ErrorState onRetry={() => void q.refetch()} />
      ) : (
        <>
          <div className="overflow-x-auto rounded-panel border border-line bg-surface max-md:hidden">
            <table className="w-full min-w-[820px] border-collapse text-base">
              <caption className="sr-only">People</caption>
              <thead>
                <tr className="text-left text-sm uppercase tracking-[0.06em] text-muted">
                  {["Person", "Roles", "Status", "Last sign-in", "Actions"].map((h, i) => (
                    <th
                      key={h}
                      scope="col"
                      className={cx(
                        "px-2 py-3 font-semibold",
                        i === 0 && "pl-[18px]",
                        i === 4 && "pr-[18px] text-right",
                      )}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr
                    key={p.id}
                    className={cx("border-t border-line-soft", p.status === "disabled" && "text-muted")}
                  >
                    <td className="py-3 pl-[18px] pr-2">
                      <PersonCell p={p} />
                    </td>
                    <td className="px-2 py-3">
                      <RoleTags roles={p.roles} />
                    </td>
                    <td className="px-2 py-3">
                      <StatusBadge meta={STATUS[p.status]} />
                    </td>
                    <td className="whitespace-nowrap px-2 py-3">
                      {p.lastLoginAt ? (
                        <When at={p.lastLoginAt} />
                      ) : p.status === "invited" ? (
                        "Not joined yet"
                      ) : (
                        "Never"
                      )}
                    </td>
                    <td className="py-3 pl-2 pr-[18px]">
                      <RowActions p={p} onEdit={setEditing} onDisable={setDisabling} setStatus={setStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0 md:hidden">
            {items.map((p) => (
              <li
                key={p.id}
                className="flex flex-col gap-2.5 rounded-card border border-line bg-surface p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <PersonCell p={p} />
                  <StatusBadge meta={STATUS[p.status]} />
                </div>
                <RoleTags roles={p.roles} />
                <RowActions p={p} onEdit={setEditing} onDisable={setDisabling} setStatus={setStatus} />
              </li>
            ))}
          </ul>
        </>
      )}

      <InviteDialog open={inviteOpen} onOpenChange={setInviteOpen} />
      {editing && <RolesDialog person={editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!disabling}
        onOpenChange={(o) => !o && setDisabling(null)}
        title={`Disable ${disabling?.name ?? ""}?`}
        consequences={[
          "They're signed out of new requests and can't sign in.",
          "Their stories, drafts and approvals stay as they are.",
          "You can re-enable them later.",
        ]}
        confirmLabel="Disable"
        onConfirm={() => disabling && setStatus.mutate({ p: disabling, status: "disabled" })}
        pending={setStatus.isPending}
        error={setStatus.error ? errorMessage(setStatus.error) : undefined}
      />
    </div>
  );
}
Component.displayName = "UsersPage";

function PersonCell({ p }: { p: Person }) {
  return (
    <span className="flex items-center gap-3">
      <Avatar name={p.name} size={32} />
      <span className="flex min-w-0 flex-col">
        <span className="font-semibold text-ink">
          {p.name}
          {p.isMe && <span className="font-normal text-muted"> (you)</span>}
        </span>
        <span className="truncate text-sm text-muted">{p.email}</span>
      </span>
    </span>
  );
}

function RoleTags({ roles }: { roles: BackendRole[] }) {
  if (!roles.length) return <span className="text-muted">No roles</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {roles.map((r) => (
        <Tag key={r} tone={r === "admin" ? "teal" : "neutral"}>
          {ROLE_INFO[r].label}
        </Tag>
      ))}
    </span>
  );
}

function RowActions({
  p,
  onEdit,
  onDisable,
  setStatus,
}: {
  p: Person;
  onEdit: (p: Person) => void;
  onDisable: (p: Person) => void;
  setStatus: { mutate: (v: { p: Person; status: "active" | "disabled" }) => void; isPending: boolean };
}) {
  return (
    <span className="flex flex-wrap justify-end gap-2">
      <Button size={40} onClick={() => onEdit(p)}>
        Edit roles
      </Button>
      {p.status === "active" && !p.isMe && (
        <Button size={40} variant="destructive" onClick={() => onDisable(p)}>
          Disable…
        </Button>
      )}
      {p.status === "disabled" && (
        <Button
          size={40}
          loading={setStatus.isPending}
          onClick={() => setStatus.mutate({ p, status: "active" })}
        >
          Re-enable
        </Button>
      )}
    </span>
  );
}

function RolePicker({
  value,
  onChange,
  lockAdmin,
}: {
  value: BackendRole[];
  onChange: (v: BackendRole[]) => void;
  lockAdmin?: boolean;
}) {
  return (
    <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
      <legend className="mb-2 text-md font-semibold">Roles</legend>
      {BACKEND_ROLES.map((r) => (
        <Checkbox
          key={r}
          size={20}
          checked={value.includes(r)}
          disabled={lockAdmin && r === "admin"}
          onCheckedChange={(on) => onChange(on ? [...value, r] : value.filter((x) => x !== r))}
          label={ROLE_INFO[r].label}
          description={
            lockAdmin && r === "admin" ? "You can't remove your own Owner role." : ROLE_INFO[r].description
          }
        />
      ))}
    </fieldset>
  );
}

function InviteDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [roles, setRoles] = useState<BackendRole[]>(["reviewer", "publisher"]);
  const [touched, setTouched] = useState(false);
  const [copied, setCopied] = useState(false);
  const invite = useMutation({
    mutationFn: () => post<Invitation>("/people/invite", { email, name, roles }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: KEY }),
  });
  const emailError =
    touched && !/^\S+@\S+\.\S+$/.test(email.trim()) ? "Enter a valid email address." : undefined;
  const rolesError = touched && roles.length === 0 ? "Pick at least one role." : undefined;

  const close = (o: boolean) => {
    onOpenChange(o);
    if (!o) {
      setEmail("");
      setName("");
      setRoles(["reviewer", "publisher"]);
      setTouched(false);
      setCopied(false);
      invite.reset();
    }
  };
  const submit = () => {
    setTouched(true);
    if (/^\S+@\S+\.\S+$/.test(email.trim()) && roles.length) invite.mutate();
  };
  const done = invite.data;

  return (
    <Dialog
      open={open}
      onOpenChange={close}
      title={done ? "Invitation ready" : "Invite person"}
      description={
        done
          ? `Send this link to ${done.person.email}. They open it, set a password and they're in.`
          : "They get a one-time link to set their password. Nothing is emailed: you send the link yourself."
      }
      width={560}
      footer={
        done ? (
          <DialogClose asChild>
            <Button variant="primary" size={44}>
              Done
            </Button>
          </DialogClose>
        ) : (
          <>
            <DialogClose asChild>
              <Button size={44}>Cancel</Button>
            </DialogClose>
            <Button variant="primary" size={44} loading={invite.isPending} onClick={submit}>
              Create invitation
            </Button>
          </>
        )
      }
    >
      {done ? (
        <div className="flex flex-col gap-4">
          <Field
            label="Sign-up link"
            hint={
              <>
                Valid until <When at={done.expiresAt} />. It's shown only once.
              </>
            }
          >
            {(p) => (
              <div className="flex gap-2">
                <Input
                  {...p}
                  readOnly
                  value={done.inviteUrl}
                  inputSize={46}
                  className="font-mono text-sm"
                  onFocus={(e) => e.currentTarget.select()}
                />
                <Button
                  size={46}
                  icon={
                    copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />
                  }
                  onClick={() =>
                    void navigator.clipboard.writeText(done.inviteUrl).then(
                      () => setCopied(true),
                      () => setCopied(false),
                    )
                  }
                >
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>
            )}
          </Field>
          <Alert tone="warn" live="none">
            Anyone with this link can join with the roles you picked. Send it only to {done.person.email}. If
            it's lost, disable this person and invite them again with a different email.
          </Alert>
        </div>
      ) : (
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Field label="Email" required error={emailError}>
            {(p) => (
              <Input
                {...p}
                type="email"
                inputSize={46}
                autoComplete="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            )}
          </Field>
          <Field label="Name" hint="Optional. They can change it later.">
            {(p) => <Input {...p} inputSize={46} value={name} onChange={(e) => setName(e.target.value)} />}
          </Field>
          <RolePicker value={roles} onChange={setRoles} />
          {rolesError && (
            <p role="alert" className="m-0 text-md text-danger-fg">
              {rolesError}
            </p>
          )}
          <p className="m-0 text-md text-muted">{APPROVER_HINT}</p>
          {invite.error && (
            <Alert tone="danger" live="alert">
              {errorMessage(invite.error)}
            </Alert>
          )}
          <button type="submit" hidden />
        </form>
      )}
    </Dialog>
  );
}

function RolesDialog({ person, onClose }: { person: Person; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [roles, setRoles] = useState<BackendRole[]>(person.roles);
  const save = useMutation({
    mutationFn: () => patch<Person>(`/people/${person.id}`, { roles, expectedVersion: person.version }),
    onSuccess: async (p) => {
      await qc.invalidateQueries({ queryKey: KEY });
      toast({ title: `${p.name}'s roles updated` });
      onClose();
    },
  });
  const unchanged = roles.length === person.roles.length && roles.every((r) => person.roles.includes(r));
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Roles for ${person.name}`}
      description={person.email}
      width={520}
      footer={
        <>
          <DialogClose asChild>
            <Button size={44}>Cancel</Button>
          </DialogClose>
          <Button
            variant="primary"
            size={44}
            loading={save.isPending}
            disabled={unchanged || roles.length === 0}
            onClick={() => save.mutate()}
          >
            Save roles
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <RolePicker value={roles} onChange={setRoles} lockAdmin={person.isMe} />
        {roles.length === 0 && <p className="m-0 text-md text-danger-fg">Pick at least one role.</p>}
        <p className="m-0 text-md text-muted">{APPROVER_HINT}</p>
        {save.error && (
          <Alert tone="danger" live="alert">
            {save.error instanceof ApiError && save.error.status === 409
              ? "Someone changed this person while you were editing. Close and try again."
              : errorMessage(save.error)}
          </Alert>
        )}
      </div>
    </Dialog>
  );
}
