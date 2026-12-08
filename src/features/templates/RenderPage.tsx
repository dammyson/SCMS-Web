// Export route for the headless renderer: /render/:template?ratio=4:5&data=<url-encoded JSON>
// Renders exactly one template at native pixel size and nothing else. The server screenshots it to PNG.
import { useEffect } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import type { Ratio, TemplateId } from "@/types/domain";
import { RATIO_SIZE, TEMPLATES, TemplateRender, type Fields } from "./templates";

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
