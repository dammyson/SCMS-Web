# Sports Media Newsroom: front end

This is the front end of Ocelot Systems' internal sports newsroom. Staff monitor authorized sources,
verify facts, draft original posts, render branded graphics, get approval, and publish to X,
Instagram and Facebook. "Sports Media" is a placeholder brand name.

It runs against the newsroom backend (FastAPI, `/api/v1`) and has no mock data: every screen shows
what the API returns. The design handoff it was built from is in
[`sports-media-handoff/`](sports-media-handoff/), and the build plan and route map are in
[PLAN.md](PLAN.md).

## Setup

Requires Node 20 or later and a running backend.

```bash
# Terminal 1, backend repo: database migrated, an admin created (see its README)
source .venv/bin/activate
uvicorn app.main:app --reload --no-access-log   # http://127.0.0.1:8000

# Terminal 2, this repo
npm install
npm run dev                                     # http://localhost:5173
```

Sign in with a backend user. Add more people from **Users & Roles**: the invitation opens
`/register?invite=<token>`, where they set their password.

## Scripts

| Script              | What it does                                                                                                               |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`       | Vite dev server; `/api/v1` is forwarded to the backend                                                                     |
| `npm run build`     | Type-check and build to `dist/`                                                                                            |
| `npm run preview`   | Serve `dist/` on port 4173, with the same forwarding                                                                       |
| `npm run typecheck` | `tsc -b --noEmit` (strict)                                                                                                 |
| `npm run lint`      | ESLint (typescript-eslint, jsx-a11y, react-hooks, plus a rule that bans hex colours in components). Zero warnings allowed. |
| `npm test`          | Vitest unit tests                                                                                                          |
| `npm run format`    | Prettier                                                                                                                   |

## Connecting to the backend

The screens call `/api/v1` on their own origin. `npm run dev` and `npm run preview` forward those
calls to `BACKEND_URL`, which defaults to `http://127.0.0.1:8000` (uvicorn's default address). Because
the browser only ever calls its own origin, no CORS setup is needed.

```bash
BACKEND_URL=http://127.0.0.1:8011 npm run dev   # backend on another port
```

To serve the built app from a different origin than the API, build with
`VITE_BACKEND_URL=https://api.example.com npm run build`, and add the app's origin to the backend's
`CORS_ORIGINS`.

`src/lib/live/` translates each screen's request onto the backend's endpoints, so screen code stays
independent of the backend's exact shapes.

**Roles.** The UI role is derived from the backend permissions: `users:manage` → Owner,
`approvals:decide` or `publish:write` → Approver, `drafts:write`/`stories:write` → Editor, otherwise
Analyst. Approving in the UI also schedules the post, so give approvers **both** the backend
`reviewer` and `publisher` roles. A reviewer-only user is told why they can't approve. Nobody can
approve their own draft.

**Publishing.** Whether a post really goes out is decided by the backend: `PUBLISH_MODE`, plus
`PUBLISH_LIVE_PLATFORMS` for single platforms (for example `["x"]`). Anything else is simulated.

**Limits of the current backend**

- **Stored in this browser only:** display name and time zone, notification preferences and read
  marks, the Live News "seen" marker, and a draft's tone, hashtags and graphic fields. The backend has
  no fields for these yet.
- **Notifications** are built from server state: reviews waiting, your drafts sent back, failed or
  unknown deliveries, and integration alerts.
- **Autosave** creates a new backend revision whenever the content changed, because revisions are
  immutable on the server.
- **No backend equivalent yet**, so these show a clear "not available" error: two-step
  verification, SSO, password reset and change, session and recovery-code management, dismissing,
  assigning or merging Live News items, adding a fact by hand, regenerating a draft, reassigning an
  approval, and published-post corrections.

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
  lib/            api.ts (request entry point), live/ (backend adapter), permissions.ts, rules.ts (instant
                  platform checks), time.ts (zone-labelled formatting), clock.ts, format.ts, diff.ts, appearance.ts
  styles/         tokens.css (starter tokens + additive tokens), globals.css
  types/          domain.ts (entities, status enums, status → label/tone/dot maps)
```

Colours come only from `src/styles/tokens.css` through Tailwind. Light and dark themes switch with
`html[data-theme]` (Settings → Appearance).

## Testing

`npm test` runs the Vitest unit tests for UI primitives and the word-diff helper. The screen-level
tests and the Playwright journeys ran against the removed mock API; they are archived in
`../aisocial-mock-backup-2026-12-07.tar.gz` and would need a seeded test backend to come back.

## Known gaps and deliberate deviations

**Deviations from the screenshots.** The spec wins on behaviour, so these are intentional:

- **Social Accounts (shot 8)** shows Reconnect and Disconnect to an Approver. Spec §19 makes those
  actions Owner-only, so other roles see "Ask an Owner to reconnect this account."
- **Publish Queue (shot 7)** shows the failed Instagram row's Retry as enabled. Here it stays disabled
  ("Retry · after reconnect") until the token is fixed, as the spec requires.
- **The Notifications design** shows bare times ("10:06"). Every time here carries a zone label
  ("10:06 CST"), per the non-negotiable rules.
- **The Full-time template** nudges the score block so long club names don't overlap it at 4:5.
- **Settings** uses a sticky Save/Discard footer and an unsaved-changes guard. The design doesn't show
  where saving happens.

**Not built (or out of scope):**

- **Company SSO** returns "not configured", because the provider is not decided yet.
- **Photo upload** to the Media Library isn't available. The studio picks from the backend's
  rights-tagged assets, and assets that aren't cleared are disabled with the reason.
- **Undesigned screens are placeholders:** Templates library (the 4 templates render for inspection),
  Media Library, Brand Settings, Sports & Leagues, Automation, Users & Roles, Activity Log, Analytics,
  Integration Health, Usage & Cost. Player comparison and Standings templates aren't built either.
- **Push notifications:** the Settings matrix stores push preferences, but nothing sends them.
- **Graphic export:** the backend renders the PNGs. `/render/:template` is a bare page kept for
  inspecting the templates.
- **Dark theme:** the tokens are the starter's _proposed_ values. They passed axe contrast on the main
  screens; on bright dark-theme fills, text uses an `--on-action` token. They haven't been reviewed
  screen by screen by design.

### Open questions for the owner and backend team (from the handoff)

1. Final brand name and logo. The proposal "Halfspace" is on screenshot 17; the build uses
   "Sports Media" throughout.
2. The companion API brief. Endpoint names follow the proposals in `docs/03-data-model.md`, and all
   access goes through `src/lib/api.ts`, so remapping is one file.
3. SSO provider (OIDC or SAML), and whether email and password stays enabled.
4. Which sports and leagues ship after football, and template asset licensing.
5. Real platform account IDs, and sandbox vs production environments. The UI shows each account's
   environment but can't verify it.
