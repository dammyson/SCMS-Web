# Build spec — screens, routes, behavior

Screenshot numbers refer to `design/screenshots/`. Source files are in `design/source/`.

## 0. Global

### App shell (`Sidebar.dc.html`, `TopBar.dc.html`; screenshots 18, 19)

**Sidebar** — graphite `#15171A`, 240 px, collapsible to a 72 px icon rail (button top-right),
drawer below 1024 px. Groups and items:

| Group | Items → route |
|---|---|
| Workspace | Overview `/` · Live News `/news` (count badge = new items) · Stories `/stories` · Content Studio `/studio` |
| Publishing | Approvals `/approvals` (count) · Calendar `/calendar` · Publish Queue `/queue` (count = failed + unknown) · Social Accounts `/accounts` |
| Assets | Templates `/templates` · Media Library `/media` · Brand Settings `/brand` |
| Administration | Sources `/sources` · Sports & Leagues `/leagues` · Automation `/automation` · Users & Roles `/users` · Activity Log `/activity` |
| Reporting | Analytics `/analytics` · Integration Health `/health` · Usage & Cost `/usage` |

Active item: `aria-current="page"`, bg `#2A2D32`, white, 600. Footer: avatar, name, role,
sign-out icon button → `/login`.

Routes not yet designed (Templates, Media, Brand, Leagues, Automation, Users, Activity,
Analytics, Health, Usage) get a placeholder page using the shell + `EmptyState`
("Designed in a later phase") so navigation never 404s.

**Top bar** — 64 px, white, bottom border. Left: search field that opens the command
palette (click, focus, or ⌘K / Ctrl+K anywhere). Right, in order:
1. Publishing status pill — "Publishing live" (green) + "Pause all" outline-red button,
   **or** when paused: red pill "Publishing paused globally" + "Resume…" button.
2. Time zone chip `CST · UTC−6` (tooltip: full IANA name).
3. Bell icon button with unread count → `/notifications` (desktop may open a popover
   preview of the latest 5 with "View all").
4. Avatar menu (DropdownMenu): Settings, Notifications, Keyboard shortcuts, Sign out.

### Status badge (screenshot 17 shows all)

| Domain | Status → label · tone · dot |
|---|---|
| Story | new → New · blue · circle; researching → Researching · amber · rsquare; verified → Verified · green · circle; disputed → Disputed · red · square; rejected → Rejected · grey · circle |
| Draft | draft · grey; in_review → In review · blue; changes_requested → Changes requested · amber · rsquare; approved · green; superseded · grey |
| Delivery | scheduled · blue; queued · blue; publishing · teal; published · green; retry_wait → Retry wait · amber · rsquare; failed · red · square; unknown · amber · rsquare; cancelled · grey |

Tones (bg / fg): green `#E7F4EA/#1E6B34`, amber `#FFF1D6/#8A5300`, red `#FDECEC/#B3261E`,
blue `#E8EEF9/#2D5DB8`, teal `#E3F3F1/#0A5F5A`, grey `#F0F0EC/#5B5F66`.

### Global overlays
- **Command palette** (`CommandPalette.dc.html`, shot 25) — see §14.
- **Pause all** (`PauseAll.dc.html`, shot 26) — see §15.
- **Toasts** bottom-left, graphite, with optional Undo (shot 17).

### Page header pattern
Eyebrow (12/600 uppercase, muted) optional · H1 Archivo 800 34 px · subtitle muted ·
actions right-aligned, wrap under on narrow widths.

---

## 1. Login — `/login` (shot 20, `Login.dc.html`)
Split layout: left graphite brand panel (hidden < 900 px), right form max 400 px.
- "Continue with company SSO" (OIDC redirect; endpoint TBD).
- Email + password (show/hide toggle with `aria-label` that flips), "Keep me signed in
  for 14 days", primary "Sign in" → on success go to `/verify` if 2FA required, else `/`.
- Link "Forgot password?" → `/forgot` (simple email form, placeholder ok).
- Link "Got an invitation? Set up your account" → `/register`.
- States: **error** (red alert + red field borders, attempts left), **locked**
  (amber alert, 15-min lock). Disable submit while pending; never reveal whether the
  email exists.

## 2. Register (accept invite) — `/register?invite=:token` (shot 21)
No public sign-up. Token lookup returns inviter, role, desk, expiry, email.
- Header strip: "{inviter} invited you…", role, desk, expiry.
- Step indicator 1 Account · 2 Two-step setup · 3 Preferences.
- Fields: full name, display name, email (read-only, lock icon), password with live
  4-bar strength meter + checklist (12+ chars, upper & lower, number, symbol), time zone
  (auto-detected), checkbox agreeing to editorial & rights policy.
- Submit disabled until all rules + checkbox pass. Expired/used token → error page with
  "Ask {inviter} to resend".
- Step 2 = enroll TOTP (QR + manual key + confirm code) — reuse `/verify` UI.

## 3. Two-step verification — `/verify` (shot 22)
Six single-digit inputs (auto-advance, paste fills all, backspace moves back,
`inputmode="numeric"`, `autocomplete="one-time-code"` on the first). "Trust this browser
for 30 days". "Use a recovery code" swaps to one text field. Required for Approver/Owner.

## 4. Overview — `/` (shot 1, `Main.dc.html`)
- Header with time-range segmented control (Today / 24 h / 7 days), last refresh time,
  Refresh button, primary Compose → `/studio/new`.
- KPI tiles (auto-fit grid, min 160): Ingested items, Unique stories, Pending approvals,
  Scheduled posts, Published (green), Failed deliveries (red). Each has a sub-line.
- Urgent story queue (cards → story detail) with status badge + meta.
- Channel health (per account: status, last post, token life) → `/accounts`.
- Activity timeline (latest 5) → `/activity`.
- Quick actions: Review approvals, N failed deliveries (red), Next scheduled.
- Auto-refresh every 60 s (TanStack `refetchInterval`), show "Last refreshed".

## 5. Live News — `/news` (shot 2)
- Banner `role="status"` when new items arrive during a refresh: "N new items arrived ·
  your selection is kept" + "Show new items". **Never** reorder/insert rows until clicked.
- Filters: keyword search, chips (League, Freshness, Source tier, Language, Status,
  Assignee) each a Popover multi-select; "Clear filters". Persist in URL query.
- Table (overflow-x on narrow; cards < 768): checkbox, headline + source + tier + league
  (+ "Metadata only · text reuse blocked" amber tag for restricted items), received/published
  times (sortable), cluster ("+5 similar", "1 conflicting", "Unique"), evidence count,
  status, row actions: open source (new tab), assign, dismiss, primary text action
  (Create story / Compare / Open story / Restore).
- Selected rows: teal left edge + tint. Bulk: "Merge selected", "Create story from N".
- Pagination 25/page.

## 6. Story detail — `/stories/:id` (shot 3)
- Header card: verification badge, sport · league, category, title, event ID, created,
  assignee; confidence % with bar (role="img" + label).
- Actions: Generate draft (primary → `/studio/:draftId`), Request research, Merge…, Split…,
  Mark as rumor (amber), Reject story (text red, confirm).
- Claims list: each claim with mark (✓ verified / ! disputed / ? single source), text, meta,
  label. Disputed claims show a note that they're excluded from drafts. "+ Add fact with
  evidence" opens a Drawer (claim text, evidence URL, source, time).
- Evidence panel: per source — name (external link), tier, note, published/fetched times,
  rights label (Reuse: facts & data / Metadata only / Link only).

## 7. Content Studio — `/studio/:draftId` (shot 4)
Three columns ≥ 1200 px (Story facts 240–300 · Draft flex · Preview 300–380); below that,
tabs **Evidence / Editor / Preview**.
- Header: breadcrumb, autosave status (`aria-live`; "Saved to server · hh:mm:ss",
  "Saving…", "Couldn't save — Retry"), revision badge, Compare versions (side-by-side
  diff dialog), Undo.
- Edit conflict: if server revision moved, show a blocking banner: "Dana saved a newer
  version" with Reload / Copy my changes.
- Story facts: verified/disputed cards; disputed = "excluded".
- Draft: Headline (+ regenerate field ✦), Category (news/result/preview/transfer/stats/
  opinion), Language, Tone. Platform tabs X / Instagram / Facebook — each tab has its own
  caption; show 3 generated caption options as a radio group, the chosen one becomes
  editable. Counters: X weighted 280, Instagram 2,200, Facebook chars. Hashtags, Source
  attribution.
- Creative: Template select, Image (Text-only or choose rights-cleared asset — opens media
  picker that blocks unlicensed/expired), Ratio (4:5, 1:1, 16:9), Render, render status,
  Download. Failed render shows error + retry.
- Preview card per platform: account identity, caption, rendered graphic
  (`ScoreCardPreview` uses the same template component as §16), meta line (alt text set,
  media required…). Instagram requires media + alt text.
- Readiness list: Verification, Rights, Format, Duplicate check, Sources referenced,
  Approval required. Any failing item disables **Submit for review** and explains why.
  Footnote: "You can't approve your own draft. Approver: …".
- Regenerate creates a new revision; never overwrites an approved one silently.

## 8. Approvals — `/approvals` and `/approvals/:id` (shot 5)
- Filter chips: Assigned to me · All · Changes requested.
- Left inbox list (priority, age, title, category, targets, author) — selected item teal
  edge. Right detail: "In review" + "Revision N · locked for review" badges, title,
  submitter/time, assignee select (reassign).
- Check tiles: Verification, Rights, Duplicate check, Excluded claims.
- Platform previews (one per selected target).
- Actions: **Approve & schedule** (→ schedule dialog/calendar), **Approve & publish now**,
  Request changes (dialog with note), **Reject…** (inline dialog: reason select required +
  note; button disabled until reason chosen).
- Mobile: inbox list → full-screen review with Evidence/Draft/Preview tabs and sticky
  action bar (shots 10, 11).

## 9. Calendar — `/calendar` (shot 6)
- Week / Month / List views, prev/today/next, account + league filters, zone label.
- Week grid: 7 columns, today highlighted, posts as cards (time, title, targets, status).
- Selecting a post opens a side panel (non-modal on desktop, sheet on mobile): status,
  Date + Time inputs (accessible, no drag needed), target checkboxes, warnings
  (e.g. token expiring), Save schedule, Cancel post… (confirm).
- Drag-to-reschedule is optional sugar; keyboard + form path is required.

## 10. Publish Queue — `/queue` (shot 7)
- Summary tiles: Scheduled, Publishing, Published today, Failed, Unknown.
- Partial-publish alert per post: which targets published, which failed and why;
  "Reconnect …" and "Retry failed target" (disabled until fixed, with reason).
- Table: one row per **target**: post + account, planned time, attempts, status,
  external post ID/link or last error, action (Retry / Reconcile / Cancel / Flag correction).
- **Duplicate-uncertain** panel: explains auto-retry is stopped; actions: open account,
  "It was posted — link it" (asks for URL/ID), "Not posted — retry".
- Correction flow: "Flag correction" → dialog (what's wrong, corrected text, action:
  delete & repost / reply with correction / edit where platform allows) → records outcome.
- Header actions: Pause an account…, Cancel unsent jobs… (both confirm).

## 11. Social Accounts — `/accounts` (shot 8)
Card per account: identity, status badge, Environment, Capabilities, Token health, Last
test, Publishing summary. Actions: Reconnect (primary when unhealthy), Test connection,
Pause, Disconnect… (AlertDialog listing how many scheduled posts get cancelled + required
acknowledgment checkbox). "+ Connect account" → platform picker → OAuth redirect.

## 12. Sources — `/sources` (shot 9)
- Alert for unreachable sources (last success, cause, "no items ≠ no news").
- Table: name (+ sport, language), type, tier, rights, enabled toggle, last sync (red on
  error), next run.
- Add/Edit drawer: name, URL, type, poll interval, language, tier, allowed fields
  (checkboxes), credential **reference**, rights & retention notes; Test connection, Sync
  now, Pause, Save.

## 13. Settings — `/settings/:tab` (shot 23)
Tabs (left nav, `aria-current`): **Profile** (photo, names, email read-only, time zone,
role read-only), **Notifications** (matrix event × In-app/Email/Mobile push; failure &
token events locked on in-app; Quiet hours switch; Email digest select), **Security**
(2FA status, new recovery codes, change password, active sessions with Sign out),
**Appearance** (Light / Dark / Match system cards, table density, reduce motion).
Sticky footer Discard / Save changes; warn on unsaved navigation.
Dark theme: implement via `[data-theme="dark"]` token overrides (see tokens.css).

## 14. Notifications — `/notifications` (shot 24)
Filters (tabs): All, Approvals, Mentions, Failures, System with counts. Grouped by day.
Item: tinted icon by kind, bold title + body, time, one contextual action link, unread dot
(+ sr-only "Unread"). "Mark all as read", "Preferences" → `/settings/notifications`.
Empty state per filter. Real-time: poll 30 s or SSE when backend exists.

## 15. Command palette — global ⌘K (shot 25)
`cmdk` in a Radix Dialog. Groups: Stories, Posts, People, Commands. Typing `>` limits to
commands. Arrow keys move, Enter opens, ⌘Enter new tab, Esc closes. First result selected.
Commands: Compose, Go to Approvals/Queue/…, Pause all publishing… (opens §16).
Server search debounced 150 ms.

## 16. Emergency pause — global dialog (shot 26)
AlertDialog: impact summary (held jobs, in-flight jobs that can't be recalled, accounts),
Reason select (logged), type `PAUSE` to enable red "Pause everything". After confirm: top
bar switches to paused state, red banner on Queue/Overview with who/when and
"Resume publishing…" (also confirmed). Per-account pause lives on Accounts/Queue.
Only Owner and Approver/Publisher see these controls.

## 17. Mobile (390 px) (shots 10–12)
- Approvals inbox: dark header with live status pill and filter chips, cards, bottom tab
  bar (Home, Stories, Approvals, Status).
- Review: back, title, Evidence/Draft/Preview tabs, platform chips, preview, check tiles,
  sticky actions (Approve & publish now; Schedule / Changes / Reject).
- Status: per-post cards with per-target status rows and contextual actions.

## 18. Graphic templates (shots 13–16)
React components that render at exact pixel sizes and are also used scaled-down in
previews. Fields from structured data only — no AI-generated layouts.

| Template | Size(s) | Fields |
|---|---|---|
| FullTimeResult | 1080×1350, 1080×1080, 1200×675 | home, away, homeScore, awayScore, competition, date, accent |
| BreakingNews | same | label (BREAKING/CONFIRMED/DEVELOPING/OFFICIAL), headline, sub, date, source, optional image |
| TransferUpdate | same | status (confirmed/rumour → UNCONFIRMED amber), player, fromClub, toClub, detail, source, optional photo |
| MatchPreview | same | home, away, competition, kickoff, tz, date, venue |
| PlayerComparison, Standings | not yet designed — follow the same type scale & motif |

Rules: field max lengths with auto font-size step-down (long headline example required),
safe zone 80 px, no-photo variant, unknown-logo fallback (initials block), font fallback
Archivo → Inter → system-ui. Export path: a `/render/:template?data=` route rendered by a
headless browser to PNG (server work; front end just provides the route).

## 19. Roles & permissions

| Action | Owner | Editor | Approver/Publisher | Analyst |
|---|---|---|---|---|
| View all workspace screens | ✓ | ✓ | ✓ | read-only |
| Create/edit stories & drafts | ✓ | ✓ | ✓ | – |
| Approve / reject (not own work) | ✓ | – | ✓ | – |
| Schedule / publish / retry | ✓ | – | ✓ | – |
| Pause all / per-account | ✓ | – | ✓ | – |
| Sources, accounts, users, automation, brand | ✓ | – | – | – |
| Analytics, health, usage | ✓ | view | view | ✓ |

Hide what a role can't do; still show server 403s inline ("You don't have permission…").

## 20. Required states per screen
Loading (skeletons matching layout), empty (with next step), error (retry), permission
denied, offline banner ("You're offline — changes will sync"), and for publishing screens
the partial-publish and unknown states. See shot 17 for the visual patterns.
