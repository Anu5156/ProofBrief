import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

async function openExample(page: Page) {
  await page.goto("/#new");
  await page.getByRole("button", { name: "Bakery" }).click();
  await page.getByRole("button", { name: "Check this request" }).click();
  await expect(page.getByRole("heading", { name: "Confirmed (4)" })).toBeVisible();
}
// The user has already allowed the AI reader. e2e/privacy-team.spec.ts covers saying no.
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem("proofbrief.ai", "yes")));

const tab = (page: Page, name: RegExp) => page.getByRole("tab", { name }).click();
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

async function newDecision(page: Page, title: string) {
  await tab(page, /^Decisions/);
  await page.getByRole("button", { name: "New decision" }).click();
  await page.getByLabel("What was decided").fill(title);
  await page.getByRole("button", { name: "Save as proposed" }).click();
}

test("a decision is only approved by a named person, and is kept when replaced", async ({ page }) => {
  await openExample(page);
  await newDecision(page, "Use the bakery's colours");
  const first = page.getByRole("listitem", { name: /^DEC-001/ });
  await expect(first.locator(".tag")).toHaveText("Proposed");
  await first.getByRole("button", { name: "Record approval for DEC-001" }).click();
  await first.getByLabel("Who decided?").fill("AI");
  await first.getByLabel("When and how did they tell you?").fill("Call today");
  await first.getByRole("button", { name: "Record approval" }).click();
  await expect(first.getByRole("alert")).toContainText("can't decide for anyone");
  await first.getByLabel("Who decided?").fill("Meera");
  await first.getByRole("button", { name: "Record approval" }).click();
  await expect(first.locator(".tag")).toHaveText("Approved");
  await expect(first).toContainText("Approved by Meera");

  await first.getByRole("button", { name: "Replace DEC-001" }).click();
  await page.getByLabel("What was decided").fill("Use new colours");
  await page.getByRole("button", { name: "Save as proposed" }).click();
  const second = page.getByRole("listitem", { name: /^DEC-002/ });
  await second.getByRole("button", { name: "Record approval for DEC-002" }).click();
  await second.getByLabel("Who decided?").fill("Meera");
  await second.getByLabel("When and how did they tell you?").fill("Message today");
  await second.getByRole("button", { name: "Record approval" }).click();
  await expect(first.locator(".tag")).toHaveText("Superseded");
  await expect(first).toContainText("Replaced by DEC-002");
  await noSideScroll(page);
  await page.reload();
  await tab(page, /^Decisions/);
  await expect(page.getByRole("listitem", { name: /^DEC-00/ })).toHaveCount(2);
});

test("versions compare and restore", async ({ page }) => {
  await openExample(page);
  await tab(page, /^History/);
  await page.getByRole("button", { name: "Versions", exact: true }).click();
  await expect(page.getByRole("listitem", { name: "Version 1", exact: true })).toContainText("First version");

  await tab(page, /^Brief/);
  await newDecision(page, "A decision to keep");

  await tab(page, /^Brief/);
  await page.getByRole("button", { name: "Add to Technical requirements" }).click();
  await page.getByLabel("Short name").fill("Old phones");
  await page.getByLabel("What is needed?").fill("Works on old phones");
  await page.getByLabel("When and how did they tell you?").fill("Call today");
  await page.getByRole("button", { name: "Add requirement" }).click();

  await tab(page, /^History/);
  await page.getByRole("button", { name: "Versions", exact: true }).click();
  const compare = page.getByRole("region", { name: "Compare versions" });
  await expect(compare).toContainText("Added");
  await expect(compare).toContainText("Works on old phones");
  await page.getByRole("button", { name: "Restore version 1" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Restore" }).click();
  await expect(page.getByRole("listitem", { name: "Version 2", exact: true })).toContainText("Before restoring version 1");
  await tab(page, /^Brief/);
  await expect(page.locator(".sheet.page")).not.toContainText("Works on old phones");
  await tab(page, /^Decisions/);
  await expect(page.getByRole("listitem", { name: /^DEC-001/ })).toBeVisible();
  await noSideScroll(page);
});

test("every document previews, copies and downloads as Word", async ({ page }, info) => {
  test.setTimeout(90_000);
  await openExample(page);
  await tab(page, /^Export/);
  const choose = page.getByRole("combobox", { name: /^Document/ });
  const preview = page.getByRole("article", { name: "Document preview" });
  for (const id of await choose.locator("option").evaluateAll((all) => all.map((o) => (o as HTMLOptionElement).value))) {
    await page.waitForTimeout(150); // Chrome ignores more than 10 downloads within a second.
    await choose.selectOption(id);
    await expect(preview.locator("h2").first()).toBeVisible();
    await expect(preview).toContainText("Version:");
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download Word" }).click()]);
    expect(file.suggestedFilename()).toMatch(/\.docx$/);
    const path = info.outputPath(`${id}.docx`);
    await file.saveAs(path);
    expect((await readFile(path)).subarray(0, 2).toString()).toBe("PK");
    await noSideScroll(page);
  }
  await choose.selectOption("brief");
  await expect(preview).toContainText("Source: “");
  await page.getByRole("button", { name: "Copy text" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Project: ");
  await page.emulateMedia({ media: "print" });
  await expect(preview).toBeVisible();
  await expect(page.getByRole("button", { name: "Download Word" })).toBeHidden();
});

test("a client replies on their own browser, and nothing changes until it is accepted", async ({ page, browser }) => {
  await openExample(page);
  await newDecision(page, "Green and cream colours");
  await page.getByRole("button", { name: "Ask for approval for DEC-001" }).click();

  await tab(page, /^Client/);
  await page.getByLabel("Your name, as your client knows you").fill("Anu");
  await page.getByLabel(/^Access code/).fill("river-42");
  await page.getByRole("button", { name: "Create link" }).click();
  const url = await page.locator(".link-text a").getAttribute("href");

  const other = await browser.newContext();
  const client = await other.newPage();
  // Without the key after "#", there is nothing to see.
  await client.goto(url!.split("#")[0]);
  await expect(client.getByRole("main").getByRole("alert")).toContainText("doesn't work");
  await client.goto("about:blank");
  await client.goto(url!);
  await client.getByLabel("Access code").fill("wrong");
  await client.getByRole("button", { name: "Open" }).click();
  await expect(client.getByRole("main").getByRole("alert")).toContainText("isn't right");
  await client.getByLabel("Access code").fill("river-42");
  await client.getByRole("button", { name: "Open" }).click();
  await expect(client.getByRole("heading", { name: "The brief" })).toBeVisible();
  await expect(client.locator("main")).not.toContainText(/risk/i);

  await client.getByRole("button", { name: "Send my reply" }).click();
  await expect(client.getByRole("main").getByRole("alert")).toContainText("name");
  await client.locator("textarea").first().fill("Friday 15 January");
  const decision = client.getByRole("group", { name: "Your decision on Green and cream colours" });
  await decision.getByRole("button", { name: "Approve" }).click();
  await client.getByLabel("Your request").fill("Please add a blog too.");
  await client.getByLabel("Your name").fill("Meera");
  await client.getByRole("button", { name: "Send my reply" }).click();
  await expect(client.getByText("Your reply was sent.")).toBeVisible();
  await noSideScroll(client);
  await other.close();

  await page.getByRole("button", { name: "Check for replies" }).click();
  await expect(page.getByRole("tab", { name: "Client (3)" })).toBeVisible();
  // Nothing has changed yet.
  await tab(page, /^Decisions/);
  await expect(page.getByRole("listitem", { name: /^DEC-001/ }).locator(".tag")).toHaveText("Awaiting client approval");
  await page.getByRole("button", { name: "All projects" }).click();
  await expect(page.locator(".card .state")).toHaveText("Client replied");
  await page.getByRole("button", { name: /^Open / }).click();

  await tab(page, /^Client/);
  await page.getByRole("button", { name: /^Accept as confirmed/ }).click();
  await page.getByRole("button", { name: /^Record it/ }).click();
  await page.getByRole("button", { name: /^Add as a new message/ }).click();
  await expect(page.getByRole("tab", { name: "Client", exact: true })).toBeVisible();
  await expect(page.getByText("You accepted this.")).toHaveCount(3);
  await noSideScroll(page);
  await tab(page, /^Decisions/);
  await expect(page.getByRole("listitem", { name: /^DEC-001/ })).toContainText("Approved by Meera");

  await tab(page, /^Client/);
  await page.getByRole("button", { name: "Close link" }).click();
  await expect(page.getByRole("listitem", { name: "Link 1" }).locator(".tag")).toHaveText("Closed");
  const late = await browser.newContext();
  const after = await late.newPage();
  await after.goto(url!);
  await expect(after.getByRole("main").getByRole("alert")).toContainText("expired or was closed");
  await late.close();
});
