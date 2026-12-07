import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { advanceClock } from "@/lib/clock";
import { renderRoute } from "@/test/render";

const headlines = () =>
  within(screen.getByRole("table"))
    .getAllByRole("row")
    .slice(1)
    .map((r) => r.querySelector("td:nth-child(2) span")?.textContent);

describe("Live News", () => {
  it("shows a failing source where its items would appear (empty ≠ no news)", async () => {
    renderRoute("/news?league=Continental+League&freshness=2h");
    expect(await screen.findByText(/Club Press RSS — Harbor isn’t responding/)).toBeInTheDocument();
    expect(screen.getByText(/not the same as no news/)).toBeInTheDocument();
  });

  it("never inserts new rows until 'Show new items' is clicked; selection is kept", async () => {
    const u = userEvent.setup();
    const { client } = renderRoute("/news?league=Continental+League&freshness=2h");
    await screen.findByRole("table");
    const before = headlines();
    await u.click(within(screen.getByRole("table")).getByRole("checkbox", { name: /Select “Full time: North City 2, East United 1”/ }));

    advanceClock(60_000); // arrivals land ~40 s after the epoch
    await client.refetchQueries({ queryKey: ["items"] });
    const banner = await screen.findByText(/3 new items arrived · your selection is kept/);
    expect(banner.closest("[role=status]")).toBeInTheDocument();
    expect(headlines()).toEqual(before);

    await u.click(screen.getByRole("button", { name: "Show new items" }));
    await waitFor(() => expect(headlines()).toContain("Continental League confirms Matchweek 16 kickoff times"));
    expect(within(screen.getByRole("table")).getByRole("checkbox", { name: /Select “Full time: North City 2, East United 1”/ })).toBeChecked();
  });

  it("marks restricted items as metadata only", async () => {
    renderRoute("/news?league=Continental+League&freshness=2h");
    expect(await screen.findAllByText("Metadata only · text reuse blocked")).not.toHaveLength(0);
  });
});
