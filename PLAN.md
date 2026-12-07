# PLAN — Sports Media Newsroom front end

Source of truth: `sports-media-handoff/` (the handoff package; referred to as `handoff/` in its own docs).
Stack exactly as `CLAUDE.md`: Vite 6 + React 18 + TS strict · React Router 6 data router · TanStack Query 5 ·
MSW 2 · Tailwind 3 on CSS variables · Radix · cmdk · lucide-react · RHF + Zod · date-fns(-tz) ·
@fontsource Inter/Archivo · Vitest + Testing Library · Playwright + @axe-core/playwright · ESLint 9 + Prettier.

## Decisions

- **Tokens.** `src/styles/tokens.css` is the starter file plus an *additive* block of tokens for every colour
  the `.dc.html` sources use that the starter doesn't name (e.g. `#DCDCD6` → `--line-input`, `#F1F8F7` →
  `--row-selected`, `#8E1C1C` → `--danger-ink`, calendar card tints, template-only graphite greys). Components
  use Tailwind classes mapped to those variables only; no hex literals in `src/` outside `tokens.css`.
- **Mock clock.** Fixtures are "today = Sun 6 Dec 2026, ~10:31 CST". `src/lib/time.ts` exposes `now()`, which
  returns a fixed instant in mock mode, so ages ("2 min"), "Today" groupings and calendar weeks match the designs.
- **Mock state.** `src/mocks/db.ts` holds a mutable deep copy of `fixtures.ts`, plus `resetDb()`. Handlers
  read and mutate it. It persists to `sessionStorage`, so flows survive reloads in the browser.
  `?mockReset=1` resets the state, and tests reset it between runs.
- **Session.** `POST /auth/login` sets the session in the mock DB. The UI has a `SessionProvider`, and
  `/me` drives the current user and role. To exercise §19 permissions, sign in as a fixture user of
  that role (Priya = approver, Marcus = owner, Dana/Lee = editor, Ana = analyst). Mock credentials: any fixture email +
  `correct-horse-7`; `locked@sportsmedia.example` → locked; a wrong password → error with attempts
  left; 2FA code `482019` (any 6 digits except `000000` passes).
- **Responsiveness.** Sidebar: 240 px at >1280, 72 px rail at 1025–1280, off-canvas drawer at ≤1024 (top-bar
  hamburger). The 390 px experience (<768): bottom tab bar (Home, Stories, Approvals, Status), dense tables become
  cards, multi-pane pages become tabs.
- **Not-yet-designed pieces** (Templates, Media, Brand, Leagues, Automation, Users, Activity, Analytics, Health,
  Usage) get shell placeholder pages with `EmptyState` "Designed in a later phase".

## Route map

| Route | Screen | Shot | Guard |
|---|---|---|---|
| `/login` | Login (default / error / locked) | 20 | public |
| `/forgot` | Forgot password (simple email form) | — | public |
| `/register?invite=:token` | Accept invite, step 1 → `/register/2fa` step 2 (TOTP enrol) → `/register/preferences` step 3 | 21 | public |
| `/verify` | Two-step verification (+ recovery code mode) | 22 | pending-2fa |
| `/` | Overview | 1 | auth |
| `/news` | Live News | 2 | auth |
| `/stories` | Stories list (story-centric table; reuses Live News patterns) | — | auth |
| `/stories/:id` | Story detail | 3 | auth |
| `/studio` | → redirects to most recent draft | — | auth |
| `/studio/new` | Compose: pick a story → creates a draft → `/studio/:draftId` | — | auth |
| `/studio/:draftId` | Content Studio | 4 | auth |
| `/approvals`, `/approvals/:id` | Approvals (desktop split; mobile list → full-screen review) | 5, 10, 11 | auth |
| `/calendar` | Calendar week / month / list + reschedule panel | 6 | auth |
| `/queue` | Publish Queue (mobile: status cards) | 7, 12 | auth |
| `/accounts` | Social Accounts | 8 | auth |
| `/sources` | Sources (+ `?id=` opens edit drawer) | 9 | auth (owner edits) |
| `/settings/:tab` | Settings: profile / notifications / security / appearance | 23 | auth |
| `/notifications` | Notifications | 24 | auth |
| ⌘K overlay | Command palette | 25 | auth |
| Pause overlay | Emergency pause AlertDialog | 26 | owner/approver |
| `/templates` | Template gallery placeholder; renders the 4 templates for inspection | 13–16 | auth |
| `/render/:template?data=` | Bare full-size template render (for headless PNG export) | 13–16 | public |
| `/media` `/brand` `/leagues` `/automation` `/users` `/activity` `/analytics` `/health` `/usage` | Placeholders | — | auth |
| `/dev/components` | Every UI component in every state (shot 17 patterns) | 17 | dev |
| `*` | Not found (inside shell) | — | — |

## Component inventory

**`components/ui`**: Button (primary / secondary / destructive / destructiveSolid / ghost / dark; sizes 36/40/44/50),
IconButton, StatusBadge (domain + status → STATUS_META; ad-hoc tone + dot variant), Badge/Tag, Chip / FilterChip
(+ Popover multi-select), SegmentedControl, Input, PasswordInput, Select, Textarea, Field (label + hint + error with
`aria-describedby`), Checkbox, Switch, RadioCard, Tabs, Card/Panel, Table (sortable headers with `aria-sort`,
row selection, overflow wrapper, roving keyboard rows), Pagination, Dialog, AlertDialog (consequence list,
optional type-to-confirm / acknowledgment checkbox), Drawer (Radix Dialog as a side sheet), Toast (graphite,
Undo, aria-live), EmptyState, Skeleton, Alert (info/warn/danger/ok; `role="alert"`/`status`), Avatar, KeyHint,
Tooltip, PageHeader, VisuallyHidden, Spinner, OfflineBanner, ForbiddenInline (403).

**`components/` (domain)**: StoryRow (overview urgent card), ClaimCard, EvidenceItem, PlatformPreview,
ScoreCardPreview (wraps the template at scale), ReadinessList, DeliveryRow / DeliveryCard, AccountCard,
NotificationItem, CheckTile, TimeText (always zone-labelled), PlatformLabel, BrandMark.

**`features/`**: auth, overview, live-news, stories, studio, approvals, calendar, queue, accounts, sources,
settings, notifications, command-palette, incident (pause / resume + banner), templates (FullTimeResult,
BreakingNews, TransferUpdate, MatchPreview + ScaledTemplate), placeholders, dev.

**`app/`**: router.tsx, providers.tsx (QueryClient, Session, Theme, Toast, Tooltip, PauseDialog, Palette),
AppShell.tsx (Sidebar, TopBar, MobileTabBar, drawer).

## MSW endpoints (all in `src/mocks/handlers.ts`, backed by `src/mocks/db.ts`)

Auth: `POST /auth/login`, `POST /auth/sso/start`, `POST /auth/2fa/verify`, `POST /auth/2fa/enrol`, `POST /auth/logout`,
`GET /invitations/:token`, `POST /invitations/:token/accept`, `GET /me`, `PATCH /me`, `GET|PUT /me/notification-prefs`,
`GET /me/sessions`, `DELETE /me/sessions/:id`.
Monitor: `GET /overview?range=`, `GET /sources`, `POST /sources`, `PATCH /sources/:id`, `POST /sources/:id/test|sync|pause`,
`GET /items?league=&freshness=&tier=&lang=&status=&assignee=&q=&page=&sort=` (+ `since=` → new-count),
`POST /items/:id/dismiss|restore|assign`, `POST /stories {itemIds}`, `POST /stories/merge`, `POST /stories/:id/split`,
`GET /stories`, `GET /stories/:id`, `PATCH /stories/:id`, `POST /stories/:id/claims`, `POST /stories/:id/research-request`,
`GET /activity`.
Create: `POST /stories/:id/drafts`, `GET /drafts`, `GET /drafts/:id`, `PATCH /drafts/:id/revisions/:rev` (If-Match → 409),
`POST /drafts/:id/revisions/:rev/regenerate`, `POST /drafts/:id/revisions/:rev/render`, `GET /drafts/:id/readiness`,
`POST /drafts/:id/submit`, `GET /media`.
Review & publish: `GET /approvals?filter=`, `GET /approvals/:id`, `POST /approvals/:id/approve|reject|request-changes`,
`PATCH /approvals/:id`, `GET /schedule?from=&to=&account=&league=`, `PATCH /schedule/:id`, `DELETE /schedule/:id`,
`GET /deliveries`, `POST /deliveries/:id/retry|reconcile|correction|cancel`, `POST /deliveries/cancel-unsent`,
`GET /accounts`, `POST /accounts/:id/test|reconnect|pause|resume`, `DELETE /accounts/:id`, `POST /accounts/connect`,
`GET /publishing-state`, `POST /publishing/pause`, `POST /publishing/resume`.
Account: `GET /notifications?kind=`, `POST /notifications/read-all`, `PATCH /notifications/:id`, `GET /search?q=`.
Conventions: `{items, nextCursor}` lists, `403 {code:"forbidden",message}` from role checks in handlers (server-side
enforcement mirrors §19), `409` on stale autosave, small artificial latency, `?mockFail=<path>` to force errors.

## Screen checklist (26)

- [ ] 01 Overview: header + range segmented control, 6 KPI tiles (auto-fit 160), urgent queue cards, channel health, activity timeline, quick actions; 60 s refetch; paused banner.
- [ ] 02 Live News: URL-persisted filters (chips → Popover multi-select), polling `since=` → `role=status` banner that never reorders; sortable table, row selection with teal edge, bulk merge/create; restricted tag; failing-source notice; cards < 768; pagination.
- [ ] 03 Story detail: header card with StatusBadge, confidence bar `role=img`; actions (generate, research, merge/split/rumor dialogs, reject AlertDialog); ClaimCards (disputed → "excluded from drafts"); add-fact Drawer; evidence list with rights labels.
- [ ] 04 Content Studio: 3 columns ≥ 1200, else Evidence/Editor/Preview tabs; autosave (debounced PATCH, aria-live, 409 banner with Reload / Copy); platform tabs with 3 caption radios + weighted counters; creative panel (template, media picker with blocked assets, ratio, render, failure + retry); preview card using the template; readiness gate on Submit; compare-versions dialog; regenerate → new revision; editing an approved revision → new revision.
- [ ] 05 Approvals: filter chips; inbox list (teal edge, aria-current); detail with locked revision, check tiles, platform previews, assignee select; approve & schedule dialog / publish now; request changes dialog; inline reject panel (reason required); self-approval blocked; 403 inline.
- [ ] 06 Calendar: week grid (today tint), month, list; prev/today/next; account/league filters; side panel (non-modal desktop / sheet mobile) with date + time inputs, targets, token warning, Save, Cancel post AlertDialog.
- [ ] 07 Publish Queue: summary tiles; partial-publish alert (retry disabled until reconnect, with reason); per-target table; duplicate-uncertain panel and reconcile dialog (link URL/ID or retry); correction dialog recording issue / action / outcome; pause-an-account and cancel-unsent AlertDialogs.
- [ ] 08 Social Accounts: AccountCards (Healthy / Action needed), reconnect/test/pause; disconnect AlertDialog with cancelled-count + required acknowledgment; connect → platform picker → mock OAuth.
- [ ] 09 Sources: unreachable alert (last success, cause, "no items ≠ no news"); table with Switch toggles; Edit/Add drawer (RHF + Zod), credential reference only, test / sync / pause / save.
- [ ] 10 Mobile Approvals inbox: dark header + live pill + chips, cards, bottom tab bar (`/approvals` < 768).
- [ ] 11 Mobile Review: back, Evidence/Draft/Preview tabs, platform chips, preview, check tiles, sticky action bar (`/approvals/:id` < 768).
- [ ] 12 Mobile Status: per-post cards, per-target rows, contextual actions (`/queue` < 768).
- [ ] 13 Template Full-time result: 1080×1350 / 1080×1080 / 1200×675, accent, font step-down, initials fallback.
- [ ] 14 Template Breaking news: label enum, long-headline step-down, optional image / no-photo.
- [ ] 15 Template Transfer update: confirmed vs rumour (UNCONFIRMED amber, rsquare dot), optional photo.
- [ ] 16 Template Match preview: kickoff + tz, date, venue.
- [ ] 17 Brand & components: `/dev/components` shows every component and state; tokens drive everything.
- [ ] 18 Sidebar: groups, counts, aria-current, collapse button, rail ≤ 1280, drawer ≤ 1024, footer user + sign-out.
- [ ] 19 Top bar: search → palette, publishing pill / Pause all ↔ paused pill / Resume…, tz chip + tooltip, bell + count + popover, avatar DropdownMenu.
- [ ] 20 Login: SSO button, RHF + Zod, show/hide password, remember, error (attempts left) and locked states, never reveals whether the email exists.
- [ ] 21 Register: invite lookup, step indicator, strength meter + checklist, read-only email, tz auto-detect, policy checkbox gates submit, expired-token page; step 2 TOTP enrol reusing the code input; step 3 preferences.
- [ ] 22 Two-step: 6 inputs (auto-advance, paste, backspace), trust device, recovery code mode.
- [ ] 23 Settings: left nav tabs with aria-current; Profile, Notifications matrix (locked in-app), quiet hours, digest; Security (2FA, sessions sign-out AlertDialog); Appearance (theme → data-theme, density, reduce motion); sticky Discard/Save; unsaved-changes guard.
- [ ] 24 Notifications: filter tabs with counts, grouped by day, kind icon tints, action links, unread dot + sr-only, mark all read, empty per filter, 30 s poll.
- [ ] 25 Command palette: cmdk in Radix Dialog, ⌘K / Ctrl+K / search focus, groups, `>` commands-only, ⌘↵ new tab, debounced server search, commands incl. Pause all.
- [ ] 26 Emergency pause: impact summary, reason select, type PAUSE, top bar + banners switch; Resume confirm; role-gated.

## Phases (docs/05-build-plan.md)

- [x] Phase 0: scaffold, tooling, tokens, fixtures, MSW, router with placeholders
- [x] Phase 1: design-system components + `/dev/components` + StatusBadge/Table tests
- [x] Phase 2: AppShell + auth (login, register, 2FA), session, guards, permissions
- [x] Phase 3: Overview, Live News, Story detail, Sources
- [x] Phase 4: templates + Content Studio
- [x] Phase 5: Approvals, Calendar, Queue, Accounts, Pause
- [x] Phase 6: Settings, Notifications, Command palette, mobile 390
- [x] Phase 7: states hardening, Playwright journeys, axe on every route, visual parity pass, README
