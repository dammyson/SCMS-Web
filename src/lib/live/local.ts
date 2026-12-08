// Things the UI keeps that the backend has no field for yet. They're stored in this browser only,
// per signed-in user, and never hold secrets.
import type { NotificationPrefs, Revision } from "@/types/domain";

const PREFIX = "sm-live:";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: the UI still works for this session */
  }
}

// ─── Profile extras (display name, time zone) ─────────────────────────────
export interface ProfileExtras {
  displayName?: string;
  fullName?: string;
  timeZone?: string;
}
export const getProfile = (userId: string) => read<ProfileExtras>(`profile:${userId}`, {});
export const setProfile = (userId: string, p: ProfileExtras) =>
  write(`profile:${userId}`, { ...getProfile(userId), ...p });

// ─── Notification preferences ─────────────────────────────────────────────
export const DEFAULT_PREFS: NotificationPrefs = {
  events: {
    assigned: { inApp: true, email: true, push: false },
    approval_requested: { inApp: true, email: true, push: true },
    changes_or_rejected: { inApp: true, email: true, push: false },
    story_state: { inApp: true, email: false, push: false },
    delivery_failed: { inApp: true, email: true, push: true, inAppLocked: true },
    source_unreachable: { inApp: true, email: false, push: false },
    token_expiring: { inApp: true, email: true, push: false, inAppLocked: true },
  },
  quietHours: { enabled: false, start: "22:00", end: "07:00" },
  emailDigest: "daily",
};
export const getPrefs = (userId: string) => read<NotificationPrefs>(`prefs:${userId}`, DEFAULT_PREFS);
export function setPrefs(userId: string, p: NotificationPrefs): NotificationPrefs {
  for (const k of ["delivery_failed", "token_expiring"] as const)
    p.events[k] = { ...p.events[k], inApp: true, inAppLocked: true };
  write(`prefs:${userId}`, p);
  return p;
}

// ─── Notification read state ──────────────────────────────────────────────
export const getReadIds = (userId: string) => new Set(read<string[]>(`read:${userId}`, []));
export function markRead(userId: string, ids: string[]): void {
  const set = getReadIds(userId);
  ids.forEach((i) => set.add(i));
  write(`read:${userId}`, [...set].slice(-500));
}

// ─── Live News "seen" marker ──────────────────────────────────────────────
export const getNewsSeenAt = (userId: string) => read<string | null>(`news-seen:${userId}`, null);
export const setNewsSeenAt = (userId: string, iso: string) => write(`news-seen:${userId}`, iso);

// ─── Studio extras per draft ──────────────────────────────────────────────
// Tone, hashtags and the graphic's template fields aren't part of a backend revision.
export interface DraftExtras {
  tone?: Revision["tone"];
  hashtags?: string[];
  creative?: Revision["creative"];
}
export const getDraftExtras = (draftId: string) => read<DraftExtras>(`draft:${draftId}`, {});
export const setDraftExtras = (draftId: string, x: DraftExtras) =>
  write(`draft:${draftId}`, { ...getDraftExtras(draftId), ...x });
