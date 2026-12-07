import { expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

export const PASSWORD = "correct-horse-7";
export const USERS = {
  priya: "priya@sportsmedia.example", // approver (2FA)
  marcus: "marcus@sportsmedia.example", // owner (2FA)
  dana: "dana@sportsmedia.example", // editor
  lee: "lee@sportsmedia.example", // editor, no 2FA
  ana: "ana@sportsmedia.example", // analyst
} as const;

/** Fresh mock DB + frozen clock, then sign in (passing 2FA when asked). */
export async function signIn(page: Page, email: string, path = "/") {
  await page.goto("/login?mockReset&mockFreeze");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((u) => u.pathname !== "/login");
  if (new URL(page.url()).pathname === "/verify") {
    await page.getByLabel("Digit 1").click();
    await page.keyboard.type("123456");
    await page.getByRole("button", { name: /Verify/ }).click();
    await page.waitForURL((u) => u.pathname !== "/verify");
  }
  if (path !== "/") await page.goto(path);
  await expect(page.getByRole("navigation", { name: "Primary" }).or(page.getByRole("navigation", { name: "Main sections" })).first()).toBeVisible();
}

export async function expectNoSeriousA11y(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
}
