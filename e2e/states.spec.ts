import { expect, test, type Page } from "@playwright/test";
import { signIn, USERS } from "./helpers";

// Spec §20: every screen has error-with-retry, offline, and permission states.

type Mock = { __mock: { failNext(p: string, s?: number, o?: { method?: string; times?: number }): void; offline(v: boolean): void } };

/** Client-side navigation so in-memory failure rules survive (a full reload would clear them). */
async function go(page: Page, path: string) {
  await page.evaluate((p) => {
    window.history.pushState({}, "", p);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, path);
}

const ROUTES: Array<[string, string]> = [
  ["/", "/api/overview"],
  ["/news?league=Continental+League&freshness=2h", "/api/items"],
  ["/stories", "/api/stories"],
  ["/stories/ST-2041", "/api/stories/ST-2041"],
  ["/studio/dr-2041", "/api/drafts/dr-2041"],
  ["/approvals/ap-1", "/api/approvals/ap-1"],
  ["/calendar", "/api/schedule"],
  ["/queue", "/api/deliveries"],
  ["/accounts", "/api/accounts"],
  ["/sources", "/api/sources"],
  ["/notifications", "/api/notifications"],
];

test.describe("error state with retry", () => {
  for (const [path, api] of ROUTES) {
    test(path, async ({ page }) => {
      await signIn(page, USERS.priya, "/settings/profile");
      // 3 attempts = the first request plus the query client's two retries.
      await page.evaluate((p) => (window as unknown as Mock).__mock.failNext(p, 500, { method: "GET", times: 3 }), api);
      await go(page, path);
      const err = page.getByRole("alert").filter({ hasText: /didn’t load|went wrong|couldn’t/i }).first();
      await expect(err).toBeVisible({ timeout: 15_000 });
      await err.getByRole("button", { name: /Try again|Retry/ }).click();
      await expect(err).toBeHidden({ timeout: 10_000 });
    });
  }
});

test("offline banner appears and clears", async ({ page }) => {
  await signIn(page, USERS.priya, "/queue");
  await page.evaluate(() => (window as unknown as Mock).__mock.offline(true));
  await expect(page.getByText("You’re offline — changes will sync when you reconnect.")).toBeVisible();
  await page.evaluate(() => (window as unknown as Mock).__mock.offline(false));
  await expect(page.getByText("You’re offline — changes will sync when you reconnect.")).toBeHidden();
});

test("permissions: analyst sees read-only screens without edit actions", async ({ page }) => {
  await signIn(page, USERS.ana, "/stories/ST-2041");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Generate draft" })).toHaveCount(0);
  await page.goto("/queue");
  await expect(page.getByRole("heading", { level: 1, name: "Publish Queue" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Retry|Flag correction/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pause all" })).toHaveCount(0);
});

test("permissions: a server 403 is shown inline", async ({ page }) => {
  await signIn(page, USERS.lee, "/stories/ST-2042");
  // The editor can act here, but the server refuses this once.
  await page.evaluate(() => (window as unknown as Mock).__mock.failNext("/api/stories/ST-2042/drafts", 403, { method: "POST" }));
  await page.getByRole("button", { name: "Generate draft" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "You don’t have permission to do that." })).toBeVisible();
});
