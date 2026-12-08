import { useState } from "react";
import { SegmentedControl } from "@/components/ui/Chip";
import { PageHeader } from "@/components/ui/PageHeader";
import { Tag } from "@/components/ui/Tag";
import type { Ratio } from "@/types/domain";
import { ScaledTemplate, TEMPLATE_LIST, TEMPLATES, type Fields } from "./templates";

const LONG: Fields = {
  label: "DEVELOPING",
  headline:
    "Harbor Athletic manager expected to leave after board meeting, with an interim appointment likely before the weekend fixture",
  sub: "Two reports say the board met on Saturday night. The club has not commented.",
  date: "SUN 6 DEC 2026",
  source: "Source: Agency Wire (reference only)",
};

export function Component() {
  const [ratio, setRatio] = useState<Ratio>("4:5");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Assets"
        title="Templates"
        subtitle="Branded graphics filled from structured data. The same components render the PNG export at full size."
        actions={
          <SegmentedControl
            label="Ratio"
            value={ratio}
            onChange={setRatio}
            options={[
              { value: "4:5", label: "4:5" },
              { value: "1:1", label: "1:1" },
              { value: "16:9", label: "16:9" },
            ]}
          />
        }
      />
      <ul className="m-0 grid list-none gap-5 p-0 sm:grid-cols-[repeat(auto-fill,minmax(300px,1fr))]">
        {TEMPLATE_LIST.map((t) => (
          <li key={t.id} className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-4">
            <ScaledTemplate
              templateId={t.id}
              ratio={ratio}
              fields={t.sample}
              width={300}
              className="self-center rounded-input"
            />
            <div className="flex items-center justify-between gap-2">
              <h2 className="m-0 text-h3 font-bold">{t.name}</h2>
              <Tag>{t.version}</Tag>
            </div>
            <p className="m-0 text-md text-muted">
              Fields: {t.fields.map((f) => `${f.label} (max ${f.max})`).join(", ")}.
            </p>
            <a
              href={`/render/${t.id}?ratio=${encodeURIComponent(ratio)}&sample`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-md font-semibold"
            >
              Open export route<span className="sr-only"> for {t.name} (new tab)</span>
            </a>
          </li>
        ))}
        <li className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-4">
          <ScaledTemplate
            templateId="breaking"
            ratio={ratio}
            fields={LONG}
            width={300}
            className="self-center rounded-input"
          />
          <h2 className="m-0 text-h3 font-bold">Long headline step-down</h2>
          <p className="m-0 text-md text-muted">
            Type steps down automatically as the headline grows; the safe zone stays clear.
          </p>
        </li>
        <li className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-4">
          <ScaledTemplate
            templateId="transfer"
            ratio={ratio}
            fields={{
              ...TEMPLATE_LIST.find((t) => t.id === "transfer")!.sample,
              status: "rumour",
              detail: "Reports link the keeper with a January move. Neither club has commented.",
            }}
            width={300}
            className="self-center rounded-input"
          />
          <h2 className="m-0 text-h3 font-bold">Rumour → UNCONFIRMED</h2>
          <p className="m-0 text-md text-muted">
            Rumour status is always labelled UNCONFIRMED in amber with a square marker.
          </p>
        </li>
        <li className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-4">
          <ScaledTemplate
            templateId="full_time"
            ratio={ratio}
            fields={{ ...TEMPLATES.full_time!.sample, crests: "on" }}
            width={300}
            className="self-center rounded-input"
          />
          <h2 className="m-0 text-h3 font-bold">Unknown-logo fallback</h2>
          <p className="m-0 text-md text-muted">
            When a club crest isn’t licensed, an initials block takes its place.
          </p>
        </li>
      </ul>
    </div>
  );
}
Component.displayName = "TemplatesPage";
