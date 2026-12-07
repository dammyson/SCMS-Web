import { getDb, currentUser, userById, logActivity } from "../db";
import { LOCKED_EMAIL, MOCK_PASSWORD } from "../fixtures.extra";
import { route, json, fail, body, requireUser, isResponse, invalid, notFound } from "../util";
import { now } from "../../lib/clock";
import type { NotificationPrefs, User } from "../../types/domain";

const D = getDb;
const MAX_ATTEMPTS = 5;
const PASSWORD_RE = { len: 12, upper: /[A-Z]/, lower: /[a-z]/, num: /\d/, sym: /[^A-Za-z0-9]/ };

export const authHandlers = [
  route("post", "/auth/login", async ({ request }) => {
    const { email = "", password = "", remember = false } = await body<{ email?: string; password?: string; remember?: boolean }>(request);
    const key = email.trim().toLowerCase();
    if (key === LOCKED_EMAIL || (D().failedLogins[key] ?? 0) >= MAX_ATTEMPTS) {
      return fail(423, "locked", "Account locked for 15 minutes after too many attempts.", { lockedMinutes: 15 });
    }
    const user = D().users.find((u) => u.email === key && u.status === "active");
    if (!user || password !== MOCK_PASSWORD) {
      // Same answer whether or not the email exists.
      const n = (D().failedLogins[key] = (D().failedLogins[key] ?? 0) + 1);
      const attemptsLeft = Math.max(0, MAX_ATTEMPTS - n);
      if (attemptsLeft === 0) return fail(423, "locked", "Account locked for 15 minutes after too many attempts.", { lockedMinutes: 15 });
      return fail(401, "invalid_credentials", "Email or password is wrong.", { attemptsLeft });
    }
    D().failedLogins[key] = 0;
    const needs2fa = user.twoFactorEnabled || user.role === "approver" || user.role === "owner";
    D().session = { userId: user.id, stage: needs2fa ? "pending2fa" : "active", remember };
    if (!needs2fa) logActivity(user, "signed in", { type: "user", id: user.id, label: user.displayName });
    return json({ requires2fa: needs2fa, user: needs2fa ? undefined : user, maskedEmail: mask(user.email) });
  }),

  route("post", "/auth/sso/start", () =>
    // The SSO provider isn't chosen yet (open question). The mock explains instead of redirecting.
    fail(501, "sso_not_configured", "Company SSO isn't connected in this environment yet. Use your email and password."),
  ),

  route("get", "/auth/pending", () => {
    const s = D().session;
    if (s.stage !== "pending2fa") return fail(401, "no_pending", "Sign in first.");
    const u = userById(s.userId)!;
    return json({ maskedEmail: mask(u.email), enrolled: u.twoFactorEnabled });
  }),

  route("post", "/auth/2fa/verify", async ({ request }) => {
    const { code = "", recoveryCode, trustDevice } = await body<{ code?: string; recoveryCode?: string; trustDevice?: boolean }>(request);
    const s = D().session;
    if (s.stage !== "pending2fa" || !s.userId) return fail(401, "no_pending", "Your sign-in expired. Start again.");
    if (recoveryCode !== undefined) {
      if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/i.test(recoveryCode.trim())) return invalid("That recovery code isn't valid. Codes look like ABCD-1234.");
    } else if (!/^\d{6}$/.test(code) || code === "000000") {
      return invalid("That code didn't work. Check the time on your phone and try the newest code.");
    }
    s.stage = "active";
    s.trusted = !!trustDevice;
    const u = userById(s.userId)!;
    logActivity(u, "signed in with two-step verification", { type: "user", id: u.id, label: u.displayName });
    return json({ user: u });
  }),

  route("post", "/auth/2fa/enrol", async ({ request }) => {
    const { code = "" } = await body<{ code?: string }>(request);
    const u = currentUser() ?? userById(D().session.userId);
    if (!u) return fail(401, "unauthenticated", "Sign in first.");
    if (!/^\d{6}$/.test(code) || code === "000000") return invalid("That code didn't match. Scan the QR code again and enter the newest code.");
    u.twoFactorEnabled = true;
    D().enrolled[u.id] = true;
    D().session.stage = "active";
    return json({ user: u, recoveryCodes: ["K7QD-2M9F", "P4XW-8NTR", "B2HJ-6CVA", "Z9LE-3UYK", "M5RG-7DQS", "T8FN-1WPE", "H3VB-4KJX", "C6YA-9RML"] });
  }),

  route("post", "/auth/logout", () => {
    D().session = { stage: "none" };
    return json({ ok: true });
  }),

  route<{ token: string }>("get", "/invitations/:token", ({ params }) => {
    const inv = D().invitations.find((i) => i.token === params.token);
    if (!inv) return notFound("This invitation");
    if (inv.state !== "pending" || Date.parse(inv.expiresAt) < now().getTime())
      return fail(410, "invitation_unusable", inv.state === "accepted" ? "This invitation was already used." : "This invitation has expired.", { invitation: inv });
    return json(inv);
  }),

  route<{ token: string }>("post", "/invitations/:token/accept", async ({ params, request }) => {
    const inv = D().invitations.find((i) => i.token === params.token);
    if (!inv || inv.state !== "pending") return fail(410, "invitation_unusable", "This invitation can't be used any more.");
    const b = await body<{ fullName?: string; displayName?: string; password?: string; timeZone?: string }>(request);
    const pw = b.password ?? "";
    if (pw.length < PASSWORD_RE.len || !PASSWORD_RE.upper.test(pw) || !PASSWORD_RE.lower.test(pw) || !PASSWORD_RE.num.test(pw) || !PASSWORD_RE.sym.test(pw))
      return invalid("Password doesn't meet the rules.");
    if (!b.fullName?.trim() || !b.displayName?.trim()) return invalid("Add your full name and display name.");
    let user = D().users.find((u) => u.email === inv.email);
    if (!user) {
      user = { id: `u-${inv.email.split("@")[0]}`, email: inv.email, role: inv.role, desk: inv.desk, fullName: "", displayName: "", timeZone: "America/Chicago", twoFactorEnabled: false, status: "active" };
      D().users.push(user);
      D().notifications[user.id] = [];
    }
    Object.assign(user, { fullName: b.fullName.trim(), displayName: b.displayName.trim(), timeZone: b.timeZone ?? user.timeZone, status: "active", twoFactorEnabled: false });
    inv.state = "accepted";
    D().session = { userId: user.id, stage: "pending2fa" };
    return json({ user, totp: { secret: "JBSW Y3DP EHPK 3PXP", issuer: "Sports Media", account: user.email } });
  }),

  route("get", "/me", () => {
    const u = requireUser();
    if (isResponse(u)) return u;
    return json(u);
  }),

  route("patch", "/me", async ({ request }) => {
    const u = requireUser();
    if (isResponse(u)) return u;
    const b = await body<Partial<Pick<User, "fullName" | "displayName" | "timeZone">>>(request);
    if (b.displayName !== undefined && !b.displayName.trim()) return invalid("Display name can't be empty.");
    Object.assign(u, pick(b, ["fullName", "displayName", "timeZone"]));
    return json(u);
  }),

  route("get", "/me/notification-prefs", () => {
    const u = requireUser();
    if (isResponse(u)) return u;
    return json(D().prefs[u.id]!);
  }),

  route("put", "/me/notification-prefs", async ({ request }) => {
    const u = requireUser();
    if (isResponse(u)) return u;
    const next = await body<NotificationPrefs>(request);
    // Failure and token events can't be switched off in-app.
    for (const k of ["delivery_failed", "token_expiring"] as const) next.events[k] = { ...next.events[k], inApp: true, inAppLocked: true };
    D().prefs[u.id] = next;
    return json(next);
  }),

  route("get", "/me/sessions", () => {
    const u = requireUser();
    if (isResponse(u)) return u;
    return json({ items: D().sessions, security: { twoFactor: u.twoFactorEnabled, method: "Authenticator app", recoveryCodesLeft: 8 } });
  }),

  route<{ id: string }>("delete", "/me/sessions/:id", ({ params }) => {
    const u = requireUser();
    if (isResponse(u)) return u;
    const s = D().sessions.find((x) => x.id === params.id);
    if (!s) return notFound("That session");
    if (s.current) return invalid("Use Sign out to end this session.");
    D().sessions = D().sessions.filter((x) => x.id !== params.id);
    return json({ ok: true });
  }),

  route("post", "/me/recovery-codes", () => {
    const u = requireUser();
    if (isResponse(u)) return u;
    return json({ codes: ["Q2WE-9RTY", "U8IO-3PAS", "D4FG-7HJK", "L1ZX-5CVB", "N6MQ-2WER", "T9YU-8IOP", "A3SD-1FGH", "J7KL-4ZXC"] });
  }),

  route("post", "/me/password", async ({ request }) => {
    const u = requireUser();
    if (isResponse(u)) return u;
    const { current, next } = await body<{ current?: string; next?: string }>(request);
    if (current !== MOCK_PASSWORD) return invalid("Your current password is wrong.");
    if (!next || next.length < 12) return invalid("New password needs 12+ characters, upper & lower case, a number and a symbol.");
    return json({ ok: true });
  }),

  route("post", "/auth/forgot", () => json({ ok: true })),
];

function mask(email: string) {
  const [name] = email.split("@");
  return `${name}@…`;
}

function pick<T extends object, K extends keyof T>(o: T, keys: K[]): Partial<T> {
  const out: Partial<T> = {};
  for (const k of keys) if (o[k] !== undefined) out[k] = o[k];
  return out;
}
