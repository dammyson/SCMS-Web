Product requirements and designer handoff \| Version 1.0 \| Working
specification

Build an internal AI-assisted newsroom for Ocelot Systems that monitors
multiple authorized sports information sources, turns verified facts
into original sports content, and publishes branded posts to X,
Instagram and Facebook. The social pages are the audience-facing
product; the dashboard is for newsroom staff.

## Launch scope and priorities

| **Priority**   | **Capability**                                                                                                                                                                                              |
|----------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| P0 — MVP       | Global football first; source management, live news inbox, story verification, content studio, graphic templates, approval queue, scheduling, social account connection, delivery logs and basic analytics. |
| P1 — Expansion | Additional sports, carousels, reels and short original videos, configurable automation rules, advanced analytics, team workflows and more templates.                                                        |
| Not in MVP     | Consumer sports app or website, public user accounts, betting, live broadcast clips, automated follower engagement, or browser-based social posting.                                                        |

## Product users

- Owner/Admin: controls sources, brand, users, social connections,
  automation and emergency pause.

- Editor: researches, writes, generates media and submits drafts; cannot
  approve own work by default.

- Approver/Publisher: reviews evidence, rights and final creatives;
  approves, schedules or publishes approved revisions.

- Analyst: read-only performance and delivery reporting.

## Design deliverables

A Figma project with responsive desktop and mobile frames, reusable
component library, clickable end-to-end prototype, annotated interaction
states and API field mappings. Brand name is pending; use “Sports Media”
as a placeholder and propose an original brand identity, not an ESPN
lookalike.

# D01 — Navigation and design system

Desktop: collapsible left navigation, global search, timezone indicator,
notification bell, account menu and emergency publishing status at the
top. Use a three-column workspace only when adding an evidence panel
improves editorial decisions.

| **Navigation group** | **Screens**                                                        |
|----------------------|--------------------------------------------------------------------|
| Workspace            | Overview, Live News, Stories, Content Studio                       |
| Publishing           | Approvals, Calendar, Publish Queue, Social Accounts                |
| Assets               | Templates, Media Library, Brand Settings                           |
| Administration       | Sources, Sports & Leagues, Automation, Users & Roles, Activity Log |
| Reporting            | Analytics, Integration Health, Usage & Cost                        |

## Visual language

- Original editorial aesthetic: neutral graphite / off-white surfaces,
  vivid teal accent for actions, amber for developing stories, red for
  failures and green for confirmed states. Provide light and dark
  variants if time allows.

- Typography: readable sans-serif, bold editorial headlines, tabular
  score numerals; no competitor logos or copied layouts. Define colors,
  typography, border radii, spacing, elevation and icons as design
  tokens.

- Components: status badges with text, filter chips, search, sortable
  tables, cards, tabs, timeline, preview frame, forms, dialogs, toasts,
  pagination, empty and skeleton states.

- Accessibility: keyboard navigation, visible focus, descriptive labels,
  accessible contrast, alt-text entry, and status indicators that do not
  rely on color alone.

## Responsive behavior

Design at 1440 and 1024 px desktop/tablet and 390 px mobile. On mobile,
prioritize review, story reading, approval and publishing status;
convert multi-column panes to tabs and dense tables to readable cards.
Destructive actions require a clear confirmation dialog.

# D02 — Overview, sources and live inbox

| **Screen**   | **Required elements and actions**                                                                                                                                                                                                                                |
|--------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Overview     | Today’s ingested items, unique stories, pending approvals, scheduled and published posts, failed deliveries; activity timeline; channel health; urgent story queue; quick links to approve and compose. Show time range and last refresh.                        |
| Sources      | Table: name, type (RSS/API/manual), sport, tier, rights status, enabled, last success/error, next run. Add/edit drawer: URL, allowed fields, poll interval, language, credential reference, rights and retention notes. Test connection, pause and trigger sync. |
| Live News    | Filter by league, freshness, source tier, language, status and keyword. Each row shows headline, source, timestamps, duplicate cluster, evidence count; open source link, assign, dismiss, create story or merge.                                                |
| Story detail | Header: topic, confidence, verification state, sport/league, assignee. Evidence panel: source links, independent corroboration, timestamps, disputed claims. Actions: merge, split, verify, mark rumor, request research, generate draft.                        |

## Critical states

- Source unreachable: show last successful sync, cause, retry and
  disabled status; never imply an empty feed means no news.

- Incoming item restricted or expired: show why only metadata may be
  available; disable reuse of prohibited text/media.

- Duplicate or conflicting report: show related items and evidence, not
  multiple identical publish prompts.

- Live inbox refresh must preserve selected story and acknowledge newly
  arrived items without disrupting editing.

# D03 — Story and content studio

Design a desktop workbench with story evidence on the left, editable
content in the center and platform preview on the right. At small
widths, switch between Evidence, Editor and Preview tabs.

| **Panel**      | **Controls and content**                                                                                                                                                                                         |
|----------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Story facts    | Verified claim list with source links, time, confidence, event identity and conflict flags. Editor can add a fact with evidence or request verification.                                                         |
| Draft editor   | Headline, summary, article/caption, category (news, result, preview, transfer, stats, opinion), language, tone, hashtags and source attribution. Save, generate, regenerate field, compare version, undo.        |
| Platform tabs  | X: short caption, weighted character count, image preview. Instagram: caption, media required, visual cropping and alt text. Facebook: caption, link or photo preview. Separate platform versions, shared story. |
| Creative panel | Select graphic template, choose rights-cleared image or text-only mode, edit title/score/team labels, select ratio, render, inspect, download or select output. Track failed renders.                            |
| Readiness      | Show verification, rights, format validity, duplicate check, approval requirement, source references and scheduled time. Disable invalid submit/publish; explain blockers.                                       |

## Draft and revision rules

- Autosave with visible server confirmation; report edit conflicts and
  offer reload or copy changes.

- Regeneration creates a new revision without silently replacing
  approved content. Editing an approved revision invalidates approval
  for the new revision and cancels or blocks its unpublished jobs.

- No synthetic athlete photograph, fabricated quote, rumor framed as
  fact, or automatically copied original article.

Prototype example (fictional): “North City 2–1 East United” final score.
Show evidence from an authorized feed, generate three unique captions,
render a score card and submit for review.

# D04 — Approvals, calendar and publication

| **Screen**        | **Required elements and actions**                                                                                                                                                                                             |
|-------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Approvals         | Inbox with age, priority, category, verification, platform targets and assignee. Detail shows immutable revision, original sources, rights and all selected previews. Approve, reject with reason, request changes, reassign. |
| Calendar          | Week/month/list views, account and league filters, local timezone label, scheduled cards with status. Select a time/date, reschedule or cancel through validated controls; accessible non-drag option.                        |
| Publish queue     | One row per platform/account delivery; planned time, attempt count, status, external post ID/link, last error and retry eligibility. Partial success shown per platform; retry only failed targets.                           |
| Social accounts   | Connect X, Instagram professional account, Facebook Page. Show account identity, environment, granted capabilities, token health, last successful test, reconnect and disconnect. Never expose secrets.                       |
| Incident controls | Global publishing pause, per-account pause, duplicate-uncertain state and reconciling status. Cancel unsent jobs, flag correction, see remote post and record correction outcome.                                             |

## End-to-end interaction

Live News → Story → Verify → Generate Draft → Render Graphic → Review →
Approve → Schedule/Publish → Monitor → Correct if needed.

## State labels to design

Story: new, researching, verified, disputed, rejected. Draft: draft, in
review, changes requested, approved, superseded. Delivery: scheduled,
queued, publishing, published, retry wait, failed, unknown, cancelled.
The delivery status is independent for each target; never mark all
channels published if one fails.

# D05 — Creative templates and media

Produce original, consistent graphics as reusable templates. The first
release should rely on structured fields and rights-cleared assets
rather than generating a new layout with AI for every news item.

| **Template**        | **Editable fields**                                                                |
|---------------------|------------------------------------------------------------------------------------|
| Breaking news       | Headline, subheadline, label, date, optional image, brand logo.                    |
| Full-time result    | Home/away team names, verified score, competition, date, optional licensed logos.  |
| Transfer update     | Player name, clubs, confirmed/rumor label, evidence-backed status, optional photo. |
| Match preview       | Teams, kickoff time and timezone, venue, competition.                              |
| Player comparison   | Two names, metric labels/values, season, data source and context.                  |
| Standings / roundup | Competition, ranked rows, played/points and as-of time; roundup headline list.     |

## Deliverables per template

- Master editable layout, component constraints, field length limits,
  safe zones and font fallback. Include
  no-photo/long-headline/unknown-logo examples.

- Export targets: 1080 × 1350 and 1080 × 1080 feed images; 1200 × 675
  landscape by design preference. P1: 1080 × 1920 vertical video/reel.
  Adapter validates actual platform requirements before upload.

- Media library: thumbnail, type, dimensions, owner, source URL,
  permitted uses/platforms, expiration and clearance status. Search,
  tag, upload, preview and replace. Block unlicensed or expired assets.

- Use a graphic credit/attribution field only when required by the
  license; source citation does not substitute for permission.

Brand settings: logo variants, color palette, typography, brand tone,
default attribution, template version and preview. Changes apply to new
renders only.

# D06 — Administration, analytics and handoff

| **Screen**      | **Required design**                                                                                                                                                                                                                                                |
|-----------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Automation      | Rule list by sport/category/source tier; manual, approval or auto modes; disabled by default. Conditions, schedule, maximum posts per account, dry-run results and audit history. Only verified structured results become eligible for auto after launch sign-off. |
| Analytics       | Platform/date/campaign filters, published count, available views/impressions, reactions, comments, shares, follower changes. Explicit unavailable vs zero; link to content and refresh timestamp.                                                                  |
| Users and roles | Invite/deactivate user, role permissions and assignment; hide prohibited actions and display server authorization failures.                                                                                                                                        |
| Health / cost   | Source sync age, job backlog, adapter health, token expiry, LLM usage and estimated spend; configured limits and alerts.                                                                                                                                           |
| Activity log    | Actor, action, subject, time, before/after summary and correlation ID. Filter/export; do not display access tokens.                                                                                                                                                |

## Designer acceptance checklist

- Figma includes every P0 screen and the connected story-to-post
  journey; desktop/mobile frames and states for no data, loading,
  permission denied, network failure and partial publish.

- All required inputs and actions have clear validation,
  enabled/disabled conditions, accessible labels and confirmations where
  appropriate.

- Map UI entities and statuses to the companion API brief; use sample
  data rather than implying real sports reports.

- Prototype includes successful publishing, rejection and revision,
  source conflict, disconnected account, duplicate-uncertain delivery
  and correction workflows.

- Review with backend team before development; finalize the brand name,
  supported sports, accounts and template assets with the owner.
