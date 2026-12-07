import { describe, expect, it } from "vitest";
import { diffWords } from "../diff";

describe("diffWords", () => {
  it("marks inserted and removed words", () => {
    const parts = diffWords("North City edge East United", "North City beat East United");
    expect(parts.filter((p) => p.kind === "del").map((p) => p.text.trim())).toEqual(["edge"]);
    expect(parts.filter((p) => p.kind === "add").map((p) => p.text.trim())).toEqual(["beat"]);
  });
  it("returns one same part for identical text", () => {
    expect(diffWords("a b", "a b")).toEqual([{ kind: "same", text: "a b" }]);
  });
});
