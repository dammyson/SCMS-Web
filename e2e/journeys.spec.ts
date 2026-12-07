import { expect, test, type Page } from "@playwright/test";
import { advance, signIn, switchUser, USERS } from "./helpers";

// Prototype journeys from docs/04-acceptance-checklist.md, end to end against MSW.

async function approveAndSchedule(page: Page, opts: { uncheck?: string[] } = {}) {
  await page.getByRole("button", { name: "Approve & schedule" }).first().click();
  const dlg = page.getByRole("dialog", { name: "Approve & schedule" });
  await expect(dlg).toBeVisible();
  for (const p of opts.uncheck ?? []) {
    const box = dlg.getByRole("checkbox", { name: new RegExp(`^${p}`) });
    if (await box.isChecked()) await box.uncheck();
  }
  await dlg.getByLabel(/^Time \(CST\)/).fill("10:45");
  await dlg.getByRole("button", { name: "Approve & schedule" }).click();
  await expect(dlg).toBeHidden();
}

test("happy path: Live News → story → verify → draft → render → submit → approve & schedule → published", async ({ page }) => {
  await signIn(page, USERS.lee, "/news");
  const row = page.getByRole("row", { name: /Matchweek 15 table after Saturday results/ });
  await row.getByRole("button", { name: /Create story/ }).click();
  await expect(page).toHaveURL(/\/stories\/ST-/);

  // Verify the single fact, then the story.
  await page.getByRole("button", { name: /Change state of “Matchweek 15 table after Saturday results”/ }).click();
  await page.getByRole("menuitem", { name: "Verified" }).click();
  await page.getByRole("button", { name: "Mark story verified" }).click();
  await expect(page.getByText("Verified").first()).toBeVisible();

  await page.getByRole("button", { name: "Generate draft" }).click();
  await expect(page).toHaveURL(/\/studio\/dr-/);
  const draftUrl = new URL(page.url()).pathname;

  await page.getByRole("button", { name: "Render", exact: true }).click();
  await expect(page.getByText(/^Rendered \d/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/Saved to server/)).toBeVisible();
  const submit = page.getByRole("button", { name: "Submit for review" });
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page.getByText(/In review/).first()).toBeVisible();

  // The editor can't approve; switch to the approver.
  await switchUser(page, USERS.priya, "/approvals?filter=all");
  await page.getByRole("link", { name: /Matchweek 15 table after Saturday results/ }).first().click();
  await approveAndSchedule(page, { uncheck: ["Instagram"] });
  await expect(page.getByText(/Approved · scheduled for 10:45 CST/)).toBeVisible();

  // 14 minutes to the slot, then 2 more for "publishing" to finish.
  await advance(page, 15);
  await advance(page, 2);
  await page.goto("/queue");
  const rows = page.getByRole("row", { name: /Matchweek 15 table after Saturday results/ });
  await expect(rows.first()).toBeVisible();
  for (const r of await rows.all()) await expect(r).toContainText("Published");
  expect(draftUrl).toMatch(/^\/studio\/dr-/);
});

test("rejection & revision: reject with reason → editor starts a new revision → approve", async ({ page }) => {
  await signIn(page, USERS.priya, "/approvals/ap-3");
  await expect(page.getByRole("heading", { name: /Matchweek 15 table: top four unchanged/ }).first()).toBeVisible();
  await page.getByRole("button", { name: "Reject…" }).click();
  const dlg = page.getByRole("alertdialog");
  await expect(dlg.getByRole("button", { name: "Reject — choose a reason first" })).toBeDisabled();
  await dlg.getByLabel(/^Reason/).selectOption("Factual error");
  await dlg.getByLabel(/^Note/).fill("Say which side dropped out of the top four last week.");
  await dlg.getByRole("button", { name: "Reject", exact: true }).click();
  await expect(dlg).toBeHidden();

  await switchUser(page, USERS.dana, "/studio/dr-2035");
  await expect(page.getByText(/rejected revision 1/)).toBeVisible();
  await expect(page.getByText(/Factual error/).first()).toBeVisible();
  await page.getByRole("button", { name: "Start revision 2" }).click();
  const headline = page.getByLabel("Headline", { exact: true }).first();
  await expect(headline).toBeEditable();
  await headline.fill("Matchweek 15 table: same top four, North City still first");
  await expect(page.getByText(/Saved to server/)).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: /^(Render|Retry render)$/ }).click();
  await expect(page.getByText(/^Rendered \d/)).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByText(/Revision 2 is in review/)).toBeVisible();

  await switchUser(page, USERS.priya, "/approvals?filter=all");
  await page.getByRole("link", { name: /Matchweek 15 table: same top four/ }).first().click();
  await expect(page.getByText(/Revision 2/).first()).toBeVisible();
  await approveAndSchedule(page);
  await expect(page.getByText(/Approved · scheduled for 10:45 CST/)).toBeVisible();
});

test("source conflict: conflicting item → story shows the disputed claim → excluded from the draft", async ({ page }) => {
  await signIn(page, USERS.lee, "/news");
  const row = page.getByRole("row", { name: /Westbrook/ }).filter({ hasText: "Conflicting" }).first();
  await row.getByRole("button", { name: /Compare/ }).click();
  await expect(page).toHaveURL(/\/stories\/ST-2038/);
  const disputed = page.getByRole("listitem").filter({ hasText: /Kickoff time: 15:30/ });
  await expect(disputed).toContainText("Disputed");
  await expect(disputed).toContainText("Excluded from drafts");

  await page.getByRole("button", { name: "Generate draft" }).click();
  await expect(page).toHaveURL(/\/studio\/dr-/);
  await expect(page.getByText("Kept out of the copy:")).toBeVisible();
  await expect(page.getByText(/Kickoff time: 15:30.*\(disputed\)/)).toBeVisible();
  // None of the generated captions states either disputed time as fact.
  for (const box of await page.getByRole("textbox", { name: /caption/i }).all()) {
    await expect(box).not.toHaveValue(/15:30|15:00/);
  }
  await expect(page.getByLabel("Headline", { exact: true }).first()).not.toHaveValue(/15:30|15:00/);
});

test("disconnected account: rejected Instagram token → partial publish → reconnect → retry failed target only", async ({ page }) => {
  await signIn(page, USERS.marcus, "/queue");
  const alert = page.locator("section").filter({ has: page.getByRole("heading", { name: /Partial publish · “Weekend roundup/ }) });
  await expect(alert).toContainText("2 of 3 targets published");
  await expect(alert.getByRole("button", { name: /Retry failed target only · after reconnect/ })).toBeDisabled();

  await alert.getByRole("link", { name: /Reconnect/ }).or(alert.getByRole("button", { name: /Reconnect/ })).first().click();
  await expect(page).toHaveURL(/\/accounts\?reconnect=acc-ig/);
  await page.getByRole("dialog", { name: "Reconnect Instagram" }).getByRole("button", { name: "Continue to Instagram" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  await page.goto("/queue");
  const retry = alert.getByRole("button", { name: "Retry failed target only" });
  await expect(retry).toBeEnabled();
  await retry.click();
  await expect(page.getByText("Retrying 1 failed target").first()).toBeVisible();
  for (let i = 0; i < 4; i++) await advance(page, 1); // queued → publishing → published, one scheduler tick each
  await page.reload();
  const rows = page.getByRole("row", { name: /Weekend roundup/ });
  await expect(rows).toHaveCount(3);
  for (const r of await rows.all()) await expect(r).toContainText("Published");
  // X and Facebook were sent once; only Instagram was retried.
  const attempts = await page.evaluate(() =>
    (window as unknown as { __mock: { db(): { jobs: Array<{ id: string; attempts: number }> } } }).__mock.db().jobs.filter((j) => ["j2", "j3"].includes(j.id)).map((j) => j.attempts),
  );
  expect(attempts).toEqual([1, 1]);
});

test("duplicate-uncertain: unknown X delivery is never auto-retried → “It was posted — link it”", async ({ page }) => {
  await signIn(page, USERS.priya, "/queue");
  const panel = page.locator("section").filter({ has: page.getByRole("heading", { name: /Duplicate-uncertain · X delivery/ }) });
  await expect(panel).toBeVisible();
  await advance(page, 30);
  await page.reload();
  await expect(panel).toBeVisible(); // still waiting for a human decision
  await panel.getByRole("button", { name: "It was posted — link it" }).click();
  const dlg = page.getByRole("dialog", { name: "It was posted — link it" });
  await dlg.getByLabel(/Post URL or ID/).fill("https://x.example/sportsmedia/1799");
  await dlg.getByRole("button", { name: "Link post" }).click();
  await expect(dlg).toBeHidden();
  await expect(panel).toBeHidden();
});

test("correction: flag a published post → record the issue, action and outcome", async ({ page }) => {
  await signIn(page, USERS.priya, "/queue");
  const flag = page.getByRole("button", { name: /^Flag correction for Facebook · Weekend roundup/ });
  await flag.click();
  const dlg = page.getByRole("dialog", { name: "Flag a correction" });
  await dlg.getByRole("button", { name: "Record correction" }).click();
  await expect(dlg.getByText(/required|Describe|Say what/i).first()).toBeVisible(); // validation before anything is sent
  await dlg.getByLabel(/What’s wrong\?/).fill("Says six fixtures; there were five.");
  await dlg.getByRole("radio", { name: /Reply with a correction/ }).check();
  await dlg.getByLabel(/Corrected text/).fill("Correction: five Continental League fixtures were played this weekend, not six.");
  await dlg.getByRole("button", { name: "Record correction" }).click();
  await expect(dlg).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "Correction recorded" }).first()).toBeVisible();
  await expect(page.getByRole("row", { name: /Weekend roundup.*Facebook Page/ })).toContainText("Correction recorded");
  const recorded = await page.evaluate(
    () => (window as unknown as { __mock: { db(): { jobs: Array<{ platform: string; postTitle: string; correction?: { issue: string; action: string; outcome?: string } }> } } }).__mock.db().jobs.find((j) => j.platform === "facebook" && j.postTitle.startsWith("Weekend roundup"))?.correction,
  );
  expect(recorded?.issue).toBe("Says six fixtures; there were five.");
  expect(recorded?.action).toBe("reply");
  expect(recorded?.outcome).toBeTruthy();
});
