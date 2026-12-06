# Design source files

Each `*.dc.html` file is one screen from the design canvas. They are **reference, not
production code**: they use a small design-tool runtime (`support.js`, not included), so
they won't open as working pages in a browser. Read them as text:

- Markup inside `<x-dc>` is the layout. Inline `style="…"` attributes hold the exact
  pixel values, colors, radii and font settings — copy these into components/tokens.
- `{{name}}` placeholders are filled by the `<script data-dc-script>` block at the bottom
  (`renderVals()`); that block also shows the sample data and simple interactions
  (tab switching, password rules, filters) the prototype supports.
- `<sc-for>` = repeat over a list, `<sc-if>` = conditional, `<dc-import name="Sidebar">` =
  embeds the shared Sidebar / TopBar component files.
- `canvas.json` lists every screen, its frame size and which page it sits on.

| File | Screen | Screenshot |
|---|---|---|
| Main.dc.html | Overview | 01 |
| LiveNews.dc.html | Live News | 02 |
| Story.dc.html | Story detail | 03 |
| Studio.dc.html | Content Studio | 04 |
| Approvals.dc.html | Approvals | 05 |
| Calendar.dc.html | Calendar | 06 |
| PublishQueue.dc.html | Publish Queue | 07 |
| SocialAccounts.dc.html | Social Accounts | 08 |
| Sources.dc.html | Sources | 09 |
| MobileApprovals / MobileReview / MobileStatus | Mobile 390 | 10–12 |
| TplFullTime / TplBreaking / TplTransfer / TplPreview | Graphic templates | 13–16 |
| Brand.dc.html | Tokens & components | 17 |
| Sidebar.dc.html, TopBar.dc.html | Shared shell | 18–19 |
| Login / Register / TwoFactor | Auth | 20–22 |
| Settings / Notifications | Account | 23–24 |
| CommandPalette / PauseAll | Global overlays | 25–26 |

Screenshots are scaled renders (not 1:1 pixels), and some show a fallback font. Trust
the source and `canvas.json` frame sizes for exact values.
