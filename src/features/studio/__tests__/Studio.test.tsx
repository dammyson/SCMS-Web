import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { getDb } from "@/mocks/db";
import { renderRoute } from "@/test/render";

const headline = () => screen.getByRole("textbox", { name: "Headline" });

describe("Content Studio", () => {
  it("shows disputed and single-source facts as excluded, and keeps them out of every caption", async () => {
    const u = userEvent.setup();
    renderRoute("/studio/dr-2041", "u-dana");
    const kept = await screen.findByText(/Kept out of the copy:/);
    expect(kept.parentElement).toHaveTextContent("(disputed)");
    for (const radio of screen.getAllByRole("radio")) {
      expect(radio.closest("label")).not.toHaveTextContent(/88|87|31,240/);
    }
    await u.click(screen.getByRole("tab", { name: "Evidence" }));
    expect(await screen.findByText("Disputed · excluded")).toBeInTheDocument();
    expect(screen.getByText("Kept out of all captions")).toBeInTheDocument();
  });

  it("locks a revision that is in review: fields and Submit are disabled, with the reason", async () => {
    renderRoute("/studio/dr-2041", "u-dana");
    expect(await screen.findByText(/Revision 2 is in review with Priya R\./)).toBeInTheDocument();
    expect(headline()).toBeDisabled();
    const submit = screen.getByRole("button", { name: "Submit for review" });
    expect(submit).toBeDisabled();
    expect(submit).toHaveAccessibleDescription("Revision 2 is already in review.");
    expect(screen.getByText(/You can’t approve your own draft\. Approver: Priya R\./)).toBeInTheDocument();
  });

  it("starts a new revision, autosaves with an aria-live status, and blocks on an edit conflict", async () => {
    const u = userEvent.setup();
    renderRoute("/studio/dr-2036", "u-dana");
    await u.click(await screen.findByRole("button", { name: "Start revision 2" }));
    await waitFor(() => expect(headline()).toBeEnabled());

    await u.clear(headline());
    await u.type(headline(), "Coastal Cup draw dates confirmed");
    const status = () => screen.getAllByRole("status").find((s) => /Saved to server|Unsaved|Saving/.test(s.textContent ?? ""))!;
    await waitFor(() => expect(status()).toHaveTextContent(/Saved to server · \d\d:\d\d:\d\d CST/), { timeout: 3000 });
    const rev = getDb().drafts.find((d) => d.id === "dr-2036")!.revisions.find((r) => r.number === 2)!;
    expect(rev.headline).toBe("Coastal Cup draw dates confirmed");

    // Someone else saves first → the next autosave gets a 409 and editing pauses.
    rev.version = (rev.version ?? 1) + 1;
    rev.updatedBy = "u-lee";
    await u.type(headline(), "!");
    const alert = await screen.findByText("Lee W. saved a newer version", {}, { timeout: 3000 });
    expect(within(alert.closest("[role=alert]") as HTMLElement).getByRole("button", { name: "Reload" })).toBeInTheDocument();
    expect(headline()).toBeDisabled();
    expect(rev.headline).toBe("Coastal Cup draw dates confirmed");
  });

  it("is view-only for analysts", async () => {
    renderRoute("/studio/dr-2036", "u-ana");
    expect(await screen.findByText(/View only\. Analysts can read drafts/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Submit for review" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Start revision/ })).not.toBeInTheDocument();
  });
});
