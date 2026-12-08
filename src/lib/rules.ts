// Editorial rules for instant feedback while typing. The backend re-checks everything on save and submit.
import { captionCount, hashtagCount, PLATFORM_LIMIT } from "./format";
import type { PlatformVersion, Revision } from "@/types/domain";

export function validatePlatform(p: PlatformVersion, rev: Pick<Revision, "creative">): PlatformVersion {
  const { count } = captionCount(p.platform, p.caption);
  const problems: string[] = [];
  if (!p.caption.trim()) problems.push("Caption is empty");
  if (count > PLATFORM_LIMIT[p.platform])
    problems.push(`Caption is over the ${PLATFORM_LIMIT[p.platform].toLocaleString("en-GB")} limit`);
  if (p.platform === "instagram") {
    if (hashtagCount(p.caption) > 30) problems.push("More than 30 hashtags");
    if (rev.creative?.render?.status !== "ready") problems.push("Instagram needs a rendered image");
    if (!p.altText?.trim()) problems.push("Instagram needs alt text");
  }
  return {
    ...p,
    charCount: count,
    charLimit: PLATFORM_LIMIT[p.platform],
    valid: problems.length === 0,
    problems,
  };
}
