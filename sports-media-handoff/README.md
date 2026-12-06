# Sports Media Newsroom — developer handoff

Front-end handoff for the internal AI-assisted sports newsroom (Ocelot Systems).
"Sports Media" is a placeholder brand name.

## Start here

**Using Claude Code?** Create an empty project folder, copy this whole folder into it as
`handoff/`, copy `handoff/CLAUDE.md` to the project root, then paste the Phase 0 prompt
from `docs/05-build-plan.md`. Go phase by phase.

**Human developer?** Read in this order:

| # | File | What it is |
|---|---|---|
| 1 | `CLAUDE.md` | Stack, project layout, non-negotiable rules |
| 2 | `docs/02-build-spec.md` | Every screen: route, layout, components, states, behavior, roles |
| 3 | `design/screenshots/` | 26 rendered screens — the visual target |
| 4 | `design/source/` | Design source per screen (exact styles + copy) + how to read it |
| 5 | `docs/03-data-model.md` | Entities, proposed REST endpoints, state machines, field limits |
| 6 | `docs/04-acceptance-checklist.md` | Definition of done + e2e journeys |
| 7 | `docs/05-build-plan.md` | 8 phases with ready-to-paste Claude Code prompts |
| 8 | `docs/01-product-brief.md` | Original product brief (also `original-brief.docx`) |

## Starter files (copy into the new app)

| File | Goes to |
|---|---|
| `starter/src/styles/tokens.css` | `src/styles/tokens.css` — colors, type, radii, spacing, elevation, dark theme |
| `starter/tailwind.config.ts` | project root — Tailwind utilities mapped to the tokens |
| `starter/src/types/domain.ts` | `src/types/domain.ts` — entities, status enums, badge metadata |
| `starter/src/mocks/fixtures.ts` | `src/mocks/fixtures.ts` — fictional sample data matching the designs |
| `design/tokens.json` | design tokens in JSON for other tools |

## What's designed

Desktop (1440, responsive): Overview, Live News, Story detail, Content Studio,
Approvals, Calendar, Publish Queue, Social Accounts, Sources, Settings, Notifications,
Login, Register (invite), Two-step verification, Command palette (⌘K), Emergency pause.
Mobile (390): Approvals inbox, Review & approve, Publishing status.
Graphics: Full-time result, Breaking news, Transfer update, Match preview.
Brand: tokens, status labels, controls, empty/loading/error patterns, proposed identity.

## Not designed yet

Templates library, Media Library, Brand Settings, Sports & Leagues, Automation, Users &
Roles, Activity Log, Analytics, Integration Health, Usage & Cost, Player comparison and
Standings templates, separate 1024 px frames. The build plan stubs these as placeholders.

## Open questions for the owner / backend team

1. Final brand name and logo (proposal "Halfspace" is on screenshot 17).
2. The companion API brief — endpoint names in `docs/03-data-model.md` are proposals.
3. SSO provider (OIDC/SAML) and whether email+password stays enabled.
4. Which sports/leagues ship after football; template asset licensing.
5. Real platform account IDs and sandbox vs production environments.
