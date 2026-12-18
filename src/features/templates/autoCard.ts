// The card automation posts for a story. The server's headless renderer calls this on the
// /render page, so the design and its text are picked exactly as a new draft in Studio picks them.
import { defaultCreative } from "@/lib/live/map";
import type { BStoryDetail } from "@/lib/live/types";
import type { TemplateId } from "@/types/domain";
import { missingFields, TEMPLATES, type Fields } from "./templates";

export interface AutoCard {
  templateId: TemplateId;
  fields: Fields;
  /** Required fields still empty: the card can't be drawn without a person. */
  missing: string[];
}

export function autoCard(story: Pick<BStoryDetail, "claims" | "created_at">, headline: string): AutoCard {
  const { templateId, fields: base } = defaultCreative(story as BStoryDetail, headline);
  const fields: Fields = { ...base };
  // Choice fields get their first option, as the bulk "post for each game" flow does.
  for (const f of TEMPLATES[templateId]?.fields ?? [])
    if (f.kind === "select" && !fields[f.key]) fields[f.key] = f.options?.[0] ?? "";
  return { templateId, fields, missing: missingFields(templateId, fields) };
}
