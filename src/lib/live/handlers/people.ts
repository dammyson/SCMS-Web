// Users & Roles: people, invitations and role changes on the backend's /users endpoints.
// (The older GET /users route in create.ts stays as is: it feeds assignee pickers.)
import { ApiError } from "@/lib/api";
import { ball, bpatch, bpost } from "../backend";
import { refMe } from "../ref";
import { invalid, route } from "../router";

/** Backend role names, in the order the screen lists them. */
export const BACKEND_ROLES = ["admin", "editor", "reviewer", "publisher", "viewer"] as const;
export type BackendRole = (typeof BACKEND_ROLES)[number];

export interface Person {
  id: string;
  name: string;
  email: string;
  status: "active" | "invited" | "disabled";
  roles: BackendRole[];
  createdAt: string;
  lastLoginAt: string | null;
  version: number;
  isMe: boolean;
}

export interface Invitation {
  person: Person;
  /** One-time sign-up link. The server shows the token once, so it can't be fetched again. */
  inviteUrl: string;
  expiresAt: string;
}

interface BUserFull {
  id: string;
  email: string;
  name: string;
  status: Person["status"];
  roles: string[];
  created_at: string;
  last_login_at: string | null;
  version: number;
}

const toPerson = (u: BUserFull, meId: string): Person => ({
  id: u.id,
  name: u.name || u.email.split("@")[0]!,
  email: u.email,
  status: u.status,
  roles: BACKEND_ROLES.filter((r) => u.roles.includes(r)),
  createdAt: u.created_at,
  lastLoginAt: u.last_login_at,
  version: u.version,
  isMe: u.id === meId,
});

const ORDER = { active: 0, invited: 1, disabled: 2 } as const;

function checkRoles(roles: unknown): BackendRole[] {
  const list = Array.isArray(roles) ? roles.filter((r): r is BackendRole => BACKEND_ROLES.includes(r)) : [];
  if (!list.length) invalid("Pick at least one role.");
  return list;
}

export const peopleRoutes = [
  route("get", "/people", async () => {
    const me = await refMe();
    if (!me.permissions.includes("users:manage"))
      throw new ApiError(403, "forbidden", "Only Owners (backend role: admin) can manage people.");
    const users = await ball<BUserFull>("/users");
    return {
      items: users
        .map((u) => toPerson(u, me.id))
        .sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.name.localeCompare(b.name)),
    };
  }),

  route("post", "/people/invite", async ({ body }) => {
    const b = (body ?? {}) as { email?: string; name?: string; roles?: unknown };
    const email = (b.email ?? "").trim();
    if (!email) invalid("Enter an email address.");
    const roles = checkRoles(b.roles);
    const me = await refMe();
    const out = await bpost<{ user: BUserFull; invite_token: string; expires_at: string }>("/users/invite", {
      email,
      name: (b.name ?? "").trim(),
      roles,
    });
    const url = new URL("/register", window.location.origin);
    url.searchParams.set("invite", out.invite_token);
    return {
      person: toPerson(out.user, me.id),
      inviteUrl: url.toString(),
      expiresAt: out.expires_at,
    } satisfies Invitation;
  }),

  route("patch", "/people/:id", async ({ params, body }) => {
    const b = (body ?? {}) as { roles?: unknown; status?: "active" | "disabled"; expectedVersion?: number };
    if (typeof b.expectedVersion !== "number") invalid("Reload the page and try again.");
    const me = await refMe();
    const u = await bpatch<BUserFull>(`/users/${params.id}`, {
      expected_version: b.expectedVersion,
      ...(b.roles !== undefined ? { roles: checkRoles(b.roles) } : {}),
      ...(b.status ? { status: b.status } : {}),
    });
    return toPerson(u, me.id);
  }),
];
