// Fictional sample data matching the designs. All teams, players, sources and people are
// invented. Times are UTC; the designs show them in America/Chicago (UTC−6),
// so 16:24Z renders as 10:24 CST. "Today" in the designs is Sun 6 Dec 2026.
import type {
  User, Source, NewsItem, Story, Draft, ApprovalRequest, DeliveryJob, SocialAccount,
  AppNotification, ScheduledPost, PublishingState, Invitation,
} from "../types/domain";

const t = (hhmm: string, day = "2026-12-06") => {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCHours(h + 6, m); // CST → UTC
  return d.toISOString();
};

export const users: User[] = [
  { id: "u-priya", fullName: "Priya Raman", displayName: "Priya R.", email: "priya@sportsmedia.example", role: "approver", desk: "Football", timeZone: "America/Chicago", twoFactorEnabled: true, status: "active" },
  { id: "u-dana", fullName: "Dana Kowalski", displayName: "Dana K.", email: "dana@sportsmedia.example", role: "editor", desk: "Football", timeZone: "America/Chicago", twoFactorEnabled: true, status: "active" },
  { id: "u-sam", fullName: "Sam Okafor", displayName: "Sam O.", email: "sam@sportsmedia.example", role: "editor", desk: "Football", timeZone: "America/Chicago", twoFactorEnabled: true, status: "active" },
  { id: "u-lee", fullName: "Lee Walsh", displayName: "Lee W.", email: "lee@sportsmedia.example", role: "editor", desk: "Football", timeZone: "Europe/London", twoFactorEnabled: false, status: "active" },
  { id: "u-marcus", fullName: "Marcus Tan", displayName: "Marcus T.", email: "marcus@sportsmedia.example", role: "owner", timeZone: "America/Chicago", twoFactorEnabled: true, status: "active" },
];
export const currentUserId = "u-priya";

export const invitation: Invitation = {
  token: "inv_demo_123", email: "dana@sportsmedia.example", role: "editor", desk: "Football",
  invitedBy: { id: "u-priya", displayName: "Priya R." }, expiresAt: t("10:00", "2026-12-12"), state: "pending",
};

export const sources: Source[] = [
  { id: "src-statsrelay", name: "StatsRelay API", type: "api", sport: "football", language: "en", tier: 1, rights: "facts_and_data", allowedFields: ["headline", "link", "timestamps", "summary"], pollIntervalSec: 300, credentialRef: "vault:sources/statsrelay", enabled: true, lastSuccessAt: t("10:30"), nextRunAt: t("10:35"), health: "ok" },
  { id: "src-leaguemedia", name: "League Media API", type: "api", sport: "football", language: "en", tier: 1, rights: "facts_and_data", allowedFields: ["headline", "link", "timestamps", "summary"], pollIntervalSec: 300, credentialRef: "vault:sources/league-media", enabled: true, lastSuccessAt: t("10:30"), nextRunAt: t("10:35"), health: "ok" },
  { id: "src-harbor", name: "Club Press RSS — Harbor", type: "rss", url: "https://harbor-athletic.example/press/rss", sport: "football", language: "en", tier: 1, rights: "link_and_headline", allowedFields: ["headline", "link", "timestamps", "summary"], pollIntervalSec: 300, credentialRef: "vault:sources/harbor-rss", retentionNotes: "Link and headline reuse allowed. Delete item text after 24 h per club terms.", enabled: true, lastSuccessAt: t("09:18"), lastErrorAt: t("10:30"), lastError: "HTTP 503 from the feed host", nextRunAt: t("10:40"), health: "failing" },
  { id: "src-northcity", name: "Club Press RSS — North City", type: "rss", sport: "football", language: "en", tier: 1, rights: "link_and_headline", allowedFields: ["headline", "link", "timestamps"], enabled: true, lastSuccessAt: t("10:28"), nextRunAt: t("10:33"), health: "ok" },
  { id: "src-agency", name: "Agency Wire", type: "api", sport: "football", language: "en", tier: 2, rights: "metadata_only", allowedFields: ["headline", "link", "timestamps"], enabled: true, lastSuccessAt: t("10:29"), nextRunAt: t("10:34"), health: "ok" },
  { id: "src-regional", name: "Regional Sports Desk", type: "manual", sport: "football", language: "en", tier: 3, rights: "reference_only", allowedFields: ["headline", "link"], enabled: false, health: "disabled" },
];

export const newsItems: NewsItem[] = [
  { id: "it-1", sourceId: "src-statsrelay", headline: "Full time: North City 2, East United 1", url: "https://statsrelay.example/m/cl-15-04", publishedAt: t("10:23"), receivedAt: t("10:24"), league: "Continental League", language: "en", clusterId: "cl-1", clusterSize: 6, evidenceCount: 3, status: "new", storyId: "ST-2041" },
  { id: "it-2", sourceId: "src-agency", headline: "Harbor Athletic manager set to leave, reports say", url: "https://agency.example/a/88812", publishedAt: t("10:09"), receivedAt: t("10:12"), league: "Continental League", language: "en", clusterId: "cl-2", clusterSize: 3, evidenceCount: 1, status: "developing", restricted: { reason: "Licensed for reference only", reuseBlocked: true } },
  { id: "it-3", sourceId: "src-northcity", headline: "Westbrook v Lakeside kickoff moved to 15:30", url: "https://westbrook.example/news/kickoff", publishedAt: t("09:55"), receivedAt: t("09:58"), league: "Continental League", language: "en", clusterId: "cl-3", conflicting: true, evidenceCount: 2, status: "conflicting" },
  { id: "it-4", sourceId: "src-leaguemedia", headline: "Riverside Rovers complete goalkeeper loan", url: "https://leaguemedia.example/t/5521", publishedAt: t("09:38"), receivedAt: t("09:40"), league: "Continental League", language: "en", clusterId: "cl-4", clusterSize: 7, evidenceCount: 2, status: "in_story", storyId: "ST-2039" },
  { id: "it-5", sourceId: "src-statsrelay", headline: "Matchweek 15 table after Saturday results", url: "https://statsrelay.example/t/cl-15", publishedAt: t("09:30"), receivedAt: t("09:31"), league: "Continental League", language: "en", evidenceCount: 1, status: "new" },
  { id: "it-6", sourceId: "src-agency", headline: "East United striker trains alone ahead of fixture", url: "https://agency.example/a/88790", publishedAt: t("09:05"), receivedAt: t("09:12"), league: "Continental League", language: "en", evidenceCount: 1, status: "developing" },
  { id: "it-7", sourceId: "src-regional", headline: "Lakeside Town ticket price update", url: "https://lakeside.example/tickets", publishedAt: t("08:45"), receivedAt: t("08:47"), league: "Continental League", language: "en", evidenceCount: 1, status: "dismissed" },
];

export const stories: Story[] = [
  {
    id: "ST-2041", title: "North City 2–1 East United: final score", sport: "football", league: "Continental League",
    category: "result", eventId: "CL-2026-15-04", status: "verified", confidence: 0.94, assigneeId: "u-dana",
    createdAt: t("10:24"), itemIds: ["it-1"],
    claims: [
      { id: "c1", text: "Final score: North City 2, East United 1", state: "verified", evidenceIds: ["e1", "e2", "e3"], excludedFromDrafts: false },
      { id: "c2", text: "Competition: Continental League, Matchweek 15, played Sat 5 Dec", state: "verified", evidenceIds: ["e2"], excludedFromDrafts: false },
      { id: "c3", text: "North City goals: 34′ and late winner; East United goal: 61′", state: "verified", evidenceIds: ["e1", "e2"], excludedFromDrafts: false },
      { id: "c4", text: "Winning goal minute: 88′ (StatsRelay) vs 87′ (Agency Wire)", state: "disputed", evidenceIds: ["e1", "e3"], note: "2 sources disagree · keep minute out of copy or pick a source", excludedFromDrafts: true },
      { id: "c5", text: "Attendance: 31,240", state: "single_source", evidenceIds: ["e3"], note: "Agency Wire only · not corroborated", excludedFromDrafts: true },
    ],
    evidence: [
      { id: "e1", sourceId: "src-statsrelay", sourceName: "StatsRelay API", tier: 1, url: "https://statsrelay.example/m/cl-15-04", note: "Structured match result with goal events and lineups.", publishedAt: t("10:23"), fetchedAt: t("10:24"), rights: "facts_and_data" },
      { id: "e2", sourceId: "src-leaguemedia", sourceName: "League Media API", tier: 1, url: "https://leaguemedia.example/m/cl-15-04", note: "Official fixture record and result confirmation.", publishedAt: t("10:25"), fetchedAt: t("10:26"), rights: "facts_and_data" },
      { id: "e3", sourceId: "src-agency", sourceName: "Agency Wire", tier: 2, url: "https://agency.example/a/88801", note: "Match report. Text and photos are licensed for reference only.", publishedAt: t("10:21"), fetchedAt: t("10:22"), rights: "metadata_only" },
      { id: "e4", sourceId: "src-northcity", sourceName: "Club Press RSS — North City", tier: 1, url: "https://northcity.example/news/ft", note: "Club statement link. Feed expired content after 24 h.", publishedAt: t("10:30"), fetchedAt: t("10:31"), rights: "link_only" },
    ],
  },
];

export const drafts: Draft[] = [
  {
    id: "dr-2041", storyId: "ST-2041", currentRevisionId: "rev-2041-2", serverSavedAt: t("10:29"),
    revisions: [{
      id: "rev-2041-2", number: 2, status: "in_review", locked: true,
      headline: "North City edge East United 2–1",
      summary: "North City beat East United 2–1 in Matchweek 15. East United levelled on 61 minutes before a late winner.",
      category: "result", language: "en-GB", tone: "neutral", hashtags: ["#ContinentalLeague", "#NorthCity"],
      attribution: "Data: StatsRelay, League Media",
      platforms: [
        { platform: "x", accountId: "acc-x", captionOptions: [
          "FULL TIME | North City 2–1 East United. A late winner settles it in Matchweek 15 of the Continental League. #ContinentalLeague",
          "North City take all three points, beating East United 2–1 in a tight Continental League meeting. #NorthCity",
          "Result: North City 2, East United 1. East United levelled after the break before a late North City goal decided it.",
        ], caption: "FULL TIME | North City 2–1 East United. A late winner settles it in Matchweek 15 of the Continental League. #ContinentalLeague", altText: "Score card: Full time, North City 2, East United 1", charCount: 128, charLimit: 280, valid: true, problems: [] },
        { platform: "instagram", accountId: "acc-ig", captionOptions: [], caption: "Full time in the Continental League. North City 2–1 East United.\n\nA first-half opener, an East United reply on 61 minutes, and a late winner for the hosts. #ContinentalLeague #NorthCity", altText: "Score card: Full time, North City 2, East United 1", charCount: 176, charLimit: 2200, valid: true, problems: [] },
        { platform: "facebook", accountId: "acc-fb", captionOptions: [], caption: "North City beat East United 2–1 in the Continental League on Saturday, with a late goal deciding the match after East United had levelled on 61 minutes.", charCount: 161, charLimit: 63206, valid: true, problems: [] },
      ],
      creative: { templateId: "full_time", fields: { home: "North City", away: "East United", homeScore: "2", awayScore: "1", competition: "CONTINENTAL LEAGUE · MATCHWEEK 15", date: "SAT 5 DEC 2026" },
        render: { id: "r-1", templateId: "full_time", templateVersion: "1.2", ratio: "4:5", width: 1080, height: 1350, status: "ready", sizeBytes: 421888, renderedAt: t("10:29") } },
      createdBy: "u-dana", createdAt: t("10:27"),
    }],
  },
];

export const approvals: ApprovalRequest[] = [
  { id: "ap-1", draftId: "dr-2041", revisionId: "rev-2041-2", title: "North City edge East United 2–1", category: "result", priority: "high", submittedBy: "u-dana", submittedAt: t("10:29"), assigneeId: "u-priya", targets: ["x", "instagram", "facebook"], status: "pending",
    checks: [
      { key: "verification", label: "Verification", passed: true, blocking: true, detail: "Verified · 94% · 3 independent sources" },
      { key: "rights", label: "Rights", passed: true, blocking: true, detail: "Text-only graphic" },
      { key: "duplicate", label: "Duplicate check", passed: true, blocking: true, detail: "No match in the last 24 h" },
      { key: "sources", label: "Excluded claim", passed: true, blocking: false, detail: "1 disputed · goal minute kept out" },
    ] },
  { id: "ap-2", draftId: "dr-2039", revisionId: "rev-2039-1", title: "Riverside Rovers complete goalkeeper loan", category: "transfer", priority: "high", submittedBy: "u-sam", submittedAt: t("10:13"), targets: ["x", "facebook"], status: "pending", checks: [] },
  { id: "ap-3", draftId: "dr-2035", revisionId: "rev-2035-1", title: "Matchweek 15 table: top four unchanged", category: "stats", priority: "normal", submittedBy: "u-dana", submittedAt: t("10:00"), targets: ["instagram"], status: "pending", checks: [] },
  { id: "ap-4", draftId: "dr-2033", revisionId: "rev-2033-3", title: "Preview: Westbrook v Lakeside (kickoff TBC)", category: "preview", priority: "normal", submittedBy: "u-sam", submittedAt: t("09:49"), targets: ["x", "instagram"], status: "pending", checks: [] },
  { id: "ap-5", draftId: "dr-2030", revisionId: "rev-2030-2", title: "Weekend roundup — five things we learned", category: "news", priority: "low", submittedBy: "u-lee", submittedAt: t("09:26"), targets: ["facebook"], status: "pending", checks: [] },
];

export const accounts: SocialAccount[] = [
  { id: "acc-x", platform: "x", displayName: "X", handle: "@sportsmedia", environment: "production", capabilities: ["Post text", "Attach media", "Read post metrics"], tokenHealth: "valid", tokenExpiresAt: t("09:00", "2027-02-02"), lastTestAt: t("09:00"), lastTestResult: "passed", paused: false, scheduledCount: 12 },
  { id: "acc-ig", platform: "instagram", displayName: "Instagram professional", handle: "sportsmedia · Business account", environment: "production", capabilities: ["Publish images & carousels", "Read insights"], tokenHealth: "rejected", tokenExpiresAt: t("09:00", "2026-12-09"), lastTestAt: t("10:06"), lastTestResult: "failed", lastTestError: "code 190", paused: false, scheduledCount: 4 },
  { id: "acc-fb", platform: "facebook", displayName: "Facebook Page", handle: "Sports Media · Page", environment: "production", capabilities: ["Publish posts & photos", "Read Page insights"], tokenHealth: "valid", tokenExpiresAt: t("09:00", "2027-01-16"), lastTestAt: t("09:00"), lastTestResult: "passed", paused: false, scheduledCount: 9 },
];

export const deliveryJobs: DeliveryJob[] = [
  { id: "j1", postId: "rev-2041-2", postTitle: "North City 2–1 East United", accountId: "acc-x", platform: "x", plannedAt: t("10:45"), attempts: 1, status: "publishing", retryEligible: false },
  { id: "j2", postId: "rev-2030-2", postTitle: "Weekend roundup", accountId: "acc-x", platform: "x", plannedAt: t("10:05"), attempts: 1, status: "published", externalPostId: "1867…0421", externalUrl: "https://x.example/sportsmedia/1867", retryEligible: false },
  { id: "j3", postId: "rev-2030-2", postTitle: "Weekend roundup", accountId: "acc-fb", platform: "facebook", plannedAt: t("10:05"), attempts: 1, status: "published", externalPostId: "10229…553", retryEligible: false },
  { id: "j4", postId: "rev-2030-2", postTitle: "Weekend roundup", accountId: "acc-ig", platform: "instagram", plannedAt: t("10:05"), attempts: 3, status: "failed", lastError: "Token rejected (190). Reconnect, then retry.", retryEligible: false },
  { id: "j5", postId: "rev-2035-1", postTitle: "Matchweek 15 table", accountId: "acc-x", platform: "x", plannedAt: t("08:30"), attempts: 1, status: "unknown", lastError: "Timed out after send · reconciling", retryEligible: false },
  { id: "j6", postId: "rev-2035-1", postTitle: "Matchweek 15 table", accountId: "acc-ig", platform: "instagram", plannedAt: t("08:30"), attempts: 1, status: "published", externalPostId: "1798…2210", retryEligible: false },
  { id: "j7", postId: "rev-2033-3", postTitle: "Preview: Westbrook v Lakeside", accountId: "acc-x", platform: "x", plannedAt: t("11:15"), attempts: 0, status: "scheduled", lastError: "Waiting · kickoff time disputed", retryEligible: false },
  { id: "j8", postId: "rev-2001-1", postTitle: "Old fixture graphic", accountId: "acc-fb", platform: "facebook", plannedAt: t("07:00"), attempts: 0, status: "cancelled", lastError: "Cancelled by Priya R. · superseded revision", retryEligible: false },
];

export const publishingState: PublishingState = { globalPaused: false, heldJobs: 12, inFlightJobs: 1 };

export const scheduled: ScheduledPost[] = [
  { id: "sp1", title: "Matchweek 15 table", at: t("08:30"), targets: ["instagram"], status: "published", revisionId: "rev-2035-1" },
  { id: "sp2", title: "Weekend roundup", at: t("10:05"), targets: ["x", "instagram", "facebook"], status: "partial", revisionId: "rev-2030-2" },
  { id: "sp3", title: "North City 2–1 East United", at: t("10:45"), targets: ["x", "instagram", "facebook"], status: "scheduled", revisionId: "rev-2041-2" },
  { id: "sp4", title: "Preview: Westbrook v Lakeside", at: t("11:15"), targets: ["x", "instagram"], status: "scheduled", revisionId: "rev-2033-3" },
  { id: "sp5", title: "Matchweek 15 team of the week", at: t("09:00", "2026-12-07"), targets: ["instagram"], status: "scheduled", revisionId: "rev-x1" },
  { id: "sp6", title: "Riverside Rovers loan signing", at: t("18:00", "2026-12-07"), targets: ["x", "facebook"], status: "scheduled", revisionId: "rev-2039-1" },
  { id: "sp7", title: "Player comparison: top scorers", at: t("12:00", "2026-12-08"), targets: ["x", "instagram"], status: "scheduled", revisionId: "rev-x2" },
  { id: "sp8", title: "Matchweek 16 previews", at: t("17:30", "2026-12-10"), targets: ["x", "instagram", "facebook"], status: "scheduled", revisionId: "rev-x3" },
  { id: "sp9", title: "Matchday countdown", at: t("08:00", "2026-12-12"), targets: ["x"], status: "scheduled", revisionId: "rev-x4" },
];

export const notifications: AppNotification[] = [
  { id: "n1", kind: "failures", title: "Instagram delivery failed", body: "for “Weekend roundup”. X and Facebook published.", createdAt: t("10:06"), read: false, action: { label: "Open queue", href: "/queue" } },
  { id: "n2", kind: "approvals", title: "Dana K. submitted for review:", body: "“North City edge East United 2–1”.", createdAt: t("10:29"), read: false, action: { label: "Review", href: "/approvals/ap-1" } },
  { id: "n3", kind: "mentions", title: "Sam O. mentioned you", body: "on Riverside Rovers loan: “Priya, club statement is live — ok to verify?”", createdAt: t("09:47"), read: false, action: { label: "Reply", href: "/stories/ST-2039" } },
  { id: "n4", kind: "system", title: "Source unreachable:", body: "Club Press RSS — Harbor (HTTP 503 since 09:20).", createdAt: t("09:22"), read: true, action: { label: "View source", href: "/sources?id=src-harbor" } },
  { id: "n5", kind: "system", title: "Instagram token expires in 3 days.", body: "Reconnect to keep scheduled posts going.", createdAt: t("08:00"), read: true, action: { label: "Reconnect", href: "/accounts" } },
  { id: "n6", kind: "approvals", title: "You approved", body: "“Matchweek 15 table” · published to Instagram.", createdAt: t("18:12", "2026-12-05"), read: true },
  { id: "n7", kind: "failures", title: "X result unknown", body: "for “Matchweek 15 table”. Reconcile before retrying.", createdAt: t("08:31", "2026-12-05"), read: true, action: { label: "Reconcile", href: "/queue" } },
];

export const overviewKpis = {
  range: "today" as const, refreshedAt: t("10:31"),
  ingestedItems: 412, sourceCount: 14, uniqueStories: 58, duplicatesGrouped: 354,
  pendingApprovals: 7, highPriority: 2, scheduledPosts: 12, nextScheduledAt: t("11:15"),
  published: 23, accountsPublished: 3, failedDeliveries: 2,
};
