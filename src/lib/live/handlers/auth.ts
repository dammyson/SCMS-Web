// Sign-in, invitations and the signed-in user's own settings.
import { ApiError } from "@/lib/api";
import type { Invitation, NotificationPrefs, User } from "@/types/domain";
import { bk, clearToken, getToken, setToken } from "../backend";
import { getPrefs, setPrefs, setProfile } from "../local";
import { mapMe, roleFromRoles } from "../map";
import { invalidateRef, refMe } from "../ref";
import { notAvailable, route, type LiveReq } from "../router";

async function me(): Promise<User> {
  invalidateRef("me");
  return mapMe(await refMe());
}

async function signIn(r: LiveReq) {
  const { email = "", password = "", remember = false } = r.body ?? {};
  try {
    const t = await bk<{ access_token: string; expires_in: number }>("POST", "/auth/login", {
      body: { email: String(email).trim(), password },
      auth: false,
    });
    setToken(t.access_token, t.expires_in, !!remember);
  } catch (e) {
    if (e instanceof ApiError && e.status === 429)
      throw new ApiError(423, "locked", "Too many sign-in attempts. Try again in 15 minutes.");
    if (e instanceof ApiError && (e.status === 401 || e.status === 422))
      throw new ApiError(401, "invalid_credentials", "Email or password is wrong.", {});
    throw e;
  }
  return { requires2fa: false, user: await me() };
}

export const authRoutes = [
  route("post", "/auth/login", signIn),
  route("post", "/auth/logout", async () => {
    clearToken();
    invalidateRef();
    return { ok: true };
  }),
  route("post", "/auth/sso/start", async () => {
    throw new ApiError(
      501,
      "sso_not_configured",
      "Company SSO isn't connected yet. Use your email and password.",
    );
  }),
  // The backend has no two-step verification yet, so sign-in never asks for it.
  route("get", "/auth/pending", async () => {
    throw new ApiError(401, "no_pending", "Sign in first.");
  }),
  route("post", "/auth/2fa/verify", async () => notAvailable("Two-step verification")),
  route("post", "/auth/2fa/enrol", async () => notAvailable("Two-step verification")),
  route("post", "/auth/forgot", async () =>
    notAvailable("Password reset by email (ask an Owner to re-invite you)"),
  ),

  route("get", "/invitations/:token", async ({ params }): Promise<Invitation> => {
    try {
      const inv = await bk<{
        email: string;
        name: string;
        roles: string[];
        expires_at: string;
        invited_by: string | null;
      }>("GET", `/auth/invites/${encodeURIComponent(params.token!)}`, { auth: false });
      return {
        token: params.token!,
        email: inv.email,
        role: roleFromRoles(inv.roles),
        invitedBy: { id: "", displayName: inv.invited_by ?? "Your newsroom" },
        expiresAt: inv.expires_at,
        state: "pending",
      };
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 400))
        throw new ApiError(410, "invitation_unusable", "This invitation has expired or was already used.");
      throw e;
    }
  }),
  route("post", "/invitations/:token/accept", async ({ params, body }) => {
    const t = await bk<{ access_token: string; expires_in: number }>("POST", "/auth/accept-invite", {
      body: { token: params.token, password: body?.password, name: body?.fullName?.trim() || undefined },
      auth: false,
    });
    setToken(t.access_token, t.expires_in, false);
    const u = await refMe();
    setProfile(u.id, {
      displayName: body?.displayName?.trim() || undefined,
      timeZone: body?.timeZone || undefined,
    });
    // No `totp`: the backend has no two-step verification, so registration skips that step.
    return { user: await me() };
  }),

  route("get", "/me", async () => {
    if (!getToken()) throw new ApiError(401, "unauthenticated", "Sign in.");
    return me();
  }),
  // Name and time zone are kept in this browser until the backend can store them for you.
  route("patch", "/me", async ({ body }) => {
    const u = await refMe();
    if (body?.displayName !== undefined && !String(body.displayName).trim())
      throw new ApiError(422, "invalid", "Display name can't be empty.");
    setProfile(u.id, { fullName: body?.fullName, displayName: body?.displayName, timeZone: body?.timeZone });
    return me();
  }),
  route("get", "/me/notification-prefs", async () => getPrefs((await refMe()).id)),
  route("put", "/me/notification-prefs", async ({ body }) =>
    setPrefs((await refMe()).id, body as NotificationPrefs),
  ),
  route("get", "/me/sessions", async () => {
    await refMe();
    return {
      items: [{ id: "this-browser", device: "This browser", meta: "Signed in now", current: true }],
      security: { twoFactor: false, method: "Not available yet", recoveryCodesLeft: 0 },
    };
  }),
  route("delete", "/me/sessions/:id", async () => notAvailable("Signing out other sessions")),
  route("post", "/me/recovery-codes", async () => notAvailable("Recovery codes")),
  route("post", "/me/password", async () => notAvailable("Changing your password here")),
];
