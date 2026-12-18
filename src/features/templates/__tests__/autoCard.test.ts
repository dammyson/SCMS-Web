import { autoCard } from "../autoCard";
import { parseBrand } from "../RenderPage";
import type { BClaim } from "@/lib/live/types";

const claim = (claim_type: string, value_json: Record<string, unknown>): BClaim => ({
  id: claim_type,
  fact_key: claim_type,
  claim_type,
  value_json,
  status: "verified",
  confidence: 1,
  contradiction: false,
  label: null,
  decided_by: null,
  decision_reason: null,
  version: 1,
  evidence: [],
});

describe("autoCard", () => {
  it("uses the SportFlux breaking-news card for plain news", () => {
    const c = autoCard({ claims: [], created_at: "2026-12-09T15:00:00Z" }, "Fury and Joshua face off");
    expect(c.templateId).toBe("sf_breaking");
    expect(c.fields.headline).toBe("Fury and Joshua face off");
    expect(c.fields.date).toBe("WED 9 DEC");
    expect(c.missing).toEqual([]);
  });

  it("uses the SportFlux result card when the story has a verified score", () => {
    const c = autoCard(
      {
        claims: [claim("score", { home: "Arsenal", away: "Real Madrid", home_score: 2, away_score: 1 })],
        created_at: "2026-12-09T15:00:00Z",
      },
      "Arsenal beat Real Madrid",
    );
    expect(c.templateId).toBe("sf_result");
    expect(c.fields).toMatchObject({ home: "Arsenal", away: "Real Madrid", homeScore: "2", awayScore: "1" });
  });

  it("reports required fields it can't fill", () => {
    const c = autoCard(
      {
        claims: [claim("fixture", { home: "Arsenal", away: "Real Madrid" })],
        created_at: "2026-12-09T15:00:00Z",
      },
      "Fixture: Arsenal vs Real Madrid",
    );
    expect(c.templateId).toBe("sf_matchday");
    expect(c.missing).toEqual(["Kickoff"]);
  });
});

describe("parseBrand", () => {
  it("keeps a name and valid colours only", () => {
    expect(
      parseBrand('{"name":"SportFlux","colours":{"ink":"#111111","accent":"#00ccaa","paper":"#ffffff"}}'),
    ).toEqual({ name: "SportFlux", colours: { ink: "#111111", accent: "#00ccaa", paper: "#ffffff" } });
    expect(
      parseBrand('{"name":"SportFlux","colours":{"ink":"red","accent":"#00ccaa","paper":"#fff"}}'),
    ).toEqual({
      name: "SportFlux",
      colours: undefined,
    });
    expect(parseBrand("not json")).toBeNull();
  });
});
