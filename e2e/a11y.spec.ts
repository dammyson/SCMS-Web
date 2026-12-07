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
  "/accounts",
  "/sources",
  "/settings/profile",
  "/settings/notifications",
  "/settings/security",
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
});
