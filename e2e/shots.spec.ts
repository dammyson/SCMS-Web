import { test } from "@playwright/test";
import { signIn, USERS } from "./helpers";

// Visual-parity captures for side-by-side review with sports-media-handoff/design/screenshots.
// Not assertions: run with `SHOTS=1 npx playwright test e2e/shots.spec.ts`; PNGs land in shots/.
test.skip(!process.env.SHOTS, "set SHOTS=1 to capture parity screenshots");

const DESKTOP: Array<[string, string, string?]> = [
  ["01-Overview", "/"],
  ["02-LiveNews", "/news"],
  ["03-Story", "/stories/ST-2041"],
  ["04-Studio", "/studio/dr-2041"],
  ["05-Approvals", "/approvals/ap-1"],
  ["06-Calendar", "/calendar"],
  ["07-PublishQueue", "/queue"],
  ["08-SocialAccounts", "/accounts"],
  ["09-Sources", "/sources"],
  ["23-Settings", "/settings/notifications"],
  ["24-Notifications", "/notifications"],
  ["25-CommandPalette", "/", "palette"],
  ["26-PauseAll", "/", "pause"],
];
const MOBILE: Array<[string, string]> = [
  ["10-MobileApprovals", "/approvals"],
  ["11-MobileReview", "/approvals/ap-1"],
  ["12-MobileStatus", "/queue"],
  ["m-Story", "/stories/ST-2041"],
  ["m-Notifications", "/notifications"],
];

for (const [name, path, extra] of DESKTOP) {
  test(`1440 ${name}`, async ({ page }) => {
    await signIn(page, USERS.priya, path);
    await page.waitForLoadState("networkidle");
    if (extra === "palette") {
      await page.keyboard.press("ControlOrMeta+k");
      await page.getByRole("combobox").fill("north");
      await page.getByRole("option", { name: /final score/ }).waitFor();
    }
    if (extra === "pause") {
      await page.getByRole("button", { name: "Pause all" }).first().click();
      await page.getByRole("alertdialog").waitFor();
    }
    await page.waitForTimeout(400);
    await page.screenshot({ path: `shots/${name}.png`, fullPage: !extra });
  });
}

for (const [name, path] of MOBILE) {
  test(`390 ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, USERS.priya, path);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(400);
    await page.screenshot({ path: `shots/${name}.png`, fullPage: true });
  });
}

for (const [name, path] of [["t-Overview", "/"], ["t-Studio", "/studio/dr-2041"], ["t-Queue", "/queue"], ["t-Approvals", "/approvals/ap-1"]] as const) {
  test(`1024 ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await signIn(page, USERS.priya, path);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(400);
    await page.screenshot({ path: `shots/${name}.png`, fullPage: true });
  });
}
