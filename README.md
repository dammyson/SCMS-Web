# Sports Media Newsroom: front end

This is the front end of Ocelot Systems' internal sports newsroom. Staff monitor authorized sources,
verify facts, draft original posts, render branded graphics, get approval, and publish to X,
Instagram and Facebook. "Sports Media" is a placeholder brand name.

It runs fully in the browser against a **mock API (MSW)**. There is no backend. The design handoff it
was built from is in [`sports-media-handoff/`](sports-media-handoff/), and the build plan and route map
are in [PLAN.md](PLAN.md).

## Setup

Requires Node 20 or later (developed on Node 23).

```bash
npm install
npx playwright install chromium   # once, for e2e and a11y tests
npm run dev                        # http://localhost:5173
```

### Sign in (mock accounts)

The password for every account is `correct-horse-7`. Approvers and Owners are asked for a 2FA code:
any 6 digits except `000000` work.

| Email | Role | 2FA |
|---|---|---|
| `priya@sportsmedia.example` | Approver | yes |
| `marcus@sportsmedia.example` | Owner | yes |
| `dana@sportsmedia.example` | Editor | yes |
| `lee@sportsmedia.example` | Editor | no |
| `ana@sportsmedia.example` | Analyst (read-only) | no |
| `locked@sportsmedia.example` | Shows the locked-account state | — |

To see what each role can and can't do (spec §19), sign in as a user with that role.
To try an invitation, open `/register?invite=inv_demo_123`; `inv_expired` shows the expired state.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server with MSW |
| `npm run build` | Type-check and build to `dist/` (MSW is included, so the build is a self-contained demo) |
| `npm run preview` | Serve `dist/` on port 4173 |
| `npm run typecheck` | `tsc -b --noEmit` (strict) |
| `npm run lint` | ESLint (typescript-eslint, jsx-a11y, react-hooks, plus a rule that bans hex colours in components). Zero warnings allowed. |
| `npm test` | Vitest and Testing Library unit/integration tests (MSW node server) |
| `npm run e2e` | Playwright: journeys, required states, auth, and axe on every route (builds and previews automatically) |
| `SHOTS=1 npx playwright test e2e/shots.spec.ts` | Writes parity screenshots at 1440, 1024 and 390 to `shots/` for side-by-side review with `sports-media-handoff/design/screenshots/` |
| `npm run format` | Prettier |

## Folders

```
src/
  app/            router (lazy routes), providers, AppShell (sidebar, top bar, mobile chrome), shell context
  components/ui/  primitives: Button, StatusBadge, Chip, Field/Input/Select, Checkbox, Switch, Tabs, Table,
                  Dialog/ConfirmDialog/Drawer, Toast, EmptyState, Skeleton, Avatar, Alert states, …
  components/domain/  StoryRow, ClaimCard, EvidenceItem, PlatformPreview, ScoreCardPreview, ReadinessList,
                  ScheduleFields, AccountCard, …
  features/       one folder per screen: auth, overview, live-news, stories, studio, approvals, calendar,
                  queue, accounts, sources, settings, notifications, command-palette, incident (pause),
                  templates (graphic renderers + /render), placeholders, dev (/dev/components)
  lib/            api.ts (fetch wrapper → /api), permissions.ts, rules.ts (shared platform checks),
                  time.ts (zone-labelled formatting), clock.ts (mock clock), format.ts, diff.ts, appearance.ts
  mocks/          fixtures.ts (starter) + fixtures.extra.ts, db.ts (mutable state + delivery scheduler),
                  handlers/*.ts, browser.ts / server.ts, devtools.ts (window.__mock)
  styles/         tokens.css (starter tokens + additive tokens), globals.css
  types/          domain.ts (entities, status enums, status → label/tone/dot maps)
e2e/              journeys, states, auth, a11y (axe) and opt-in parity screenshots
```

Colours come only from `src/styles/tokens.css` through Tailwind. Light and dark themes switch with
`html[data-theme]` (Settings → Appearance).

## Mock data notes

- **Clock.** The app runs on a mock clock that starts at **Sun 6 Dec 2026, 10:31 CST**, so ages,
  "Today" groupings and calendar weeks match the designs. It runs forward in real time. Times are shown
  in the user's zone and always carry a zone label.
- **State.** Every mutation changes an in-memory database, which persists to `sessionStorage`, so flows
  survive a reload.
  - `?mockReset` restores the fixtures.
  - `?mockFreeze` stops the clock (the e2e tests use both).
- **Delivery scheduler.** Each API call runs a scheduler tick. Due jobs move from scheduled through
  publishing to published (or failed, when the account's token is bad). Deliveries in the unknown state
  are **never** retried automatically.
- **Console tools.** `window.__mock` provides:
  - `advance(ms)`: moves the clock forward and runs a scheduler tick.
  - `reset()`, `freeze()`.
  - `failNext(pathFragment, status, { method, times })`: forces an error, for example a 500 or a 403.
  - `offline(true)`.
  - `conflict(draftId)`: simulates another editor saving, which triggers the 409 edit conflict.
  - `db()`.
- **Seeded situations:**
  - Instagram's token is rejected, so "Weekend roundup" is a partial publish.
  - An X delivery for "Matchweek 15 table" is duplicate-uncertain.
  - "Club Press RSS — Harbor" is unreachable.
  - Kickoff times conflict for Westbrook v Lakeside, so that story has a disputed claim.
  - Seven approvals are waiting.
- **Fictional data only.** All clubs, players, leagues, sources and URLs (`*.example`) are made up.
  Secrets are never in the data: accounts and sources carry `vault:` references only.

## Testing

- **Unit and integration (Vitest):** 33 tests. They render real routes against the MSW node server and
  cover:
  - autosave, conflicts, revisions and self-approval in the studio
  - approvals decisions
  - partial publish and retrying only the failed targets
  - unknown-delivery reconcile
  - calendar rescheduling without drag
  - account permissions
  - settings, notifications and the command palette
  - a word-diff helper
- **Journeys (Playwright):** `e2e/journeys.spec.ts` and `e2e/auth.spec.ts` cover every journey in
  `docs/04-acceptance-checklist.md`:
  - happy path, from Live News to published
  - rejection and revision
  - source conflict
  - disconnected account
  - duplicate-uncertain delivery
  - correction
  - login and 2FA, invite to registration and 2FA enrolment, locked account
- **States:** `e2e/states.spec.ts` checks error with retry on 11 screens, the offline banner, the
  analyst's read-only view, and an inline 403.
- **Accessibility:** `e2e/a11y.spec.ts` runs axe (WCAG 2.1 A/AA) on every public and shell route,
  at 1024 and 390 widths, in the dark theme, and with the palette open. There are zero serious or
  critical violations.

## Known gaps and deliberate deviations

**Deviations from the screenshots.** The spec wins on behaviour, so these are intentional:

- **Social Accounts (shot 8)** shows Reconnect and Disconnect to an Approver. Spec §19 makes those
  actions Owner-only, so other roles see "Ask an Owner to reconnect this account."
- **Publish Queue (shot 7)** shows the failed Instagram row's Retry as enabled. Here it stays disabled
  ("Retry · after reconnect") until the token is fixed, as the spec requires.
- **The Calendar** shows the 10:45 North City card as *Publishing*, not "Scheduled · editing". Fixture job
  `j1` is already publishing at the mock "now".
- **The Notifications design** shows bare times ("10:06"). Every time here carries a zone label
  ("10:06 CST"), per the non-negotiable rules.
- **The Full-time template** nudges the score block so long club names don't overlap it at 4:5.
- **Settings** uses a sticky Save/Discard footer and an unsaved-changes guard. The design doesn't show
  where saving happens.

**Not built (mocked or out of scope):**

- **Company SSO** returns a 501 from the mock ("not configured"), because the provider is not decided yet.
- **Platform OAuth** (Connect / Reconnect account) is simulated by the mock. No real platform is contacted.
- **Photo upload** to the Media Library isn't available. The studio picks from seeded, rights-tagged
  assets, and assets that aren't cleared are disabled with the reason.
- **Undesigned screens are placeholders:** Templates library (the 4 templates render for inspection),
  Media Library, Brand Settings, Sports & Leagues, Automation, Users & Roles, Activity Log, Analytics,
  Integration Health, Usage & Cost. Player comparison and Standings templates aren't built either.
- **Push notifications:** the Settings matrix stores push preferences, but nothing sends them.
- **Graphic export:** the PNG comes from the mock (`/render/:template` is a bare page meant for a headless
  exporter); there is no server-side rasteriser.
- **Dark theme:** the tokens are the starter's *proposed* values. They pass axe contrast on the main
  screens; on bright dark-theme fills, text uses an `--on-action` token. They haven't been reviewed
  screen by screen by design.

**Fixture quirk:** approval `ap-5` ("Weekend roundup") is still *pending*, but its revision is already
approved and partly published, which is how the starter fixtures shipped. Approving it again only
re-approves the same revision. It should probably be removed from the inbox once the real API defines
that state.

### Open questions for the owner and backend team (from the handoff)

1. Final brand name and logo. The proposal "Halfspace" is on screenshot 17; the build uses
   "Sports Media" throughout.
2. The companion API brief. Endpoint names follow the proposals in `docs/03-data-model.md`, and all
   access goes through `src/lib/api.ts`, so remapping is one file.
3. SSO provider (OIDC or SAML), and whether email and password stays enabled.
4. Which sports and leagues ship after football, and template asset licensing.
5. Real platform account IDs, and sandbox vs production environments. The UI shows each account's
   environment but can't verify it.
