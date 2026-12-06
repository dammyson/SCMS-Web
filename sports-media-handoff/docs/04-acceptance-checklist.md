# Acceptance checklist

Tick every box before calling a phase done. Items marked ★ come straight from the brief.

## Visual
- [ ] Each built screen matches its screenshot at 1440 px (spacing, type, color, copy).
- [ ] Works at 1024 px (rail sidebar, wrapped headers) and 390 px (tabs/cards, bottom nav).
- [ ] Light theme complete; dark theme tokens applied without contrast failures.
- [ ] Fonts: Archivo headings/score numerals (tabular), Inter body.

## Accessibility ★
- [ ] Keyboard only: every control reachable, visible focus ring, logical order.
- [ ] Dialogs trap focus, restore it on close, `Esc` closes non-destructive ones.
- [ ] Status never relies on color alone (label + dot shape).
- [ ] Inputs have labels; errors linked with `aria-describedby`; required marked.
- [ ] Icon-only buttons have `aria-label`; decorative SVG `aria-hidden`.
- [ ] `aria-live` for autosave, new-item banner, toasts, publishing status.
- [ ] axe: zero serious/critical violations on every route.
- [ ] Calendar rescheduling works without drag. Alt-text entry exists for images.

## Behavior ★
- [ ] Live News refresh keeps selection and announces new items without reordering.
- [ ] Unreachable source shows last success, cause, retry; empty feed never implies no news.
- [ ] Restricted items show metadata only and block text/media reuse.
- [ ] Duplicates/conflicts show grouped evidence, not repeated publish prompts.
- [ ] Studio: autosave with server confirmation; conflict → Reload / Copy changes.
- [ ] Regenerate makes a new revision; editing an approved revision invalidates approval.
- [ ] Disputed/rumor claims excluded from generated copy and flagged.
- [ ] Submit/Publish disabled with explanation when any readiness check blocks.
- [ ] Editor cannot approve own work; hidden actions + inline 403 handling.
- [ ] Per-target delivery status; partial success visible; retry failed targets only.
- [ ] Unknown (duplicate-uncertain) deliveries never auto-retry; reconcile flow works.
- [ ] Correction flow records issue, action and outcome.
- [ ] Global pause (type PAUSE) and per-account pause; banner + top bar reflect state.
- [ ] Disconnect account confirms and lists cancelled jobs. Secrets never rendered.
- [ ] All times show a zone label.

## States per screen ★
- [ ] Loading (skeleton) · Empty · Error with retry · Permission denied · Offline.
- [ ] Publishing screens: partial publish, unknown, disconnected account.

## Prototype journeys ★ (Playwright e2e against MSW)
- [ ] Happy path: Live News → Story → Verify → Generate draft → Render → Submit →
      Approve & schedule → Queue shows published.
- [ ] Rejection & revision: reject with reason → editor edits → new revision → approve.
- [ ] Source conflict: conflicting item → story shows disputed claim → excluded from draft.
- [ ] Disconnected account: Instagram token rejected → partial publish → reconnect → retry
      failed target only.
- [ ] Duplicate-uncertain: unknown X delivery → "It was posted — link it".
- [ ] Correction: flag published post → record outcome.
- [ ] Auth: login → 2FA → overview; invite → register → 2FA enrol; locked account.

## Engineering
- [ ] `typecheck`, `lint`, unit tests, e2e and a11y tests green in CI.
- [ ] No `any` in feature code; API access only via `src/lib/api.ts` + query hooks.
- [ ] Bundle split per route; initial JS < 250 KB gzip.
