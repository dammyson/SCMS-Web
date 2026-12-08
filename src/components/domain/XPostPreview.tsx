import {
  BadgeCheck,
  BarChart2,
  Bookmark,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Repeat2,
  Share,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { cx, weightedLength } from "@/lib/format";

/**
 * A post laid out the way X shows it in the timeline: profile picture, name, @handle, the exact
 * caption (links, #hashtags and @mentions highlighted, links shortened the way X displays them),
 * the image that will actually be uploaded, and the action row. Light and dark themes.
 *
 * Colours and sizes follow X's web timeline; the font is the system UI font (X's own isn't public).
 */
export type XTheme = "light" | "dark";

// URLs, then hashtags / cashtags / mentions (X needs a non-word character before them).
const TOKEN_RE = /(https?:\/\/[^\s]+)|(^|[^\w&])([#$][\p{L}\p{N}_]*\p{L}[\p{L}\p{N}_]*|@\w{1,15})/gu;

/** How X displays a link: no scheme or "www.", cut after about 25 characters with an ellipsis. */
export function displayUrl(url: string): string {
  const bare = url.replace(/^https?:\/\/(www\.)?/, "");
  return bare.length > 25 ? `${bare.slice(0, 25)}…` : bare;
}

function richText(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN_RE)) {
    const [whole, url, lead = "", tag] = m;
    const start = m.index!;
    const tokenStart = url ? start : start + lead.length;
    if (tokenStart > last) out.push(text.slice(last, tokenStart));
    const shown = url ? displayUrl(url) : tag!;
    out.push(
      <span key={tokenStart} style={{ color: "var(--x-link)" }}>
        {shown}
      </span>,
    );
    last = start + whole.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function XPostPreview({
  name,
  handle,
  avatarUrl,
  verified,
  caption,
  imageUrl,
  imageFallback,
  altText,
  notConnected,
  pendingNote,
  pendingAction,
}: {
  name: string;
  /** Without the "@". */
  handle: string;
  avatarUrl?: string;
  verified?: boolean;
  caption: string;
  /** The server-rendered image that will be uploaded with the post. */
  imageUrl?: string;
  /** Shown when there's no server image yet (the in-browser draft of the card). */
  imageFallback?: ReactNode;
  altText?: string;
  notConnected?: boolean;
  /** The image shown is out of date: dim it and say why (e.g. "Updating image…"). */
  pendingNote?: string;
  /** A way to fix what the note describes (e.g. jump to the empty field). */
  pendingAction?: { label: string; onClick: () => void };
}) {
  const [theme, setTheme] = useState<XTheme>("light");
  const [broken, setBroken] = useState<string | null>(null);
  const image = imageUrl && broken !== imageUrl ? imageUrl : undefined;
  const count = weightedLength(caption);
  const over = count > 280;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-muted">
          As it will appear on X{notConnected ? " · account not connected" : ""}
        </span>
        <div role="group" aria-label="Preview theme" className="flex rounded-full border border-line p-[2px]">
          {(["light", "dark"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={theme === v}
              onClick={() => setTheme(v)}
              className={cx(
                "rounded-full px-2.5 py-0.5 text-sm font-semibold capitalize",
                theme === v ? "bg-graphite-900 text-white" : "text-ink-2 hover:bg-surface-2",
              )}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      <article
        aria-label={`Preview of the X post by ${name}`}
        className="x-post w-full max-w-[598px] overflow-hidden rounded-2xl border"
        data-theme={theme}
      >
        <div className="flex gap-3 px-4 pb-1 pt-3">
          {avatarUrl ? (
            <img src={avatarUrl} alt="" className="h-10 w-10 flex-none rounded-full object-cover" />
          ) : (
            <span
              aria-hidden="true"
              className="flex h-10 w-10 flex-none items-center justify-center rounded-full text-[17px] font-bold text-white"
              style={{ background: "var(--x-avatar)" }}
            >
              {(name || handle || "?").slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 text-[15px] leading-5">
              <span className="truncate font-bold">{name}</span>
              {verified && (
                <BadgeCheck
                  size={18}
                  aria-label="Verified"
                  className="flex-none"
                  style={{ color: "var(--x-link)" }}
                />
              )}
              <span className="truncate" style={{ color: "var(--x-muted)" }}>
                @{handle} · now
              </span>
              <MoreHorizontal
                size={18}
                aria-hidden="true"
                className="ml-auto flex-none"
                style={{ color: "var(--x-muted)" }}
              />
            </div>

            <p className="m-0 mt-0.5 whitespace-pre-wrap break-words text-[15px] leading-5">
              {caption ? richText(caption) : <span style={{ color: "var(--x-muted)" }}>No caption yet</span>}
            </p>

            {(image || imageFallback) && (
              <div
                className="relative mt-3 overflow-hidden rounded-2xl border"
                style={{ borderColor: "var(--x-line)" }}
              >
                {image ? (
                  <img
                    src={image}
                    onError={() => setBroken(imageUrl ?? null)}
                    alt={altText ?? ""}
                    className={cx(
                      "block max-h-[510px] w-full object-cover transition-opacity",
                      pendingNote && "opacity-40",
                    )}
                  />
                ) : (
                  imageFallback
                )}
                {image && pendingNote && (
                  <span
                    className="absolute inset-x-3 top-1/2 flex -translate-y-1/2 flex-col items-center gap-2 rounded-lg px-3 py-2 text-center text-[14px] font-semibold text-white"
                    style={{ background: "rgba(0,0,0,0.72)" }}
                  >
                    <span role="status">{pendingNote}</span>
                    {pendingAction && (
                      <button
                        type="button"
                        onClick={pendingAction.onClick}
                        className="rounded-md bg-white px-3 py-1 text-[13px] font-bold text-graphite-900 hover:opacity-90"
                      >
                        {pendingAction.label}
                      </button>
                    )}
                  </span>
                )}
                {altText?.trim() && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-2 left-2 rounded px-1 text-[13px] font-bold leading-4 text-white"
                    style={{ background: "rgba(0,0,0,0.77)" }}
                  >
                    ALT
                  </span>
                )}
              </div>
            )}

            <div
              aria-hidden="true"
              className="my-3 flex max-w-[425px] items-center justify-between"
              style={{ color: "var(--x-muted)" }}
            >
              <MessageCircle size={18} />
              <Repeat2 size={18} />
              <Heart size={18} />
              <BarChart2 size={18} />
              <span className="flex gap-3">
                <Bookmark size={18} />
                <Share size={18} />
              </span>
            </div>
          </div>
        </div>
      </article>

      <span className={cx("text-sm", over ? "font-semibold text-danger-fg" : "text-muted")}>
        {count} / 280 weighted characters{over ? " · X will refuse this post" : ""}
        {image && pendingNote
          ? ` · ${pendingNote.replace(/…$/, "")}`
          : image
            ? " · this exact image is uploaded"
            : imageUrl
              ? " · the rendered image couldn’t be loaded here; showing the draft"
              : imageFallback
                ? " · draft image: the final one is rendered when you submit"
                : " · text only"}
      </span>
    </div>
  );
}
