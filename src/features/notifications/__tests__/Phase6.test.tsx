import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { getDb } from "@/mocks/db";
import { renderRoute } from "@/test/render";

describe("Notifications", () => {
  it("filters by kind and marks everything read", async () => {
    const u = userEvent.setup();
    renderRoute("/notifications");
    const unread = getDb().notifications["u-priya"]!.filter((n) => !n.read).length;
    expect(await screen.findByText(`${unread} unread · newest first`)).toBeInTheDocument();
    expect(screen.getAllByText("Unread").length).toBe(unread);

    await u.click(screen.getByRole("tab", { name: /Failures/ }));
    await waitFor(() => {
      const titles = within(screen.getByRole("main")).getAllByRole("listitem").map((li) => li.textContent ?? "");
      const failures = getDb().notifications["u-priya"]!.filter((n) => n.kind === "failures");
      expect(titles.length).toBe(failures.length);
    });

    await u.click(screen.getByRole("button", { name: "Mark all as read" }));
    await waitFor(() => expect(getDb().notifications["u-priya"]!.every((n) => n.read)).toBe(true));
    expect(await screen.findByText("0 unread · newest first")).toBeInTheDocument();
  });
});

describe("Settings", () => {
  it("saves the profile and keeps email read-only", async () => {
    const u = userEvent.setup();
    renderRoute("/settings/profile");
    const display = await screen.findByLabelText(/Display name/);
    expect(screen.getByLabelText(/Work email/)).toHaveAttribute("readonly");
    await u.clear(display);
    await u.type(display, "Priya R. (desk)");
    await u.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(getDb().users.find((x) => x.id === "u-priya")!.displayName).toBe("Priya R. (desk)"));
  });
});

describe("Command palette", () => {
  it("searches stories, limits to commands with >, and opens Pause all", async () => {
    const u = userEvent.setup();
    renderRoute("/");
    await screen.findByRole("heading", { level: 1 });
    await u.keyboard("{Meta>}k{/Meta}");
    const dialog = await screen.findByRole("dialog", { name: "Search and commands" });
    const input = within(dialog).getByRole("combobox");
    await u.type(input, "north");
    const story = await within(dialog).findByRole("option", { name: /North City 2–1 East United: final score/ });
    expect(story).toHaveAttribute("aria-selected", "true");

    await u.clear(input);
    await u.type(input, ">pause");
    expect(within(dialog).queryByRole("group", { name: "Stories" })).not.toBeInTheDocument();
    await u.click(within(dialog).getByRole("option", { name: /Pause all publishing/ }));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(/PAUSE/);
  });

  it("navigates with Enter", async () => {
    const u = userEvent.setup();
    const { router } = renderRoute("/");
    await screen.findByRole("heading", { level: 1 });
    await u.keyboard("{Control>}k{/Control}");
    const dialog = await screen.findByRole("dialog", { name: "Search and commands" });
    await u.type(within(dialog).getByRole("combobox"), ">queue{Enter}");
    await waitFor(() => expect(router.state.location.pathname).toBe("/queue"));
  });
});
