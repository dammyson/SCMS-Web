// Turns a designed card into the PNG that gets posted, in the browser, with no extra libraries:
// the card is drawn off-screen at full size, every element's computed style is inlined, the fonts
// and pictures are embedded as data URLs, and the result is painted onto a canvas via SVG.
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import type { Ratio, TemplateId } from "@/types/domain";
import { RATIO_SIZE, TemplateRender, type Fields } from "./templates";

/** Pixel size posted for each ratio (matches what the server accepts). */
export const POST_SIZE: Partial<Record<Ratio, { w: number; h: number }>> = {
  "16:9": { w: 1600, h: 900 },
  "4:5": { w: 1080, h: 1350 },
  "1:1": { w: 1080, h: 1080 },
};

const toDataUrl = (blob: Blob) =>
  new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => fail(r.error);
    r.readAsDataURL(blob);
  });

/** Same-origin path for API media links (the dev server proxies /api), so fetch isn't blocked by CORS. */
function sameOrigin(url: string): string {
  try {
    const u = new URL(url, window.location.href);
    return u.pathname.startsWith("/api/") ? `${u.pathname}${u.search}` : u.href;
  } catch {
    return url;
  }
}

async function inline(url: string): Promise<string> {
  if (url.startsWith("data:")) return url;
  const res = await fetch(sameOrigin(url));
  if (!res.ok) throw new Error(`Couldn't load ${url} (${res.status})`);
  return toDataUrl(await res.blob());
}

let fontCss: Promise<string> | null = null;
/** The app's @font-face rules with their (Latin) font files embedded. Built once per session. */
function embeddedFonts(): Promise<string> {
  fontCss ??= (async () => {
    const rules: CSSFontFaceRule[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let list: CSSRuleList;
      try {
        list = sheet.cssRules;
      } catch {
        continue; // cross-origin stylesheet
      }
      for (const r of Array.from(list)) if (r instanceof CSSFontFaceRule) rules.push(r);
    }
    const latin = rules.filter((r) => {
      const range = r.style.getPropertyValue("unicode-range");
      return !range || /U\+0+(-|,|\s|$)/i.test(range) || /U\+0000/i.test(range);
    });
    const parts = await Promise.all(
      latin.map(async (r) => {
        let css = r.cssText;
        const urls = [...css.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map((m) => m[1]!);
        for (const u of urls) {
          try {
            css = css.replace(u, await inline(new URL(u, r.parentStyleSheet?.href ?? location.href).href));
          } catch {
            /* keep the URL; the system font is used instead */
          }
        }
        return css;
      }),
    );
    return parts.join("\n");
  })();
  return fontCss;
}

function copyStyles(src: Element, dst: Element) {
  const cs = getComputedStyle(src);
  const out: string[] = [];
  for (let i = 0; i < cs.length; i++) {
    const prop = cs.item(i);
    out.push(`${prop}:${cs.getPropertyValue(prop)}`);
  }
  (dst as HTMLElement).setAttribute("style", out.join(";"));
  dst.removeAttribute("class");
  const a = src.children;
  const b = dst.children;
  for (let i = 0; i < a.length; i++) copyStyles(a[i]!, b[i]!);
}

async function waitForImages(root: HTMLElement) {
  await Promise.all(
    Array.from(root.querySelectorAll("img")).map((img) =>
      img.complete ? Promise.resolve() : img.decode().catch(() => undefined),
    ),
  );
}

/**
 * Draw one card and return it as a PNG data URL at its posted size.
 * Throws if the browser can't capture it; callers fall back to the server renderer.
 */
export async function captureCard(
  templateId: TemplateId,
  ratio: Ratio,
  fields: Fields,
  imageUrl?: string,
): Promise<string> {
  const native = RATIO_SIZE[ratio];
  const out = POST_SIZE[ratio];
  if (!out) throw new Error(`No posted size for ${ratio}`);
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = `position:fixed;left:-20000px;top:0;width:${native.w}px;height:${native.h}px;pointer-events:none;`;
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    const photo = imageUrl ? await inline(imageUrl) : undefined;
    flushSync(() =>
      root.render(<TemplateRender templateId={templateId} ratio={ratio} fields={fields} imageUrl={photo} />),
    );
    await document.fonts.ready;
    await waitForImages(host);
    const card = host.firstElementChild as HTMLElement | null;
    if (!card) throw new Error("The card didn't render");
    const clone = card.cloneNode(true) as HTMLElement;
    copyStyles(card, clone);
    for (const img of Array.from(clone.querySelectorAll("img"))) {
      const src = img.getAttribute("src");
      if (src && !src.startsWith("data:")) img.setAttribute("src", await inline(src));
    }
    const fonts = await embeddedFonts();
    const html = new XMLSerializer().serializeToString(clone);
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${native.w}" height="${native.h}">` +
      `<foreignObject x="0" y="0" width="100%" height="100%">` +
      `<div xmlns="http://www.w3.org/1999/xhtml" style="width:${native.w}px;height:${native.h}px">` +
      `<style>${fonts}</style>${html}</div></foreignObject></svg>`;
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = out.w;
    canvas.height = out.h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.drawImage(img, 0, 0, out.w, out.h);
    return canvas.toDataURL("image/png");
  } finally {
    root.unmount();
    host.remove();
  }
}
