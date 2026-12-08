import type { Category, Platform, RightsLevel, SourceTier, SourceType } from "@/types/domain";

export const PLATFORM_LABEL: Record<Platform, string> = {
  x: "X",
  instagram: "Instagram",
  facebook: "Facebook",
};
export const PLATFORM_SHORT: Record<Platform, string> = { x: "X", instagram: "IG", facebook: "FB" };
export const PLATFORMS: Platform[] = ["x", "instagram", "facebook"];

export const CATEGORY_LABEL: Record<Category, string> = {
  news: "News",
  result: "Result",
  preview: "Preview",
  transfer: "Transfer",
  stats: "Stats",
  opinion: "Opinion",
};

export const RIGHTS_LABEL: Record<RightsLevel, string> = {
  facts_and_data: "Facts & data",
  link_and_headline: "Link + headline",
  metadata_only: "Metadata only",
  link_only: "Link only",
  reference_only: "Reference only",
};

/** Evidence-panel wording ("Reuse: facts & data"). */
export const RIGHTS_REUSE_LABEL: Record<RightsLevel, string> = {
  facts_and_data: "Reuse: facts & data",
  link_and_headline: "Reuse: link & headline",
  metadata_only: "Metadata only",
  link_only: "Link only",
  reference_only: "Reference only",
};

export const rightsAllowReuse = (r: RightsLevel) => r === "facts_and_data" || r === "link_and_headline";

export const SOURCE_TYPE_LABEL: Record<SourceType, string> = { rss: "RSS", api: "API", manual: "Manual" };
export const tierLabel = (t: SourceTier) => `Tier ${t}`;

export const ROLE_LABEL = {
  owner: "Owner",
  editor: "Editor",
  approver: "Approver / Publisher",
  analyst: "Analyst",
} as const;

export const initials = (name: string) =>
  name
    .replace(/[^A-Za-z\s.]/g, "")
    .split(/[\s.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

export const nf = new Intl.NumberFormat("en-GB");
export const formatNumber = (n: number) => nf.format(n);

export const formatBytes = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`;

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const URL_RE = /https?:\/\/[^\s]+/g;
const WIDE_RE = /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]|\p{Extended_Pictographic}/u;

/** X weighted length: URLs count 23, CJK and emoji count 2, everything else 1. */
export function weightedLength(text: string): number {
  let total = 0;
  const withoutUrls = text.replace(URL_RE, () => {
    total += 23;
    return "";
  });
  const seg = new Intl.Segmenter("en", { granularity: "grapheme" });
  for (const { segment } of seg.segment(withoutUrls)) total += WIDE_RE.test(segment) ? 2 : 1;
  return total;
}

export const PLATFORM_LIMIT: Record<Platform, number> = { x: 280, instagram: 2200, facebook: 63206 };

export function captionCount(
  platform: Platform,
  text: string,
): { count: number; limit: number; label: string } {
  if (platform === "x") {
    const count = weightedLength(text);
    return { count, limit: 280, label: `${count} / 280 weighted` };
  }
  const count = [...text].length;
  if (platform === "instagram") return { count, limit: 2200, label: `${formatNumber(count)} / 2,200` };
  return { count, limit: 63206, label: `${formatNumber(count)} chars` };
}

export const hashtagCount = (text: string) => (text.match(/#[\p{L}\p{N}_]+/gu) ?? []).length;

export const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" ");

/** "X · @sportsmedia", "Instagram · sportsmedia", "Facebook Page · Sports Media". */
export function channelName(a: { platform: string; displayName: string; handle: string }): string {
  const name = a.platform === "instagram" ? "Instagram" : a.displayName;
  return `${name} · ${a.handle.split(" · ")[0]}`;
}
