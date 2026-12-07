// Mutable mock database backing every MSW handler. Starts as a deep copy of the fixtures,
// persists to sessionStorage so browser flows survive reloads, and runs a small scheduler
// (`tick`) that moves delivery jobs along the state machine on the shared mock clock.
import * as F from "./fixtures";
import * as X from "./fixtures.extra";
import { now, nowIso } from "../lib/clock";
import type {
  ActivityEntry,
  ApprovalRequest,
  AppNotification,
  DeliveryJob,
  DeliveryStatus,
  Draft,
  Invitation,
  MediaAsset,
  NewsItem,
  NotificationPrefs,
  PublishingState,
  ScheduledPost,
  SocialAccount,
  Source,
  Story,
  User,
} from "../types/domain";

export type SessionStage = "none" | "pending2fa" | "active";

export interface Db {
  users: User[];
  invitations: Invitation[];
  sources: Source[];
  items: NewsItem[];
  arrivals: NewsItem[];
  stories: Story[];
  drafts: Draft[];
  approvals: ApprovalRequest[];
  accounts: Array<SocialAccount & { disconnected?: boolean }>;
  jobs: DeliveryJob[];
  jobMeta: Record<string, { since?: string }>;
  scheduled: ScheduledPost[];
  publishing: PublishingState;
  notifications: Record<string, AppNotification[]>; // per user
  activity: ActivityEntry[];
  media: Array<MediaAsset & { title: string }>;
  prefs: Record<string, NotificationPrefs>;
  sessions: X.SessionRecord[];
  session: { userId?: string; stage: SessionStage; remember?: boolean; trusted?: boolean };
  failedLogins: Record<string, number>;
  enrolled: Record<string, boolean>;
  counters: { story: number; draft: number; approval: number; job: number; sched: number; misc: number };
  newsUnseen: number;
}

const STORAGE_KEY = "sm-mock-db-v1";
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

function seed(): Db {
  const approvals = [...clone(F.approvals), ...clone(X.extraApprovals)].map((a) => ({
    ...a,
    assigneeId: a.assigneeId ?? X.approvalAssignees[a.id],
    revisionNumber: a.revisionNumber ?? Number(a.revisionId.split("-").pop()),
  }));
  const drafts = [...clone(F.drafts), ...clone(X.extraDrafts)].map((d) => ({
    ...d,
    revisions: d.revisions.map((r) => ({ version: 1, updatedAt: r.createdAt, ...r, excludedClaimIds: r.excludedClaimIds ?? [] })),
  }));
  // Starter draft dr-2041 excludes the disputed minute and single-source attendance claims.
  drafts.find((d) => d.id === "dr-2041")!.revisions[0]!.excludedClaimIds = ["c4", "c5"];
  const users = [...clone(F.users), ...clone(X.extraUsers)];
  const items = [...clone(F.newsItems), ...clone(X.olderItems)];
  items.find((i) => i.id === "it-3")!.storyId = "ST-2038"; // the conflicting kickoff item opens its disputed story
  const notifications: Record<string, AppNotification[]> = {};
  for (const u of users) notifications[u.id] = u.id === "u-priya" ? clone(F.notifications) : [];
  return {
    users,
    invitations: [
      clone(F.invitation),
      { ...clone(F.invitation), token: "inv_expired", state: "expired", expiresAt: "2026-12-01T16:00:00.000Z" },
    ],
    sources: clone(F.sources),
    items,
    arrivals: clone(X.arrivals),
    stories: [...clone(F.stories), ...clone(X.extraStories)],
    drafts,
    approvals,
    accounts: clone(F.accounts),
    jobs: clone(F.deliveryJobs),
    jobMeta: {},
    scheduled: clone(F.scheduled),
    publishing: clone(F.publishingState),
    notifications,
    activity: clone(X.activity),
    media: clone(X.mediaAssets),
    prefs: Object.fromEntries(users.map((u) => [u.id, X.defaultPrefs()])),
    sessions: clone(X.sessions),
    session: { stage: "none" },
    failedLogins: {},
    enrolled: {},
    counters: { story: 2050, draft: 2050, approval: 10, job: 100, sched: 100, misc: 1000 },
    newsUnseen: X.backgroundTotals.newItemsUnseen,
  };
}

let db: Db = load() ?? seed();

function load(): Db | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Db) : null;
  } catch {
    return null;
  }
}

export function persist(): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    /* storage full / disabled — state stays in memory */
  }
}

export function getDb(): Db {
  return db;
}

export function resetDb(keepSession = false): void {
  const session = db.session;
  db = seed();
  if (keepSession) db.session = session;
  persist();
}

export const nextId = (kind: keyof Db["counters"], prefix: string) => `${prefix}${++db.counters[kind]}`;

// ─── Lookups ──────────────────────────────────────────────────────────────
export const currentUser = (): User | undefined =>
  db.session.stage === "active" ? db.users.find((u) => u.id === db.session.userId) : undefined;
export const userById = (id?: string) => db.users.find((u) => u.id === id);
export const accountById = (id: string) => db.accounts.find((a) => a.id === id);
export const accountForPlatform = (p: string) => db.accounts.find((a) => a.platform === p && !a.disconnected);
export const storyById = (id: string) => db.stories.find((s) => s.id === id);
export const draftById = (id: string) => db.drafts.find((d) => d.id === id);
export const draftByRevision = (revId: string) => db.drafts.find((d) => d.revisions.some((r) => r.id === revId));
export const sourceById = (id: string) => db.sources.find((s) => s.id === id);

// ─── Side effects shared by handlers ──────────────────────────────────────
export function logActivity(actor: User | "system", action: string, subject: ActivityEntry["subject"]): void {
  db.activity.unshift({
    id: nextId("misc", "a"),
    actorId: actor === "system" ? "system" : actor.id,
    actorLabel: actor === "system" ? "System" : `${actor.displayName.split(" ")[0]} (${roleWord(actor.role)})`,
    action,
    subject,
    at: nowIso(),
    correlationId: `c-${Math.random().toString(16).slice(2, 6)}`,
  });
}
const roleWord = (r: User["role"]) => ({ owner: "Owner", editor: "Editor", approver: "Approver", analyst: "Analyst" })[r];

export function notify(userIds: string[], n: Omit<AppNotification, "id" | "createdAt" | "read">): void {
  for (const uid of new Set(userIds)) {
    (db.notifications[uid] ??= []).unshift({ ...n, id: nextId("misc", "n"), createdAt: nowIso(), read: false });
  }
}

export const approverIds = () => db.users.filter((u) => u.role === "approver" || u.role === "owner").map((u) => u.id);

// ─── Delivery scheduler ───────────────────────────────────────────────────
const PUBLISH_MS = 90_000; // mock time a job spends "publishing"
const RETRY_WAIT_MS = 60_000;

export function tick(): void {
  const t = now().getTime();
  if (db.publishing.globalPaused) return;
  let changed = false;
  for (const j of db.jobs) {
    const acc = accountById(j.accountId);
    if (!acc || acc.disconnected) continue;
    const meta = (db.jobMeta[j.id] ??= {});
    if ((j.status === "scheduled" || j.status === "queued") && Date.parse(j.plannedAt) <= t && !acc.paused) {
      if (j.lastError?.startsWith("Waiting")) continue; // held by an editorial block
      j.attempts += 1;
      if (acc.tokenHealth === "rejected" || acc.tokenHealth === "expired") {
        failJob(j, acc);
      } else {
        j.status = "publishing";
        j.lastError = undefined;
        meta.since = new Date(t).toISOString();
      }
      changed = true;
    } else if (j.status === "publishing") {
      meta.since ??= new Date(t).toISOString();
      if (t - Date.parse(meta.since) >= PUBLISH_MS) {
        if (acc.tokenHealth === "rejected" || acc.tokenHealth === "expired") failJob(j, acc);
        else publishJob(j);
        changed = true;
      }
    } else if (j.status === "retry_wait") {
      meta.since ??= new Date(t).toISOString();
      if (t - Date.parse(meta.since) >= RETRY_WAIT_MS) {
        j.status = "publishing";
        meta.since = new Date(t).toISOString();
        changed = true;
      }
    }
    // "unknown" is never touched here: duplicate-uncertain deliveries need manual reconciling.
  }
  if (changed) persist();
}

export function publishJob(j: DeliveryJob): void {
  const n = Math.floor(1000 + Math.random() * 8999);
  j.status = "published";
  j.externalPostId = `${j.platform === "facebook" ? "10229" : "18"}${n}…${String(n).slice(0, 3)}`;
  j.externalUrl = `https://${j.platform}.example/sportsmedia/${n}`;
  j.lastError = undefined;
  j.retryEligible = false;
}

function failJob(j: DeliveryJob, acc: SocialAccount): void {
  j.status = "failed";
  j.lastError = "Token rejected (190). Reconnect, then retry.";
  j.retryEligible = false;
  logActivity("system", `${platformName(acc.platform)} delivery failed for “${j.postTitle}”`, { type: "delivery", id: j.id, label: j.postTitle });
  notify(approverIds(), { kind: "failures", title: `${platformName(acc.platform)} delivery failed`, body: `for “${j.postTitle}”.`, action: { label: "Open queue", href: "/queue" } });
}

export const platformName = (p: string) => ({ x: "X", instagram: "Instagram", facebook: "Facebook" })[p] ?? p;

export function postStatus(post: ScheduledPost): ScheduledPost["status"] {
  const jobs = db.jobs.filter((j) => j.postId === post.revisionId && post.targets.includes(j.platform));
  if (jobs.length === 0) return post.status;
  const s = new Set<DeliveryStatus>(jobs.map((j) => j.status));
  if (s.has("published") && (s.has("failed") || s.has("unknown"))) return "partial";
  if (jobs.every((j) => j.status === "cancelled")) return "cancelled";
  if (s.has("failed")) return "failed";
  if (s.has("unknown")) return "unknown";
  if (s.has("publishing") || s.has("retry_wait")) return "publishing";
  if (jobs.every((j) => j.status === "published")) return "published";
  if (s.has("queued")) return "queued";
  return "scheduled";
}

if (typeof window !== "undefined") persist();
