import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { getDb } from "@/mocks/db";
import { renderRoute } from "@/test/render";

const job = (id: string) => getDb().jobs.find((j) => j.id === id)!;

describe("Publish Queue", () => {
  it("shows partial success per target and only retries failed targets after reconnect", async () => {
    const u = userEvent.setup();
    const { client } = renderRoute("/queue");
    const alert = (await screen.findByRole("heading", { name: /Partial publish · “Weekend roundup/ })).closest("section")!;
    expect(alert).toHaveTextContent("2 of 3 targets published");
    const retry = within(alert).getByRole("button", { name: /Retry failed target only · after reconnect/ });
    expect(retry).toBeDisabled();
    expect(within(screen.getByRole("table")).getAllByText("Published").length).toBeGreaterThanOrEqual(2);

    // Reconnect Instagram (as the mock owner would), then retry.
    getDb().accounts.find((a) => a.id === "acc-ig")!.tokenHealth = "valid";
    await client.invalidateQueries();
    const ready = await within(alert).findByRole("button", { name: "Retry failed target only" });
    await u.click(ready);
    await waitFor(() => expect(["queued", "publishing", "published"]).toContain(job("j4").status));
    expect(job("j2").status).toBe("published");
    expect(job("j2").attempts).toBe(1); // the published X post was not sent again
  });

  it("never auto-retries an unknown delivery; linking it marks it published without resending", async () => {
    const u = userEvent.setup();
    renderRoute("/queue");
    const panel = (await screen.findByRole("heading", { name: /Duplicate-uncertain · X delivery/ })).closest("section")!;
    await u.click(within(panel).getByRole("button", { name: "It was posted — link it" }));
    const dialog = await screen.findByRole("dialog", { name: "It was posted — link it" });
    await u.click(within(dialog).getByRole("button", { name: "Link post" }));
    expect(await within(dialog).findByText("Paste the post URL or ID so we can link it.")).toBeInTheDocument();
    await u.type(within(dialog).getByLabelText(/Post URL or ID/), "https://x.example/sportsmedia/1799");
    await u.click(within(dialog).getByRole("button", { name: "Link post" }));
    await waitFor(() => expect(job("j5").status).toBe("published"));
    expect(job("j5").attempts).toBe(1);
    expect(job("j5").reconciled?.posted).toBe(true);
  });
});

describe("Calendar", () => {
  it("reschedules with the date and time fields (no drag needed)", async () => {
    const u = userEvent.setup();
    renderRoute("/calendar?view=list&post=sp4");
    await screen.findAllByRole("heading", { name: "Preview: Westbrook v Lakeside" });
    const panel = document.getElementById("post-panel")!;
    const time = within(panel).getByLabelText(/^Time \(CST\)/);
    await u.clear(time);
    await u.type(time, "12:30");
    await u.click(within(panel).getByRole("button", { name: "Save schedule" }));
    await waitFor(() => expect(getDb().scheduled.find((s) => s.id === "sp4")!.at).toBe("2026-12-06T18:30:00.000Z"));
    expect(job("j7").plannedAt).toBe("2026-12-06T18:30:00.000Z");
  });
});

describe("Social Accounts", () => {
  it("disconnect lists the consequences and needs an acknowledgement", async () => {
    const u = userEvent.setup();
    renderRoute("/accounts", "u-marcus");
    const card = (await screen.findByRole("heading", { name: "Facebook Page" })).closest("article")!;
    await u.click(within(card).getByRole("button", { name: "Disconnect…" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent(/scheduled posts? for this account (is|are) cancelled/);
    const confirm = within(dialog).getByRole("button", { name: "Disconnect" });
    expect(confirm).toBeDisabled();
    await u.click(within(dialog).getByRole("checkbox"));
    await u.click(confirm);
    await waitFor(() => expect(getDb().accounts.find((a) => a.id === "acc-fb")!.disconnected).toBe(true));
  });

  it("hides owner-only actions from approvers", async () => {
    renderRoute("/accounts", "u-priya");
    const card = (await screen.findByRole("heading", { name: "Instagram professional" })).closest("article")!;
    expect(within(card).queryByRole("button", { name: /Reconnect/ })).not.toBeInTheDocument();
    expect(within(card).queryByRole("button", { name: "Disconnect…" })).not.toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Test connection" })).toBeInTheDocument();
    expect(within(card).getByText("Ask an Owner to reconnect this account.")).toBeInTheDocument();
  });
});
