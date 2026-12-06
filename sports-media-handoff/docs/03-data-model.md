# Data model & API mapping

Types live in `starter/src/types/domain.ts`; sample data in `starter/src/mocks/fixtures.ts`.
The brief mentions a **companion API brief** from the backend team — it isn't in this
package. Until it arrives, build against MSW with the endpoints below, keep all fetches
in `src/lib/api.ts` + one query-hook file per feature, so remapping is a single-file change.

## Entities → screens

| Entity | Used on |
|---|---|
| `User`, `Invitation`, `Role` | Login, Register, 2FA, Settings, shell, permissions |
| `Source` | Sources, Overview (health), Live News (source names), alerts |
| `NewsItem` (+ cluster fields) | Live News |
| `Story`, `Claim`, `Evidence` | Story detail, Studio facts panel, Approvals checks |
| `Draft`, `Revision`, `PlatformVersion`, `Render` | Studio, Approvals, mobile review |
| `ReadinessCheck` | Studio readiness, Approvals check tiles |
| `ApprovalRequest` | Approvals, Overview KPI, mobile inbox |
| `ScheduledPost` | Calendar, Overview "next scheduled" |
| `DeliveryJob` | Publish Queue, mobile status, Overview failures |
| `SocialAccount` | Social Accounts, Overview channel health, Calendar warnings |
| `PublishingState` | Top bar, Pause dialog, banners |
| `AppNotification`, `NotificationPrefs` | Notifications, Settings, bell count |
| `ActivityEntry` | Overview activity, Activity Log (later) |
| `MediaAsset` | Studio image picker, Media Library (later) |

## Proposed REST endpoints (mock with MSW)

```
POST   /auth/login                 {email,password,remember} → {requires2fa, user?}
POST   /auth/sso/start             → {redirectUrl}
POST   /auth/2fa/verify            {code, trustDevice} → {user}
POST   /auth/logout
GET    /invitations/:token         → Invitation
POST   /invitations/:token/accept  {fullName, displayName, password, timeZone}
GET    /me                         → User
PATCH  /me                         profile fields
GET    /me/notification-prefs      PUT same
GET    /me/sessions                DELETE /me/sessions/:id

GET    /overview?range=today|24h|7d
GET    /sources                    POST /sources   PATCH /sources/:id
POST   /sources/:id/test           POST /sources/:id/sync   POST /sources/:id/pause
GET    /items?league=&freshness=&tier=&lang=&status=&q=&page=   (since= for "new items" banner)
POST   /items/:id/dismiss          POST /items/:id/assign {userId}
POST   /stories {itemIds}          POST /stories/merge {storyIds}   POST /stories/:id/split
GET    /stories/:id                PATCH /stories/:id {status|isRumor|assigneeId}
POST   /stories/:id/claims         POST /stories/:id/research-request
POST   /stories/:id/drafts         → Draft (generate)
GET    /drafts/:id                 PATCH /drafts/:id/revisions/:rev (autosave, If-Match: rev etag)
POST   /drafts/:id/revisions/:rev/regenerate {field}
POST   /drafts/:id/revisions/:rev/render {templateId, ratio, fields, imageAssetId?}
GET    /drafts/:id/readiness
POST   /drafts/:id/submit
GET    /approvals?filter=mine|all|changes   GET /approvals/:id
POST   /approvals/:id/approve {mode: schedule|now, at?}
POST   /approvals/:id/reject {reason, note}  POST /approvals/:id/request-changes {note}
PATCH  /approvals/:id {assigneeId}
GET    /schedule?from=&to=&account=&league=   PATCH /schedule/:id {at, targets}  DELETE /schedule/:id
GET    /deliveries?status=         POST /deliveries/:id/retry   POST /deliveries/:id/reconcile {posted, externalUrl?}
POST   /deliveries/:id/correction {issue, action, text}
GET    /accounts                   POST /accounts/:id/test  /reconnect  /pause  DELETE /accounts/:id
GET    /publishing-state           POST /publishing/pause {reason}  POST /publishing/resume
GET    /notifications?kind=        POST /notifications/read-all  PATCH /notifications/:id {read}
GET    /search?q=                  → {stories, posts, people}
```

Conventions: UTC ISO strings on the wire; `409 Conflict` on autosave when the revision
etag moved (drives the edit-conflict banner); `403` bodies `{code:"forbidden", message}`;
list endpoints return `{items, nextCursor}`.

## State machines (enforce in UI, server is authoritative)

```
Story:    new → researching → verified | disputed → (rejected from any)
Draft:    draft → in_review → approved | changes_requested → draft (new revision)
          approved → superseded (when a newer revision is approved)
          editing an approved revision ⇒ new revision (draft), approval invalidated,
          unpublished jobs for the old one cancelled
Delivery: scheduled → queued → publishing → published
                                       ↘ retry_wait → publishing (auto, bounded)
                                       ↘ failed (manual retry when retryEligible)
                                       ↘ unknown (no auto-retry; manual reconcile)
          scheduled/queued → cancelled
```

## Field limits (validate client-side, server re-checks)

| Field | Limit |
|---|---|
| X caption | 280 weighted (URLs = 23, CJK/emoji = 2) |
| Instagram caption | 2,200 chars, 30 hashtags, media required, alt text required |
| Facebook caption | 63,206 chars |
| Template team name | 14 chars before font step-down; 20 max |
| Template headline | 70 chars before step-down; 110 max |
| Reject reason | required enum + optional note ≤ 500 |
| Password | ≥ 12, upper+lower, number, symbol |
