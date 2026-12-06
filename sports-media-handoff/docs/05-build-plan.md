# Build plan — phases and ready-to-paste Claude Code prompts

Run these one phase at a time from the project root (with this handoff folder copied in
as `./handoff`). Wait for each phase to pass its checks before starting the next.

---

### Phase 0 — Scaffold
> Read handoff/CLAUDE.md and handoff/docs/02-build-spec.md. Scaffold a Vite + React 18 +
> TypeScript (strict) app with the exact stack in CLAUDE.md. Copy
> handoff/starter/src/styles/tokens.css, handoff/starter/src/types/domain.ts,
> handoff/starter/src/mocks/fixtures.ts and handoff/starter/tailwind.config.ts into place.
> Set up MSW, TanStack Query, React Router with every route from the build spec (placeholder
> pages for now), ESLint/Prettier, Vitest, Playwright with axe. Add npm scripts: dev, build,
> typecheck, lint, test, e2e. Commit.

### Phase 1 — Design system components
> Build src/components/ui from screenshot 17 (Brand.dc.html) and the patterns across all
> screens: Button (primary/secondary/destructive/ghost, sizes 36/40/44/50), IconButton,
> StatusBadge (driven by STATUS_META, dot shapes), Chip/FilterChip, Input, Select, Textarea,
> Checkbox, Switch, RadioCard, Tabs, Card, Table (sortable headers, row selection,
> overflow container), Pagination, Dialog, AlertDialog, Drawer, Toast, EmptyState,
> Skeleton, Avatar, KeyHint, Tooltip. Add a /dev/components route that shows every
> component and state. Write tests for StatusBadge and Table keyboard behavior.

### Phase 2 — App shell & auth
> Build AppShell (Sidebar + TopBar) exactly as Sidebar.dc.html / TopBar.dc.html, with
> collapse to icon rail ≤1280 px and drawer ≤1024 px. Then Login, Register (invite),
> Two-step verification (screens 20–22) with RHF + Zod, MSW auth handlers, a session
> context, route guards, and role-based permission helpers (spec §19).

### Phase 3 — Monitor: Overview, Live News, Story detail, Sources
> Build screens 1, 2, 3, 9 per spec §4–6 and §12, including the new-items banner that
> preserves selection, URL-persisted filters, restricted-item tag, unreachable-source alert,
> source drawer, merge/split/mark-rumor dialogs.

### Phase 4 — Create: Content Studio + graphic templates
> Build the four templates (screens 13–16) as React components in features/templates that
> render at exact pixel size and scale down for previews, with font step-down for long
> text and no-photo variants. Then build Content Studio (screen 4, spec §7): three-column
> workbench → tabs below 1200 px, platform tabs with 3 caption options, counters, creative
> panel, live preview, readiness list that gates Submit, autosave with aria-live status,
> 409 edit-conflict banner, compare-versions dialog.

### Phase 5 — Review & publish: Approvals, Calendar, Queue, Accounts, Pause
> Build screens 5–8 and 26 per spec §8–11 and §16: approvals inbox + locked revision
> detail + reject-with-reason, calendar week/month/list with accessible reschedule panel,
> per-target delivery table with partial-publish alert, duplicate-uncertain reconcile,
> correction flow, account cards with disconnect AlertDialog, global pause (type PAUSE)
> wired to TopBar state.

### Phase 6 — Settings, notifications, command palette, mobile
> Build Settings (screen 23, 4 tabs incl. notification matrix and theme switch that sets
> data-theme), Notifications (24), command palette with cmdk (25), then the 390 px
> experience (10–12): bottom tab bar, approvals inbox, review tabs with sticky actions,
> publishing status cards.

### Phase 7 — Hardening
> Add loading/empty/error/forbidden/offline states to every route (spec §20). Write the
> Playwright journeys in docs/04-acceptance-checklist.md. Run axe on every route and fix
> all serious issues. Check visual parity with each screenshot at 1440/1024/390 and list
> any remaining gaps.

---

## Not designed yet (build as placeholders, ask before designing)
Templates library, Media Library, Brand Settings, Sports & Leagues, Automation rules,
Users & Roles, Activity Log, Analytics, Integration Health, Usage & Cost, Player comparison
& Standings templates. The brief describes their content (docs/01-product-brief.md § D05–D06);
reuse the existing table/card/drawer patterns.
