import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { getDb } from "@/mocks/db";
import { renderRoute } from "@/test/render";

describe("Approvals", () => {
  it("lists the inbox by priority with counts on the filters", async () => {
    renderRoute("/approvals/ap-1");
    expect(await screen.findByRole("button", { name: "Assigned to me · 4" })).toHaveAttribute("aria-pressed", "true");
    const inbox = screen.getByRole("region", { name: "Approval inbox" });
    expect(within(inbox).getByRole("link", { current: "page" })).toHaveTextContent("North City edge East United 2–1");
  });

  it("never lets the author approve their own work", async () => {
    renderRoute("/approvals/ap-1", "u-dana"); // Dana submitted ap-1 and is an editor
    expect(await screen.findByRole("heading", { name: "North City edge East United 2–1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve & schedule" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reject…" })).not.toBeInTheDocument();
  });

  it("approve & schedule creates one delivery per target", async () => {
    const u = userEvent.setup();
    renderRoute("/approvals/ap-1");
    await u.click(await screen.findByRole("button", { name: "Approve & schedule" }));
    const dialog = await screen.findByRole("dialog", { name: "Approve & schedule" });
    expect(within(dialog).getByLabelText(/^Time \(CST\)/)).toBeInTheDocument();
    await u.click(within(dialog).getByRole("button", { name: "Approve & schedule" }));
    await waitFor(() => expect(getDb().approvals.find((a) => a.id === "ap-1")!.status).toBe("approved"));
    const jobs = getDb().jobs.filter((j) => j.postId === "rev-2041-2" && j.status !== "cancelled");
    expect(new Set(jobs.map((j) => j.platform))).toEqual(new Set(["x", "instagram", "facebook"]));
  });

  it("reject stays disabled until a reason is chosen", async () => {
    const u = userEvent.setup();
    renderRoute("/approvals/ap-1");
    await u.click(await screen.findByRole("button", { name: "Reject…" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByRole("button", { name: "Reject — choose a reason first" })).toBeDisabled();
    await u.selectOptions(within(dialog).getByLabelText(/^Reason/), "Unverified claim");
    await u.click(within(dialog).getByRole("button", { name: "Reject" }));
    await waitFor(() => expect(getDb().approvals.find((a) => a.id === "ap-1")!.status).toBe("rejected"));
    expect(getDb().approvals.find((a) => a.id === "ap-1")!.decision?.reason).toBe("Unverified claim");
  });
});
