import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const chat = "12/12/2026, 9:06 pm - Ravi: I need a website for my shop\n12/12/2026, 9:07 pm - Anu: My budget guess is ₹90,000\n13/12/2026, 10:01 am - Ravi: Budget is ₹15,000";

test("a chat export counts only the client's words", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel(/Or add files/).setInputFiles({ name: "chat.txt", mimeType: "text/plain", buffer: Buffer.from(chat) });
  await expect(page.getByRole("button", { name: "Check these messages" })).toBeDisabled();
  await page.getByRole("checkbox", { name: "Ravi" }).check();
  await expect(page.getByText("2 messages ready.")).toBeVisible();
  const sent = page.waitForRequest("**/api/analyze");
  await page.getByRole("button", { name: "Check these messages" }).click();
  const texts = (await sent).postDataJSON().messages.map((m: { text: string }) => m.text);
  expect(texts).toEqual(["I need a website for my shop", "Budget is ₹15,000"]);
  await expect(page.getByRole("tab", { name: /^Review/ })).toBeVisible();
});

test("a PDF is read, then exports and backup work", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel(/Or add files/).setInputFiles("tests/files/brief.pdf");
  await page.getByRole("button", { name: "Check these messages" }).click();
  await page.getByRole("tab", { name: "Export" }).click();
  const [csv] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Requirements CSV" }).click()]);
  expect(readFileSync(await csv.path(), "utf8")).toContain("15000");
  await page.getByRole("combobox", { name: /^Document/ }).selectOption("srs");
  await expect(page.getByRole("heading", { name: "2. Functional requirements" })).toBeVisible();
  await page.getByRole("tab", { name: /^Readiness/ }).click();
  await expect(page.getByText(/Evidence coverage: \d+%/)).toBeVisible();

  await page.goto("/#projects");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download a backup" }).click()]);
  const saved = readFileSync(await file.path());
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.goto("/#projects");
  await page.getByLabel("Restore from a backup").setInputFiles({ name: "b.json", mimeType: "application/json", buffer: saved });
  await expect(page.getByRole("button", { name: /^Open/ }).first()).toBeVisible();
});

test("the less used tabs wait behind More", async ({ page }) => {
  await page.goto("/#new");
  await page.evaluate(() => localStorage.removeItem("proofbrief.tabs"));
  await page.getByRole("button", { name: "Bakery" }).click();
  await page.getByRole("button", { name: "Check this request" }).click();
  await expect(page.getByRole("tab")).toHaveCount(7);
  await page.getByRole("button", { name: "More tabs" }).click();
  await expect(page.getByRole("tab")).toHaveCount(15);
});
