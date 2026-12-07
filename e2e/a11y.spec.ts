import { test } from "@playwright/test";
import { expectNoSeriousA11y, signIn, USERS } from "./helpers";

const PUBLIC = ["/login", "/forgot", "/register", "/register?invite=inv_demo_123", "/register?invite=inv_expired"];

// Every route in the shell. Owner sees admin screens' full controls.
export const SHELL_ROUTES = [
  "/",
  "/news",
  "/stories",
  "/stories/ST-2041",
  "/studio/dr-2041",
  "/studio/dr-2036",
  "/studio/new",
  "/approvals",
  "/approvals/ap-1",
  "/calendar",
  "/queue",
  "/calendar?post=sp3",
  "/calendar?view=month",
  "/calendar?view=list",
  "/accounts",
  "/sources",
  "/settings/profile",
  "/settings/notifications",
  "/settings/security",
  "/settings/appearance",
  "/notifications",
  "/templates",
  "/media",
  "/brand",
  "/leagues",
  "/automation",
  "/users",
  "/activity",
  "/analytics",
  "/health",
  "/usage",
  "/dev/components",
  "/no-such-page",
];

test.describe("axe: zero serious/critical", () => {
  for (const path of PUBLIC) {
    test(`public ${path}`, async ({ page }) => {
      await page.goto(`${path}${path.includes("?") ? "&" : "?"}mockReset&mockFreeze`);
      await page.waitForLoadState("networkidle");
      await expectNoSeriousA11y(page);
    });
  }

  test("verify (2FA)", async ({ page }) => {
    await page.goto("/login?mockReset&mockFreeze");
    await page.getByLabel("Work email").fill(USERS.priya);
    await page.getByLabel("Password", { exact: true }).fill("correct-horse-7");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL(/\/verify/);
    await expectNoSeriousA11y(page);
  });

  for (const path of SHELL_ROUTES) {
    test(`shell ${path}`, async ({ page }) => {
      await signIn(page, USERS.marcus, path);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(300);
      await expectNoSeriousA11y(page);
    });
  }

  test("notifications with items (approver)", async ({ page }) => {
    await signIn(page, USERS.priya, "/notifications");
    await page.waitForLoadState("networkidle");
    await expectNoSeriousA11y(page);
  });

  test("command palette open", async ({ page }) => {
    await signIn(page, USERS.priya, "/");
    await page.waitForLoadState("networkidle");
    await page.keyboard.press("ControlOrMeta+k");
    await page.getByRole("combobox").fill("north");
    await page.getByRole("option", { name: /final score/ }).waitFor();
    await expectNoSeriousA11y(page);
  });

  // Mobile layouts (390 px): inbox, full-screen review, publishing status.
  for (const path of ["/approvals", "/approvals/ap-1", "/queue", "/studio/dr-2041", "/calendar", "/notifications", "/settings/profile", "/", "/news", "/stories", "/stories/ST-2041", "/accounts", "/sources"]) {
    test(`mobile ${path}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await signIn(page, USERS.priya, path);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(300);
      await expectNoSeriousA11y(page);
    });
  }

  // Tablet (rail/drawer sidebar, wrapped headers).
  for (const path of ["/", "/news", "/stories/ST-2041", "/studio/dr-2041", "/approvals/ap-1", "/calendar", "/queue", "/accounts", "/sources"]) {
    test(`1024 ${path}`, async ({ page }) => {
      await page.setViewportSize({ width: 1024, height: 768 });
      await signIn(page, USERS.priya, path);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(300);
      await expectNoSeriousA11y(page);
    });
  }

  // Dark theme tokens must keep contrast.
  for (const path of ["/", "/news", "/stories/ST-2041", "/studio/dr-2041", "/approvals/ap-1", "/calendar", "/queue", "/accounts", "/sources", "/notifications", "/settings/appearance"]) {
    test(`dark ${path}`, async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem("sm-appearance-v1", JSON.stringify({ theme: "dark", density: "comfortable", reduceMotion: false })));
      await signIn(page, USERS.priya, path);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(300);
      await expectNoSeriousA11y(page);
    });
  }
});
