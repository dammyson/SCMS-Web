# CLAUDE.md — Sports Media Newsroom (React build)

You are building the **front end** of an internal AI-assisted sports newsroom for Ocelot Systems.
Staff monitor authorized sports sources, verify facts, draft original posts, render branded
graphics, get approval, and publish to X, Instagram and Facebook. "Sports Media" is a
placeholder brand name.

Read these before writing code, in this order:

1. `docs/02-build-spec.md` — every screen: route, layout, components, states, interactions.
2. `design/screenshots/*.png` — the visual target for each screen (rendered from the design).
3. `design/source/*.dc.html` — the design source. Inline styles hold the **exact** sizes,
   colors, spacing and copy. When a screenshot and the spec disagree, the spec wins on
   behavior, the source wins on visuals.
4. `docs/03-data-model.md` + `starter/src/types/domain.ts` — entities and status enums.
5. `docs/04-acceptance-checklist.md` — what "done" means.
6. `docs/01-product-brief.md` — the original product brief (business rules live here).

## Stack (use exactly this unless the user says otherwise)

| Concern | Choice |
|---|---|
| Build | Vite + React 18 + TypeScript (strict) |
| Routing | React Router v6 (data routers, `createBrowserRouter`) |
| Server state | TanStack Query v5 |
| Mock API | MSW v2 (browser + node), fixtures in `src/mocks/` |
| Styling | Tailwind CSS v3 driven by CSS variables in `src/styles/tokens.css` |
| Accessible primitives | Radix UI (Dialog, AlertDialog, Tabs, DropdownMenu, Popover, Switch, Checkbox, RadioGroup, Tooltip, Toast) |
| Command palette | `cmdk` |
| Icons | `lucide-react` (stroke 1.8–2, sizes 16 / 18 / 22) |
| Forms | React Hook Form + Zod |
| Dates / time zones | `date-fns` + `date-fns-tz` (all times shown in the user's zone, label it) |
| Fonts | `@fontsource/inter` (400–700) and `@fontsource/archivo` (600–900) |
| Tests | Vitest + Testing Library, Playwright for e2e, `@axe-core/playwright` for a11y |
| Lint/format | ESLint (typescript-eslint, jsx-a11y, react-hooks) + Prettier |

## Project layout to create

```
src/
  app/            router.tsx, providers.tsx, AppShell.tsx (sidebar + top bar)
  components/ui/  Button, IconButton, Badge(StatusBadge), Chip, Input, Select, Textarea,
                  Checkbox, Switch, Tabs, Card, Table (sortable), Pagination, Dialog,
                  AlertDialog, Drawer, Toast, EmptyState, Skeleton, Avatar, KeyHint
  components/     domain pieces: StoryRow, ClaimCard, EvidenceItem, PlatformPreview,
                  ScoreCardPreview, ReadinessList, DeliveryRow, AccountCard, NotificationItem
  features/       auth, overview, live-news, stories, studio, approvals, calendar,
                  queue, accounts, sources, settings, notifications, command-palette,
                  incident (pause), templates (graphic renderers)
  mocks/          handlers.ts, fixtures.ts (start from starter/src/mocks/fixtures.ts), browser.ts
  styles/         tokens.css (copy starter/src/styles/tokens.css), globals.css
  types/          domain.ts (copy starter/src/types/domain.ts)
  lib/            api.ts (fetch wrapper), permissions.ts, time.ts, format.ts
```

## Non-negotiable rules

- **Status is never color-only.** Every status badge shows its text label *and* a dot
  whose shape encodes meaning (circle = ok/neutral, rounded square = in progress/needs a
  look, square = failure/dispute). Use the single `<StatusBadge status=…>` component and
  the maps in `domain.ts`.
- **Delivery status is per target.** Never roll a post up to "Published" if any target
  failed; show partial success and offer "Retry failed targets only".
- **Never show secrets** (tokens, credential values). Show references (`vault:…`) only.
- **Disputed / rumor claims never flow into generated copy as fact.** The studio must show
  them as excluded.
- **Editing an approved revision creates a new revision and invalidates approval**;
  unpublished jobs for it are cancelled/blocked. An editor can't approve their own draft.
- **Destructive actions use AlertDialog** with consequences listed (disconnect account,
  cancel post, pause all, reject). Pause-all requires typing `PAUSE`.
- **Empty ≠ no news.** If a source is failing, say so where its items would appear.
- **Accessibility:** real `<button>`/`<a>`/`<label>`; visible focus ring
  (`3px solid var(--teal-action)`, offset 2px); 44×44 min targets; text contrast ≥ 4.5:1;
  `aria-live="polite"` for autosave, new-items banner and toasts; icon-only buttons get
  `aria-label`; full keyboard support for tables, tabs, dialogs and the calendar
  (rescheduling must work without drag).
- **Responsive:** design widths 1440, 1024 and 390. Sidebar collapses to icons at
  ≤1280, becomes a drawer at ≤1024. On mobile, multi-pane screens become tabs
  (Evidence / Draft / Preview) and dense tables become cards. Mobile priorities:
  approvals, story reading, publishing status (see screenshots 10–12).
- **Permissions:** hide actions the role can't take (see `docs/02-build-spec.md` § Roles)
  but still handle a server `403` with an inline error.
- No lorem ipsum, no real clubs/players/competitions. Use the fictional fixtures.
- Times always carry a zone label (e.g. `10:45 CST`).

## How to work

Build in the phases in `docs/05-build-plan.md`. After each phase:
1. `npm run typecheck && npm run lint && npm test` must pass.
2. Compare each finished screen against its screenshot at 1440 width and fix visual drift.
3. Run the Playwright a11y smoke test for the new routes.
4. Commit with a message naming the phase.

Ask the user before: changing the stack, adding a backend, or inventing business rules
not in the brief/spec. Everything else (component APIs, file names) is your call.
