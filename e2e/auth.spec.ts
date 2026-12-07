import { expect, test } from "@playwright/test";
import { PASSWORD, signIn, USERS } from "./helpers";

test.describe("auth journeys", () => {
  test("login → 2FA → overview, then sign out", async ({ page }) => {
    await page.goto("/queue?mockReset&mockFreeze");
    await expect(page).toHaveURL(/\/login\?next=%2Fqueue/);
    await page.getByLabel("Work email").fill(USERS.priya);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Enter your 6-digit code" })).toBeVisible();
    // Paste fills every box.
    await page.getByLabel("Digit 1").click();
    await page.keyboard.type("000000");
    await page.getByRole("button", { name: /Verify/ }).click();
    await expect(page.getByRole("alert")).toContainText("didn't work");
    await page.getByLabel("Digit 1").click();
    await page.keyboard.type("482913");
    await page.getByRole("button", { name: /Verify/ }).click();
    await expect(page).toHaveURL(/\/queue$/);
    await page.getByRole("button", { name: /Account and settings/ }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("wrong password shows attempts left; locked account shows the lock", async ({ page }) => {
    await page.goto("/login?mockReset&mockFreeze");
    await page.getByLabel("Work email").fill(USERS.lee);
    await page.getByLabel("Password", { exact: true }).fill("nope");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("4 tries left");
    await expect(page.getByLabel("Work email")).toHaveAttribute("aria-invalid", "true");

    await page.getByLabel("Work email").fill("locked@sportsmedia.example");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("Account locked for 15 minutes");
  });

  test("password toggle flips its label", async ({ page }) => {
    await page.goto("/login?mockReset");
    const toggle = page.getByRole("button", { name: "Show password" });
    await toggle.click();
    await expect(page.getByRole("button", { name: "Hide password" })).toBeVisible();
  });

  test("editor without 2FA goes straight in", async ({ page }) => {
    await signIn(page, USERS.lee);
    await expect(page).toHaveURL(/\/$/);
  });

  test("invite → register → two-step → preferences → newsroom", async ({ page }) => {
    await page.goto("/register?invite=inv_demo_123&mockReset&mockFreeze");
    await expect(page.getByText("Priya R. invited you")).toBeVisible();
    await page.getByLabel("Full name").fill("Dana Kowalski");
    await page.getByLabel("Display name").fill("Dana K.");
    const create = page.getByRole("button", { name: /Create account/ });
    await page.getByLabel("Create password").fill("Matchday2026");
    await expect(create).toBeDisabled();
    await expect(page.getByText("A symbol")).toContainText("not met");
    await page.getByLabel("Create password").fill("Matchday2026!");
    await page.getByRole("checkbox", { name: /editorial and rights policy/ }).click();
    await create.click();
    await expect(page.getByRole("heading", { name: "Set up two-step verification" })).toBeVisible();
    await expect(page.getByText("JBSW Y3DP EHPK 3PXP")).toBeVisible();
    await page.getByLabel("Digit 1").click();
    await page.keyboard.type("123456");
    await page.getByRole("button", { name: /Confirm/ }).click();
    await expect(page.getByRole("heading", { name: "Save your recovery codes" })).toBeVisible();
    const open = page.getByRole("button", { name: "Open the newsroom" });
    await expect(open).toBeDisabled();
    await page.getByRole("checkbox", { name: /saved my recovery codes/ }).click();
    await open.click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("expired invitation explains who to ask", async ({ page }) => {
    await page.goto("/register?invite=inv_expired&mockReset");
    await expect(page.getByRole("heading", { name: "This invitation can’t be used" })).toBeVisible();
    await expect(page.getByRole("alert")).toContainText("Ask Priya R. to resend");
  });
});
