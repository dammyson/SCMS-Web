// Export route for the headless renderer: /render/:template?ratio=4:5&data=<url-encoded JSON>
// Renders exactly one template at native pixel size and nothing else. The server screenshots it to PNG.
// &brand=<JSON {name, colours}> draws it in the saved brand; window.__autoCard picks a story's card.
import { useEffect, useLayoutEffect, useMemo } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import type { Ratio, TemplateId } from "@/types/domain";
import { autoCard } from "./autoCard";
import { setCardBrand, type CardBrand } from "./brand";
import { RATIO_SIZE, TEMPLATES, TemplateRender, type Fields } from "./templates";

declare global {
  interface Window {
    __autoCard?: typeof autoCard;
  }
}

const HEX = /^#[0-9a-f]{6}$/i;

export function parseBrand(raw: string | null): CardBrand | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { name?: unknown; colours?: Record<string, unknown> | null };
    if (!v || typeof v.name !== "string") return null;
    const c = v.colours;
    const colours =
      c && [c.ink, c.accent, c.paper].every((x) => typeof x === "string" && HEX.test(x))
        ? { ink: c.ink as string, accent: c.accent as string, paper: c.paper as string }
        : undefined;
    return { name: v.name.slice(0, 60), colours };
  } catch {
    return null;
  }
}

export function parseRenderData(raw: string | null): Fields {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as unknown;
    if (!v || typeof v !== "object") return {};
    // Only plain string fields are accepted: no markup, no layout instructions.
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .filter(([, x]) => typeof x === "string")
        .map(([k, x]) => [k, (x as string).slice(0, 200)]),
    );
  } catch {
    return {};
  }
}

export function Component() {
  const { template = "" } = useParams();
  const [sp] = useSearchParams();
  const ratio = (Object.keys(RATIO_SIZE).includes(sp.get("ratio") ?? "") ? sp.get("ratio") : "4:5") as Ratio;
  const def = TEMPLATES[template as TemplateId];
  const fields = { ...(sp.has("sample") ? def?.sample : {}), ...parseRenderData(sp.get("data")) };
  const imageUrl = sp.get("image") ?? undefined;
  const brand = useMemo(() => parseBrand(sp.get("brand")), [sp]);
  useLayoutEffect(() => {
    if (brand) setCardBrand(brand);
  }, [brand]);
  useEffect(() => {
    window.__autoCard = autoCard;
  }, []);
  useEffect(() => {
    document.title = `Render · ${def?.name ?? template}`;
    document.body.style.margin = "0";
    document.body.style.background = "transparent";
    // Signal for the headless renderer once fonts are ready.
    void document.fonts?.ready.then(() => document.documentElement.setAttribute("data-render-ready", "true"));
  }, [def, template]);
  return (
    <main>
      <h1 className="sr-only">{def?.name ?? "Unknown template"}</h1>
      <TemplateRender
        templateId={template as TemplateId}
        ratio={ratio}
        fields={fields}
        imageUrl={imageUrl && /^(https:|data:image\/)/.test(imageUrl) ? imageUrl : undefined}
      />
    </main>
  );
}
Component.displayName = "RenderPage";
