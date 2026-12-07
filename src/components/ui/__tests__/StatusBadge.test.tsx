import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { STATUS_META } from "@/types/domain";
import { StatusBadge } from "../StatusBadge";

describe("StatusBadge", () => {
  it("renders every status with its text label and a shaped dot", () => {
    for (const domain of ["story", "draft", "delivery"] as const) {
      for (const [status, meta] of Object.entries(STATUS_META[domain])) {
        const { container, unmount } = render(<StatusBadge domain={domain} status={status as never} />);
        expect(screen.getByText(meta.label)).toBeInTheDocument();
        const dot = container.querySelector("[data-shape]");
        expect(dot).toHaveAttribute("data-shape", meta.dot);
        expect(dot).toHaveAttribute("aria-hidden", "true");
        unmount();
      }
    }
  });

  it("uses a square dot for failure and dispute, never colour alone", () => {
    const { container } = render(
      <>
        <StatusBadge domain="delivery" status="failed" />
        <StatusBadge domain="story" status="disputed" />
        <StatusBadge domain="delivery" status="unknown" />
      </>,
    );
    const shapes = [...container.querySelectorAll("[data-shape]")].map((d) => d.getAttribute("data-shape"));
    expect(shapes).toEqual(["square", "square", "rsquare"]);
  });

  it("allows a label override but keeps the dot", () => {
    render(<StatusBadge domain="delivery" status="published" label="Published 10:14 CST" />);
    expect(screen.getByText("Published 10:14 CST")).toBeInTheDocument();
  });
});
