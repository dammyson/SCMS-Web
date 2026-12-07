// Additional fictional fixtures the designs reference but the starter file doesn't include
// (other stories behind the approvals inbox, media assets, activity, sessions, older news items
// for pagination, and three items that "arrive" after load to drive the new-items banner).
import type {
  ActivityEntry,
  ApprovalRequest,
  AppNotification,
  Draft,
  MediaAsset,
  NewsItem,
  NotificationPrefs,
  PlatformVersion,
  Revision,
  Story,
  User,
} from "../types/domain";

export const t = (hhmm: string, day = "2026-12-06") => {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCHours(h! + 6, m!); // CST → UTC
  return d.toISOString();
};

export const extraUsers: User[] = [
  {
    id: "u-ana",
    fullName: "Ana Reyes",
    displayName: "Ana R.",
    email: "ana@sportsmedia.example",
    role: "analyst",
    timeZone: "America/Chicago",
    twoFactorEnabled: false,
    status: "active",
  },
];

/** Default password for every fixture user in the mock. */
export const MOCK_PASSWORD = "correct-horse-7";
export const LOCKED_EMAIL = "locked@sportsmedia.example";

// ─── Live News: items that arrive ~40 s after the app loads ───────────────
export const arrivals: NewsItem[] = (
  [
  { id: "it-a1", sourceId: "src-leaguemedia", headline: "Continental League confirms Matchweek 16 kickoff times", url: "https://leaguemedia.example/f/mw16", publishedAt: t("10:31"), receivedAt: t("10:31"), league: "Continental League", language: "en", evidenceCount: 1, status: "new" },
  { id: "it-a2", sourceId: "src-statsrelay", headline: "Ashford Vale 0, Millbrook Wanderers 0 — half time", url: "https://statsrelay.example/m/cl-15-07", publishedAt: t("10:31"), receivedAt: t("10:31"), league: "Continental League", language: "en", evidenceCount: 1, status: "new" },
  { id: "it-a3", sourceId: "src-agency", headline: "Kingsport County appoint interim head coach", url: "https://agency.example/a/88830", publishedAt: t("10:30"), receivedAt: t("10:31"), league: "Continental League", language: "en", evidenceCount: 1, status: "developing", restricted: { reason: "Licensed for reference only", reuseBlocked: true } },
  ] as NewsItem[]
).map((it, i) => ({ ...it, receivedAt: new Date(Date.parse(it.receivedAt) + (40 + i * 2) * 1000).toISOString() }));

// ─── Older items (before the default 2 h freshness window) for pagination ─
const CLUBS = ["Ashford Vale", "Millbrook Wanderers", "Kingsport County", "Harbor Athletic", "Westbrook FC", "Lakeside Town", "Riverside Rovers", "North City", "East United"];
const HEADLINES = [
  (a: string, b: string) => `${a} name unchanged squad to face ${b}`,
  (a: string) => `${a} confirm stadium roof repairs complete`,
  (a: string, b: string) => `${a} and ${b} agree friendly for January`,
  (a: string) => `${a} youth side reach regional cup semi-final`,
  (a: string) => `${a} publish injury update ahead of Matchweek 16`,
  (a: string, b: string) => `Referee named for ${a} v ${b}`,
];
const SRC = ["src-statsrelay", "src-leaguemedia", "src-agency", "src-northcity", "src-harbor"];
export const olderItems: NewsItem[] = Array.from({ length: 51 }, (_, i) => {
  const a = CLUBS[i % CLUBS.length]!;
  const b = CLUBS[(i + 3) % CLUBS.length]!;
  const received = Date.parse(t("08:20")) - i * 17 * 60_000;
  const statuses = ["new", "in_story", "developing", "dismissed", "new"] as const;
  return {
    id: `it-o${i + 1}`,
    sourceId: SRC[i % SRC.length]!,
    headline: HEADLINES[i % HEADLINES.length]!(a, b),
    url: `https://feed.example/items/${9000 + i}`,
    publishedAt: new Date(received - 3 * 60_000).toISOString(),
    receivedAt: new Date(received).toISOString(),
    league: i % 7 === 6 ? "Coastal Cup" : "Continental League",
    language: i % 11 === 10 ? "es" : "en",
    clusterSize: i % 4 === 0 ? 2 + (i % 3) : undefined,
    evidenceCount: 1 + (i % 3),
    status: statuses[i % statuses.length]!,
  } satisfies NewsItem;
});

// ─── Stories ──────────────────────────────────────────────────────────────
const ev = (id: string, sourceId: string, sourceName: string, tier: 1 | 2 | 3, url: string, note: string, pub: string, rights: Story["evidence"][number]["rights"]) => ({
  id, sourceId, sourceName, tier, url, note, publishedAt: t(pub), fetchedAt: t(pub), rights,
});

export const extraStories: Story[] = [
  {
    id: "ST-2040", title: "Harbor Athletic manager departure reported", sport: "football", league: "Continental League", category: "news",
    status: "researching", confidence: 0.38, createdAt: t("10:12"), itemIds: ["it-2"],
    claims: [{ id: "c40-1", text: "Harbor Athletic manager will leave the club", state: "single_source", evidenceIds: ["e40-1"], note: "Agency Wire only · tier 2 · needs corroboration", excludedFromDrafts: true }],
    evidence: [ev("e40-1", "src-agency", "Agency Wire", 2, "https://agency.example/a/88812", "Report citing unnamed sources. Licensed for reference only.", "10:09", "metadata_only")],
  },
  {
    id: "ST-2038", title: "Conflicting kickoff time for Westbrook v Lakeside", sport: "football", league: "Continental League", category: "preview", eventId: "CL-2026-16-02",
    status: "disputed", confidence: 0.55, createdAt: t("09:58"), itemIds: ["it-3"],
    claims: [
      { id: "c38-1", text: "Fixture: Westbrook FC v Lakeside Town, Continental League Matchweek 16, Sat 12 Dec", state: "verified", evidenceIds: ["e38-1", "e38-2"], excludedFromDrafts: false },
      { id: "c38-2", text: "Venue: Westbrook Park", state: "verified", evidenceIds: ["e38-1", "e38-2"], excludedFromDrafts: false },
      { id: "c38-3", text: "Kickoff time: 15:30 (Club Press RSS — Westbrook) vs 15:00 (League Media API)", state: "disputed", evidenceIds: ["e38-1", "e38-2"], note: "2 sources disagree · keep kickoff time out of copy until confirmed", excludedFromDrafts: true },
    ],
    evidence: [
      ev("e38-1", "src-northcity", "Club Press RSS — Westbrook", 1, "https://westbrook.example/news/kickoff", "Club notice moving kickoff to 15:30.", "09:55", "link_only"),
      ev("e38-2", "src-leaguemedia", "League Media API", 1, "https://leaguemedia.example/f/cl-16-02", "Official fixture list still shows 15:00.", "09:40", "facts_and_data"),
    ],
  },
  {
    id: "ST-2039", title: "Riverside Rovers sign goalkeeper on loan", sport: "football", league: "Continental League", category: "transfer",
    status: "verified", confidence: 0.9, assigneeId: "u-sam", createdAt: t("09:40"), itemIds: ["it-4"],
    claims: [
      { id: "c39-1", text: "Riverside Rovers sign goalkeeper A. Mensah on a season-long loan from Harbor Athletic", state: "verified", evidenceIds: ["e39-1", "e39-2"], excludedFromDrafts: false },
      { id: "c39-2", text: "Loan has no option to buy", state: "verified", evidenceIds: ["e39-1"], excludedFromDrafts: false },
    ],
    evidence: [
      ev("e39-1", "src-leaguemedia", "League Media API", 1, "https://leaguemedia.example/t/5521", "Registered loan transfer record.", "09:38", "facts_and_data"),
      ev("e39-2", "src-northcity", "Club Press RSS — Riverside", 1, "https://riverside.example/news/loan", "Club statement link.", "09:45", "link_only"),
    ],
  },
  {
    id: "ST-2035", title: "Matchweek 15 table: top four unchanged", sport: "football", league: "Continental League", category: "stats",
    status: "verified", confidence: 0.97, assigneeId: "u-dana", createdAt: t("09:31"), itemIds: [],
    claims: [{ id: "c35-1", text: "Top four after Matchweek 15: North City, Riverside Rovers, Westbrook FC, East United", state: "verified", evidenceIds: ["e35-1"], excludedFromDrafts: false }],
    evidence: [ev("e35-1", "src-statsrelay", "StatsRelay API", 1, "https://statsrelay.example/t/cl-15", "Structured league table.", "09:30", "facts_and_data")],
  },
  {
    id: "ST-2033", title: "Preview: Westbrook v Lakeside (kickoff TBC)", sport: "football", league: "Continental League", category: "preview", eventId: "CL-2026-16-02",
    status: "verified", confidence: 0.8, assigneeId: "u-sam", createdAt: t("09:20"), itemIds: [],
    claims: [{ id: "c33-1", text: "Westbrook FC host Lakeside Town at Westbrook Park on Sat 12 Dec", state: "verified", evidenceIds: ["e33-1"], excludedFromDrafts: false }],
    evidence: [ev("e33-1", "src-leaguemedia", "League Media API", 1, "https://leaguemedia.example/f/cl-16-02", "Official fixture record.", "09:10", "facts_and_data")],
  },
  {
    id: "ST-2030", title: "Weekend roundup — five things we learned", sport: "football", league: "Continental League", category: "news",
    status: "verified", confidence: 0.92, assigneeId: "u-lee", createdAt: t("08:50"), itemIds: [],
    claims: [{ id: "c30-1", text: "Matchweek 15 results from all six Continental League fixtures", state: "verified", evidenceIds: ["e30-1"], excludedFromDrafts: false }],
    evidence: [ev("e30-1", "src-statsrelay", "StatsRelay API", 1, "https://statsrelay.example/r/cl-15", "Structured results feed.", "08:40", "facts_and_data")],
  },
  {
    id: "ST-2042", title: "North City v Harbor Athletic preview", sport: "football", league: "Continental League", category: "preview",
    status: "researching", confidence: 0.5, assigneeId: "u-dana", createdAt: t("09:05"), itemIds: [],
    claims: [{ id: "c42-1", text: "North City host Harbor Athletic in Matchweek 16", state: "single_source", evidenceIds: ["e42-1"], note: "League Media only · awaiting club confirmation", excludedFromDrafts: true }],
    evidence: [ev("e42-1", "src-leaguemedia", "League Media API", 1, "https://leaguemedia.example/f/cl-16-05", "Provisional fixture record.", "09:03", "facts_and_data")],
  },
];

// ─── Drafts behind the other approvals ────────────────────────────────────
const pv = (platform: PlatformVersion["platform"], caption: string, accountId: string, altText?: string): PlatformVersion => ({
  platform, accountId, captionOptions: [caption], caption, altText, charCount: caption.length,
  charLimit: platform === "x" ? 280 : platform === "instagram" ? 2200 : 63206, valid: true, problems: [],
});

function rev(id: string, number: number, status: Revision["status"], headline: string, summary: string, category: Revision["category"], platforms: PlatformVersion[], createdBy: string, at: string, creative?: Revision["creative"]): Revision {
  return {
    id, number, status, locked: status !== "draft", headline, summary, category, language: "en-GB", tone: "neutral",
    hashtags: ["#ContinentalLeague"], attribution: "Data: League Media", platforms, creative, createdBy, createdAt: t(at), version: 1, updatedAt: t(at),
  };
}

export const extraDrafts: Draft[] = [
  {
    id: "dr-2039", storyId: "ST-2039", currentRevisionId: "rev-2039-1", serverSavedAt: t("10:13"),
    revisions: [rev("rev-2039-1", 1, "in_review", "Riverside Rovers complete goalkeeper loan", "Riverside Rovers have signed goalkeeper A. Mensah on a season-long loan from Harbor Athletic.", "transfer", [
      pv("x", "CONFIRMED | Riverside Rovers sign goalkeeper A. Mensah on a season-long loan from Harbor Athletic. #ContinentalLeague", "acc-x", "Transfer graphic: A. Mensah, Harbor Athletic to Riverside Rovers, confirmed"),
      pv("facebook", "Riverside Rovers have completed the season-long loan signing of goalkeeper A. Mensah from Harbor Athletic. The deal has no option to buy.", "acc-fb"),
    ], "u-sam", "10:12", { templateId: "transfer", fields: { status: "confirmed", player: "A. Mensah", fromClub: "Harbor Athletic", toClub: "Riverside Rovers", detail: "Season-long loan confirmed by both clubs.", source: "Source: club statements" }, render: { id: "r-2039", templateId: "transfer", templateVersion: "1.0", ratio: "1:1", width: 1080, height: 1080, status: "ready", sizeBytes: 388000, renderedAt: t("10:12") } })],
  },
  {
    id: "dr-2035", storyId: "ST-2035", currentRevisionId: "rev-2035-1", serverSavedAt: t("10:00"),
    revisions: [rev("rev-2035-1", 1, "in_review", "Matchweek 15 table: top four unchanged", "North City stay top after Matchweek 15; the top four is unchanged.", "stats", [
      pv("instagram", "Matchweek 15 is done and the top four hasn't moved. North City stay top. #ContinentalLeague", "acc-ig", "League table graphic: top four after Matchweek 15"),
    ], "u-dana", "09:58", { templateId: "breaking", fields: { label: "OFFICIAL", headline: "Top four unchanged after Matchweek 15", sub: "North City stay top of the Continental League.", date: "SUN 6 DEC 2026", source: "Data: StatsRelay" }, render: { id: "r-2035", templateId: "breaking", templateVersion: "1.1", ratio: "4:5", width: 1080, height: 1350, status: "ready", sizeBytes: 402000, renderedAt: t("09:58") } })],
  },
  {
    id: "dr-2033", storyId: "ST-2033", currentRevisionId: "rev-2033-3", serverSavedAt: t("09:49"),
    revisions: [rev("rev-2033-3", 3, "in_review", "Preview: Westbrook v Lakeside (kickoff TBC)", "Westbrook FC host Lakeside Town at Westbrook Park on Saturday. Kickoff time to be confirmed.", "preview", [
      pv("x", "Matchweek 16 preview: Westbrook FC host Lakeside Town at Westbrook Park on Saturday. Kickoff time to be confirmed. #ContinentalLeague", "acc-x", "Match preview graphic: Westbrook FC v Lakeside Town, Westbrook Park"),
      pv("instagram", "Westbrook FC v Lakeside Town at Westbrook Park this Saturday. Kickoff time to be confirmed. #ContinentalLeague", "acc-ig", "Match preview graphic: Westbrook FC v Lakeside Town, Westbrook Park"),
    ], "u-sam", "09:48", { templateId: "preview", fields: { home: "Westbrook FC", away: "Lakeside Town", competition: "CONTINENTAL LEAGUE · MATCHWEEK 16", kickoff: "TBC", tz: "Kickoff time disputed", date: "SAT 12 DEC", venue: "Westbrook Park" }, render: { id: "r-2033", templateId: "preview", templateVersion: "1.0", ratio: "16:9", width: 1200, height: 675, status: "ready", sizeBytes: 301000, renderedAt: t("09:48") } })],
  },
  {
    id: "dr-2030", storyId: "ST-2030", currentRevisionId: "rev-2030-2", serverSavedAt: t("09:26"),
    revisions: [rev("rev-2030-2", 2, "approved", "Weekend roundup — five things we learned", "Five takeaways from Matchweek 15 of the Continental League.", "news", [
      pv("x", "Weekend roundup: five things we learned from Matchweek 15. #ContinentalLeague", "acc-x", "Roundup graphic"),
      pv("instagram", "Five things we learned from Matchweek 15 of the Continental League. #ContinentalLeague", "acc-ig", "Roundup graphic"),
      pv("facebook", "Five things we learned from Matchweek 15 of the Continental League.", "acc-fb"),
    ], "u-lee", "09:25")],
  },
  {
    id: "dr-2036", storyId: "ST-2035", currentRevisionId: "rev-2036-1", serverSavedAt: t("08:40"),
    revisions: [rev("rev-2036-1", 1, "changes_requested", "Coastal Cup draw: dates confirmed", "The Coastal Cup quarter-final draw dates are confirmed.", "news", [pv("x", "Coastal Cup quarter-final draw dates are confirmed. #CoastalCup", "acc-x")], "u-dana", "08:35")],
  },
  {
    id: "dr-2034", storyId: "ST-2039", currentRevisionId: "rev-2034-1", serverSavedAt: t("08:20"),
    revisions: [rev("rev-2034-1", 1, "changes_requested", "Riverside Rovers goalkeeper: medical complete", "Riverside Rovers' new goalkeeper has completed a medical.", "transfer", [pv("x", "Riverside Rovers' new goalkeeper has completed a medical. #ContinentalLeague", "acc-x")], "u-sam", "08:15")],
  },
];

export const extraApprovals: ApprovalRequest[] = [
  { id: "ap-6", draftId: "dr-2036", revisionId: "rev-2036-1", revisionNumber: 1, title: "Coastal Cup draw: dates confirmed", category: "news", priority: "normal", submittedBy: "u-dana", submittedAt: t("08:36"), assigneeId: "u-priya", targets: ["x"], status: "changes_requested", checks: [], decision: { by: "u-priya", at: t("08:50"), note: "Add the source for the draw date." } },
  { id: "ap-7", draftId: "dr-2034", revisionId: "rev-2034-1", revisionNumber: 1, title: "Riverside Rovers goalkeeper: medical complete", category: "transfer", priority: "low", submittedBy: "u-sam", submittedAt: t("08:16"), assigneeId: "u-marcus", targets: ["x"], status: "changes_requested", checks: [], decision: { by: "u-marcus", at: t("08:30"), note: "Medical isn't confirmed by the club yet." } },
];

/** Starter approvals are patched with assignees so "Assigned to me · 4" holds for Priya. */
export const approvalAssignees: Record<string, string> = { "ap-1": "u-priya", "ap-2": "u-priya", "ap-3": "u-priya", "ap-4": "u-priya", "ap-5": "u-marcus" };

// ─── Media library (rights-cleared picker) ────────────────────────────────
const svgThumb = (a: string, b: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="160" height="120" fill="url(#g)"/><path d="M0 92 L40 70 L80 84 L120 60 L160 74 L160 120 L0 120Z" fill="#15171A" opacity=".35"/></svg>`)}`;

export const mediaAssets: Array<MediaAsset & { title: string }> = [
  { id: "m-1", title: "Westbrook Park exterior, matchday", thumbnailUrl: svgThumb("#2A5C58", "#9CC9C4"), type: "image", width: 3000, height: 2000, ownerId: "u-marcus", sourceUrl: "https://photos.example/westbrook-park", permittedUses: ["editorial", "social"], permittedPlatforms: ["x", "instagram", "facebook"], expiresAt: t("00:00", "2027-06-30"), clearance: "cleared" },
  { id: "m-2", title: "North City crest (licensed logo)", thumbnailUrl: svgThumb("#15171A", "#12A89D"), type: "logo", width: 1024, height: 1024, ownerId: "u-marcus", permittedUses: ["social"], permittedPlatforms: ["x", "instagram", "facebook"], clearance: "cleared", creditRequired: "Logo used with permission of North City" },
  { id: "m-3", title: "Agency Wire match photo", thumbnailUrl: svgThumb("#6B4100", "#F2A93B"), type: "image", width: 4000, height: 2667, ownerId: "u-marcus", sourceUrl: "https://agency.example/p/88801", permittedUses: ["reference"], permittedPlatforms: [], clearance: "blocked" },
  { id: "m-4", title: "Riverside ground, 2025 season", thumbnailUrl: svgThumb("#5B5F66", "#CFCFC8"), type: "image", width: 2400, height: 1600, ownerId: "u-marcus", permittedUses: ["editorial", "social"], permittedPlatforms: ["x", "facebook"], expiresAt: t("00:00", "2026-11-30"), clearance: "expired" },
];

// ─── Activity ─────────────────────────────────────────────────────────────
export const activity: ActivityEntry[] = [
  { id: "a1", actorId: "u-dana", actorLabel: "Dana (Editor)", action: "submitted “North City 2–1 East United” for review", subject: { type: "draft", id: "dr-2041", label: "North City 2–1 East United" }, at: t("10:27"), correlationId: "c-7f1a" },
  { id: "a2", actorId: "system", actorLabel: "System", action: "Instagram delivery failed for “Weekend roundup” — retry wait", subject: { type: "delivery", id: "j4", label: "Weekend roundup" }, at: t("10:06"), correlationId: "c-7e90" },
  { id: "a3", actorId: "u-priya", actorLabel: "Priya (Approver)", action: "approved revision 3 of “Match preview: Westbrook v Lakeside”", subject: { type: "approval", id: "ap-4", label: "Match preview" }, at: t("09:51"), correlationId: "c-7e41" },
  { id: "a4", actorId: "system", actorLabel: "System", action: "Source “Club Press RSS — Harbor” unreachable since 09:20", subject: { type: "source", id: "src-harbor", label: "Club Press RSS — Harbor" }, at: t("09:22"), correlationId: "c-7d02" },
  { id: "a5", actorId: "u-sam", actorLabel: "Sam (Editor)", action: "merged 6 items into “Riverside Rovers loan signing”", subject: { type: "story", id: "ST-2039", label: "Riverside Rovers loan signing" }, at: t("09:14"), correlationId: "c-7c77" },
];

export const extraNotifications: AppNotification[] = [];

export const defaultPrefs = (): NotificationPrefs => ({
  events: {
    assigned: { inApp: true, email: true, push: true },
    approval_requested: { inApp: true, email: false, push: true },
    changes_or_rejected: { inApp: true, email: true, push: false },
    story_state: { inApp: true, email: false, push: false },
    delivery_failed: { inApp: true, email: true, push: true, inAppLocked: true },
    source_unreachable: { inApp: true, email: true, push: false },
    token_expiring: { inApp: true, email: true, push: false, inAppLocked: true },
  },
  quietHours: { enabled: true, start: "23:00", end: "07:00" },
  emailDigest: "daily",
});

export interface SessionRecord { id: string; device: string; meta: string; current: boolean }
export const sessions: SessionRecord[] = [
  { id: "s-1", device: "Chrome on macOS", meta: "Chicago, US · active now", current: true },
  { id: "s-2", device: "Sports Media app on iPhone", meta: "Chicago, US · 2 h ago", current: false },
  { id: "s-3", device: "Firefox on Windows", meta: "Newsroom desk 3 · 3 days ago", current: false },
];

/** Totals outside the visible job window (earlier today / later this week), so tiles match the designs. */
export const backgroundTotals = { scheduled: 11, publishedToday: 20, ingestedItems: 412, sourceCount: 14, uniqueStories: 58, duplicatesGrouped: 354, newItemsUnseen: 24 };
