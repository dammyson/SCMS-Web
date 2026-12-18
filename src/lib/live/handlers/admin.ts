// Media Library, Sports & Leagues, Automation and Brand Settings on the backend's /assets,
// /sports + /leagues + /teams + /players, /automation-rules and /brand-settings endpoints.
import { ApiError } from "@/lib/api";
import type { Platform } from "@/types/domain";
import { ball, bget, bpatch, bpost } from "../backend";
import { refMe, refSources, refSports, refUsers } from "../ref";
import { invalid, route } from "../router";
import type { BAsset } from "../types";

async function requirePerm(perm: string, who: string) {
  const me = await refMe();
  if (!me.permissions.includes(perm)) throw new ApiError(403, "forbidden", `Only ${who} can change this.`);
  return me;
}

const has = async (perm: string) => (await refMe()).permissions.includes(perm);
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const aliases = (v: unknown) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
const needVersion = (v: unknown): number =>
  typeof v === "number" ? v : invalid("Reload the page and try again.");

// ─── Brand ────────────────────────────────────────────────────────────────
export interface CardColoursDto {
  ink: string;
  accent: string;
  paper: string;
}
export interface Brand {
  name: string;
  handle: string;
  /** Null until card colours are saved here: cards then use the card design's own colours. */
  colours: CardColoursDto | null;
  rumorLabel: string;
  developingLabel: string;
  version: number;
  canEdit: boolean;
}

interface BBrand {
  name: string;
  handle: string | null;
  colors: Record<string, string>;
  rumor_label: string;
  developing_label: string;
  version: number;
}

const HEX = /^#[0-9a-f]{6}$/i;

async function toBrand(b: BBrand): Promise<Brand> {
  const c = b.colors ?? {};
  return {
    name: b.name,
    handle: b.handle ?? "",
    // "paper" is only ever written by this screen, so its presence means card colours were chosen.
    colours: c.paper && c.primary && c.accent ? { ink: c.primary, accent: c.accent, paper: c.paper } : null,
    rumorLabel: b.rumor_label,
    developingLabel: b.developing_label,
    version: b.version,
    canEdit: await has("brand:write"),
  };
}

// ─── Media ────────────────────────────────────────────────────────────────
export type MediaTab = "upload" | "logo" | "render";
export interface LibraryAsset {
  id: string;
  kind: MediaTab;
  filename: string;
  previewUrl: string | null;
  width: number | null;
  height: number | null;
  sizeBytes: number | null;
  mime: string;
  status: "pending_upload" | "ready" | "quarantined" | string;
  clearance: "pending" | "cleared" | "rejected" | "expired";
  altText: string;
  credit: string;
  license: string;
  holder: string;
  commercial: boolean;
  expiresAt: string | null;
  createdAt: string;
  uploadedBy: string;
  version: number;
}

type BAssetFull = BAsset & {
  version: number;
  preview_url: string | null;
  rights_scope: BAsset["rights_scope"] & { holder?: string; commercial?: boolean };
  provenance: BAsset["provenance"] & { renderer?: string };
};

function toAsset(a: BAssetFull, names: Map<string, string>): LibraryAsset {
  const kind: MediaTab = a.kind === "logo" ? "logo" : a.kind === "render" ? "render" : "upload";
  const by = a.provenance?.uploaded_by;
  return {
    id: a.id,
    kind,
    filename:
      a.provenance?.filename ?? (kind === "render" ? "Rendered card" : a.alt_text?.slice(0, 60) || "Image"),
    previewUrl: a.preview_url,
    width: a.width,
    height: a.height,
    sizeBytes: a.size_bytes,
    mime: a.mime,
    status: a.status,
    clearance: a.clearance,
    altText: a.alt_text ?? "",
    credit: a.credit ?? "",
    license: a.rights_scope?.license ?? "",
    holder: a.rights_scope?.holder ?? "",
    commercial: a.rights_scope?.commercial === true,
    expiresAt: a.expires_at,
    createdAt: a.created_at,
    uploadedBy: kind === "render" ? "Studio" : (by && names.get(by)) || "A teammate",
    version: a.version,
  };
}

async function userNames() {
  return new Map((await refUsers()).map((u) => [u.id, u.name || u.email.split("@")[0]!]));
}

/** Signed upload links carry the server's public origin; the dev server proxies /api, so go same-origin. */
function sameOrigin(url: string): string {
  try {
    const u = new URL(url, window.location.href);
    return u.pathname.startsWith("/api/") ? `${u.pathname}${u.search}` : u.href;
  } catch {
    return url;
  }
}

const MAX_UPLOAD = 15 * 1024 * 1024;

function rightsCheck(clearance: string, b: { license?: string; holder?: string; commercial?: boolean }) {
  if (clearance === "cleared" && !(str(b.license) && str(b.holder) && b.commercial === true))
    invalid("To clear an image for posting, add its licence and rights holder and confirm commercial use.");
}

// ─── Catalog ──────────────────────────────────────────────────────────────
export interface CatalogEntry {
  id: string;
  sportId: string;
  name: string;
  aliases: string[];
}
export interface CatalogLeague extends CatalogEntry {
  slug: string;
}
export interface CatalogTeam extends CatalogEntry {
  leagueId: string | null;
  shortName: string;
}
export interface CatalogPlayer extends CatalogEntry {
  teamId: string | null;
}
export interface Catalog {
  sports: Array<{ id: string; name: string; slug: string }>;
  leagues: CatalogLeague[];
  teams: CatalogTeam[];
  players: CatalogPlayer[];
  canEdit: boolean;
}

interface BLeague {
  id: string;
  sport_id: string;
  slug: string;
  name: string;
  aliases: string[];
}
interface BTeam {
  id: string;
  sport_id: string;
  league_id: string | null;
  name: string;
  short_name: string | null;
  aliases: string[];
}
interface BPlayer {
  id: string;
  sport_id: string;
  team_id: string | null;
  name: string;
  aliases: string[];
}

const toLeague = (l: BLeague): CatalogLeague => ({
  id: l.id,
  sportId: l.sport_id,
  slug: l.slug,
  name: l.name,
  aliases: l.aliases ?? [],
});
const toTeam = (t: BTeam): CatalogTeam => ({
  id: t.id,
  sportId: t.sport_id,
  leagueId: t.league_id,
  name: t.name,
  shortName: t.short_name ?? "",
  aliases: t.aliases ?? [],
});
const toPlayer = (p: BPlayer): CatalogPlayer => ({
  id: p.id,
  sportId: p.sport_id,
  teamId: p.team_id,
  name: p.name,
  aliases: p.aliases ?? [],
});

const KINDS = { leagues: toLeague, teams: toTeam, players: toPlayer } as const;
type Kind = keyof typeof KINDS;
const kindOf = (k: string): Kind => (k in KINDS ? (k as Kind) : invalid("Unknown catalog list."));

function catalogBody(kind: Kind, b: Record<string, unknown>, create: boolean) {
  const out: Record<string, unknown> = {};
  if (create || "name" in b) {
    const name = str(b.name);
    if (!name) invalid("Enter a name.");
    out.name = name;
  }
  if (create) {
    if (!str(b.sportId)) invalid("Pick a sport.");
    out.sport_id = b.sportId;
  }
  if (create || "aliases" in b) out.aliases = aliases(b.aliases);
  if (kind === "teams") {
    if (create || "leagueId" in b) out.league_id = str(b.leagueId) || null;
    if (create || "shortName" in b) out.short_name = str(b.shortName) || null;
  }
  if (kind === "players" && (create || "teamId" in b)) out.team_id = str(b.teamId) || null;
  return out;
}

// ─── Automation ───────────────────────────────────────────────────────────
export const RULE_CATEGORIES = ["match_result", "news", "preview", "transfer", "comparison"] as const;
export type RuleCategory = (typeof RULE_CATEGORIES)[number];
export type RuleMode = "off" | "suggest" | "auto_draft" | "auto_publish";

export interface AutomationRule {
  id: string;
  name: string;
  category: RuleCategory;
  sportId: string | null;
  allowedSourceIds: string[];
  mode: RuleMode;
  minVerifiedClaims: number;
  minConfidence: number | null;
  maxSourceTier: number | null;
  perDay: number | null;
  /** auto_publish only: minutes between approval and posting (0 = post at once). */
  holdMinutes: number;
  /** auto_publish only: minimum minutes between automated posts on one account. */
  minGapMinutes: number;
  platforms: Platform[];
  enabled: boolean;
  version: number;
  effectiveAt: string | null;
  createdAt: string;
}

export interface Autopost {
  enabled: boolean;
  /** AUTOMATION_AUTO_PUBLISH_ENABLED on the server; the switch can't turn on without it. */
  serverAllows: boolean;
  changedAt: string | null;
  pendingJobs: number;
  cancelledJobs?: number;
}

interface BAutopost {
  enabled: boolean;
  server_allows: boolean;
  changed_at: string | null;
  pending_jobs?: number;
  cancelled_jobs?: number;
}

const toAutopost = (a: BAutopost): Autopost => ({
  enabled: a.enabled,
  serverAllows: a.server_allows,
  changedAt: a.changed_at,
  pendingJobs: a.pending_jobs ?? 0,
  cancelledJobs: a.cancelled_jobs,
});

export const DEFAULT_HOLD_MINUTES = 30;

export interface Simulation {
  hours: number;
  wouldActOn: Array<{ storyId: string; title: string }>;
  skipped: Array<{ storyId: string; title: string; reasons: string[] }>;
  note: string;
}

interface BRule {
  id: string;
  name: string;
  category: RuleCategory;
  sport_id: string | null;
  allowed_source_ids: string[];
  mode: RuleMode;
  thresholds: { min_verified_claims?: number; min_confidence?: number; max_source_tier?: number };
  quotas: { per_day?: number; hold_minutes?: number; min_gap_minutes?: number };
  platforms: Platform[];
  enabled: boolean;
  version: number;
  effective_at: string | null;
  created_at: string;
}

const toRule = (r: BRule): AutomationRule => ({
  id: r.id,
  name: r.name,
  category: r.category,
  sportId: r.sport_id,
  allowedSourceIds: (r.allowed_source_ids ?? []).map(String),
  mode: r.mode,
  minVerifiedClaims: Number(r.thresholds?.min_verified_claims ?? 1),
  minConfidence: r.thresholds?.min_confidence ?? null,
  maxSourceTier: r.thresholds?.max_source_tier ?? null,
  perDay: r.quotas?.per_day ?? null,
  holdMinutes: Number(r.quotas?.hold_minutes ?? DEFAULT_HOLD_MINUTES),
  minGapMinutes: Number(r.quotas?.min_gap_minutes ?? 0),
  platforms: r.platforms ?? [],
  enabled: r.enabled,
  version: r.version,
  effectiveAt: r.effective_at,
  createdAt: r.created_at,
});

function ruleBody(b: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  if ("name" in b) {
    const name = str(b.name);
    if (!name) invalid("Give the rule a name.");
    out.name = name;
  }
  if ("mode" in b) out.mode = b.mode;
  if ("enabled" in b) out.enabled = !!b.enabled;
  if ("platforms" in b) out.platforms = b.platforms;
  if ("allowedSourceIds" in b) out.allowed_source_ids = b.allowedSourceIds;
  if ("minVerifiedClaims" in b || "minConfidence" in b || "maxSourceTier" in b) {
    const t: Record<string, number> = { min_verified_claims: Math.max(0, Number(b.minVerifiedClaims ?? 1)) };
    if (b.minConfidence != null && b.minConfidence !== "") {
      const c = Number(b.minConfidence);
      if (!(c >= 0 && c <= 1)) invalid("Minimum confidence is between 0 and 1.");
      t.min_confidence = c;
    }
    if (b.maxSourceTier != null && b.maxSourceTier !== "") t.max_source_tier = Number(b.maxSourceTier);
    out.thresholds = t;
  }
  if ("perDay" in b || "holdMinutes" in b || "minGapMinutes" in b) {
    // quotas is replaced as a whole, so the form always sends all three
    const q: Record<string, number> = {};
    if (b.perDay) q.per_day = Number(b.perDay);
    if (b.holdMinutes != null && b.holdMinutes !== "") q.hold_minutes = Math.max(0, Number(b.holdMinutes));
    if (b.minGapMinutes) q.min_gap_minutes = Math.max(0, Number(b.minGapMinutes));
    out.quotas = q;
  }
  if ("effectiveAt" in b) out.effective_at = b.effectiveAt || null;
  return out;
}

export const adminRoutes = [
  // Brand
  route("get", "/brand", async () => toBrand(await bget<BBrand>("/brand-settings"))),
  route("patch", "/brand", async ({ body }) => {
    const b = (body ?? {}) as Partial<Brand> & { expectedVersion?: number; colours?: CardColoursDto };
    const out: Record<string, unknown> = { expected_version: needVersion(b.expectedVersion) };
    if (b.name !== undefined) {
      if (!str(b.name)) invalid("Enter the brand name.");
      out.name = str(b.name);
    }
    if (b.handle !== undefined) out.handle = str(b.handle).replace(/^@/, "") || null;
    if (b.rumorLabel !== undefined) out.rumor_label = str(b.rumorLabel) || "RUMOUR";
    if (b.developingLabel !== undefined) out.developing_label = str(b.developingLabel) || "DEVELOPING";
    if (b.colours) {
      const { ink, accent, paper } = b.colours;
      if (![ink, accent, paper].every((c) => HEX.test(c ?? "")))
        invalid("Colours must be hex codes in the form #RRGGBB.");
      out.colors = { primary: ink, accent, paper };
    }
    return toBrand(await bpatch<BBrand>("/brand-settings", out));
  }),

  // Media
  route("get", "/media-library", async ({ query }) => {
    const tab = (query.get("tab") ?? "upload") as MediaTab;
    const [assets, names, canEdit] = await Promise.all([
      ball<BAssetFull>("/assets", { kind: tab }, 400),
      userNames(),
      has("assets:write"),
    ]);
    const items = assets.map((a) => toAsset(a, names)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { items, canEdit };
  }),
  route("post", "/media-library/upload", async ({ body }) => {
    const b = (body ?? {}) as {
      file?: File;
      kind?: "upload" | "logo";
      altText?: string;
      credit?: string;
      license?: string;
      holder?: string;
      commercial?: boolean;
      clear?: boolean;
    };
    const file = b.file;
    if (!(file instanceof File)) invalid("Choose an image.");
    if (!["image/png", "image/jpeg"].includes(file!.type)) invalid("Use a PNG or JPEG image.");
    if (file!.size > MAX_UPLOAD) invalid("That image is over 15 MB.");
    if (!str(b.altText)) invalid("Describe the image (alt text) for people using screen readers.");
    const clearance = b.clear ? "cleared" : "pending";
    rightsCheck(clearance, b);
    const created = await bpost<{
      asset: BAssetFull;
      upload_url: string;
      upload_headers: Record<string, string>;
    }>("/assets", {
      mime: file!.type,
      size_bytes: file!.size,
      filename: file!.name.slice(0, 200),
      alt_text: str(b.altText),
      credit: str(b.credit) || null,
      kind: b.kind === "logo" ? "logo" : "upload",
      rights_scope: {
        ...(str(b.license) ? { license: str(b.license) } : {}),
        ...(str(b.holder) ? { holder: str(b.holder) } : {}),
        commercial: b.commercial === true,
      },
    });
    const put = await fetch(sameOrigin(created.upload_url), {
      method: "PUT",
      headers: created.upload_headers,
      body: file,
    });
    if (!put.ok) throw new ApiError(put.status, "upload_failed", "The image didn't upload. Try again.");
    const done = await bpost<BAssetFull>(`/assets/${created.asset.id}/finalize`, { clearance });
    return toAsset({ ...done, preview_url: null }, await userNames());
  }),
  route("patch", "/media-library/:id", async ({ params, body }) => {
    const b = (body ?? {}) as {
      expectedVersion?: number;
      altText?: string;
      credit?: string;
      license?: string;
      holder?: string;
      commercial?: boolean;
      clearance?: "cleared" | "pending" | "rejected";
      expiresAt?: string | null;
    };
    const out: Record<string, unknown> = { expected_version: needVersion(b.expectedVersion) };
    if (b.altText !== undefined) out.alt_text = str(b.altText) || null;
    if (b.credit !== undefined) out.credit = str(b.credit) || null;
    if (b.license !== undefined || b.holder !== undefined || b.commercial !== undefined)
      out.rights_scope = {
        license: str(b.license),
        holder: str(b.holder),
        commercial: b.commercial === true,
      };
    if (b.expiresAt !== undefined) out.expires_at = b.expiresAt || null;
    if (b.clearance) {
      rightsCheck(b.clearance, b);
      out.clearance = b.clearance;
    }
    const a = await bpatch<BAssetFull>(`/assets/${params.id}`, out);
    return toAsset({ ...a, preview_url: null }, await userNames());
  }),

  // Sports & Leagues
  route("get", "/catalog", async () => {
    const [sports, leagues, teams, players, canEdit] = await Promise.all([
      refSports(),
      bget<BLeague[]>("/leagues"),
      bget<BTeam[]>("/teams"),
      bget<BPlayer[]>("/players"),
      has("catalog:write"),
    ]);
    return {
      sports,
      leagues: leagues.map(toLeague),
      teams: teams.map(toTeam),
      players: players.map(toPlayer),
      canEdit,
    } satisfies Catalog;
  }),
  route("post", "/catalog/:kind", async ({ params, body }) => {
    const kind = kindOf(params.kind!);
    await requirePerm("catalog:write", "Owners");
    const out = await bpost<BLeague & BTeam & BPlayer>(`/${kind}`, catalogBody(kind, body ?? {}, true));
    return KINDS[kind](out);
  }),
  route("patch", "/catalog/:kind/:id", async ({ params, body }) => {
    const kind = kindOf(params.kind!);
    await requirePerm("catalog:write", "Owners");
    const out = await bpatch<BLeague & BTeam & BPlayer>(
      `/${kind}/${params.id}`,
      catalogBody(kind, body ?? {}, false),
    );
    return KINDS[kind](out);
  }),

  // Automation
  route("get", "/automation", async () => {
    await requirePerm("automation:manage", "Owners");
    const [rules, sports, sources, autopost] = await Promise.all([
      bget<BRule[]>("/automation-rules"),
      refSports(),
      refSources(),
      bget<BAutopost>("/automation/autopost"),
    ]);
    return {
      rules: rules.map(toRule),
      autopost: toAutopost(autopost),
      sports,
      sources: sources.map((s) => ({ id: s.id, name: s.name, tier: s.tier })),
    };
  }),
  route("post", "/automation", async ({ body }) => {
    const b = (body ?? {}) as Record<string, unknown>;
    if (!RULE_CATEGORIES.includes(b.category as RuleCategory))
      invalid("Pick what kind of story the rule is for.");
    const out = await bpost<BRule>("/automation-rules", {
      category: b.category,
      sport_id: str(b.sportId) || null,
      mode: "suggest",
      enabled: false,
      ...ruleBody({ minVerifiedClaims: 1, ...b }),
    });
    return toRule(out);
  }),
  route("post", "/automation/autopost", async ({ body }) => {
    await requirePerm("automation:manage", "Owners");
    const b = (body ?? {}) as Record<string, unknown>;
    const out = await bpost<BAutopost>("/automation/autopost", {
      enabled: !!b.enabled,
      reason: str(b.reason) || null,
    });
    return toAutopost(out);
  }),
  route("patch", "/automation/:id", async ({ params, body }) => {
    const b = (body ?? {}) as Record<string, unknown>;
    const out = await bpatch<BRule>(`/automation-rules/${params.id}`, {
      expected_version: needVersion(b.expectedVersion),
      ...ruleBody(b),
    });
    return toRule(out);
  }),
  route("post", "/automation/:id/simulate", async ({ params, query }) => {
    const hours = Math.min(336, Math.max(1, Number(query.get("hours") ?? 48)));
    const r = await bpost<{
      would_act_on: Array<{ story_id: string; title: string }>;
      skipped: Array<{ story_id: string; title: string; reasons: string[] }>;
      note: string;
    }>(`/automation-rules/${params.id}/simulate?hours=${hours}`);
    return {
      hours,
      wouldActOn: r.would_act_on.map((s) => ({ storyId: s.story_id, title: s.title })),
      skipped: r.skipped.map((s) => ({ storyId: s.story_id, title: s.title, reasons: s.reasons })),
      note: r.note,
    } satisfies Simulation;
  }),
];
