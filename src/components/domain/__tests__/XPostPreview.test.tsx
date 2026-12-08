import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { displayUrl, XPostPreview } from "../XPostPreview";

describe("XPostPreview", () => {
  it("shortens links the way X displays them", () => {
    expect(displayUrl("https://www.example.com/a")).toBe("example.com/a");
    expect(displayUrl("https://example.com/a/very/long/path/to/article")).toBe("example.com/a/very/long/p…");
  });

  it("shows profile, exact caption with highlighted tokens, the uploaded image and the count", () => {
    render(
      <XPostPreview
        name="SportFlux"
        handle="SportFluxHQ"
        caption={"Kick-off at 3pm #WRvSA with @rovers https://example.com/match-preview-long-url"}
        imageUrl="/img/x.png"
        altText="Match card"
      />,
    );
    expect(screen.getByText("SportFlux")).toBeInTheDocument();
    expect(screen.getByText("@SportFluxHQ · now")).toBeInTheDocument();
    expect(screen.getByText("#WRvSA")).toBeInTheDocument();
    expect(screen.getByText("@rovers")).toBeInTheDocument();
    expect(screen.getByText("example.com/match-preview…")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Match card" })).toHaveAttribute("src", "/img/x.png");
    expect(screen.getByText(/this exact image is uploaded/)).toBeInTheDocument();
    expect(screen.getByText(/^\d+ \/ 280 weighted/)).toBeInTheDocument();
  });

  it("flags captions X would refuse", () => {
    render(<XPostPreview name="S" handle="s" caption={"a".repeat(281)} />);
    expect(screen.getByText(/X will refuse this post/)).toBeInTheDocument();
  });
});
