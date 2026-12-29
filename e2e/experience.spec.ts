import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
const demo = async (page: Page) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open a demo project with sample data" }).click();
  await expect(page.getByRole("tab", { name: /^Review/ })).toBeVisible();
};
async function accessible(page: Page) {
  // Let entrance animations finish, or half-faded text is measured.
  await page.waitForTimeout(900);
  const found = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(found.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

test("the demo opens with sample data and sends nothing to the AI", async ({ page }) => {
  const sent = page.waitForRequest("**/api/analyze");
  await demo(page);
  const body = (await sent).postDataJSON();
  expect(body.ai).toBe(false);
  expect(body.messages).toHaveLength(3);
  await expect(page.getByRole("textbox", { name: "Project title" })).toHaveValue(/made-up data/);
});

test("several messages can be pasted at once", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Client's message" }).fill("I need a website.");
  await page.getByRole("button", { name: "Add another message" }).click();
  await page.getByRole("textbox", { name: "Message 2 from the client" }).fill("Budget is ₹9,000.");
  const sent = page.waitForRequest("**/api/analyze");
  await page.getByRole("button", { name: "Check this request" }).click();
  expect((await sent).postDataJSON().messages).toHaveLength(2);
});

test("first-time help stays closed once closed", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Got it" }).click();
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Client's message" })).toBeVisible();
  await expect(page.getByText("First time here?")).toHaveCount(0);
});

test("the keyboard reaches the content and moves between tabs", async ({ page }) => {
  await demo(page);
  await page.keyboard.press("Tab");
  await page.getByRole("link", { name: "Skip to the content" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await expect(page).toHaveURL(/#p\//);
  await page.getByRole("tab", { name: /^Review/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Brief" })).toBeFocused();
  await expect(page.getByRole("tab", { name: "Brief" })).toHaveAttribute("aria-selected", "true");
});

test("feedback is sent and thanked for", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Give feedback" }).click();
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Choose a rating first.")).toBeVisible();
  await page.getByRole("radio", { name: "4" }).check();
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Thank you. Your feedback was saved.")).toBeVisible();
});

test("insights shows the benchmark and your own numbers", async ({ page }) => {
  await demo(page);
  await page.getByRole("tab", { name: /^Questions/ }).click();
  await page.getByRole("button", { name: /^Yes, for usefulness/ }).first().click();
  await page.getByRole("button", { name: /^Copy \d questions?$/ }).click();
  await page.goto("/insights");
  await expect(page.getByText("120 made-up requests")).toBeVisible();
  const mine = page.getByRole("region", { name: "Your work" });
  await expect(mine).toContainText("100% (1 of 1)");
  await expect(mine).toContainText(/Time from check to first copy\s*[\d.]+ s/);
  await page.getByLabel("Insights key").fill("nope");
  await page.getByRole("button", { name: "Show server numbers" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("INSIGHTS_KEY");
  await noSideScroll(page);
  await page.screenshot({ path: `test-results/shots/insights-${test.info().project.name}.png` });
});

test("screens pass the automatic accessibility checks", async ({ page }) => {
  await page.goto("/");
  await accessible(page);
  await demo(page);
  await accessible(page);
  for (const name of [/^Brief/, /^Questions/, /^Language/]) {
    await page.getByRole("tab", { name }).click();
    await accessible(page);
  }
  for (const url of ["/#projects", "/team", "/insights"]) {
    await page.goto(url);
    await accessible(page);
  }
});

test("a tablet fits without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/");
  await noSideScroll(page);
  await demo(page);
  for (const name of [/^Review/, /^Brief/, /^Delivery/, /^Risks/]) {
    await page.getByRole("tab", { name }).click();
    await noSideScroll(page);
  }
  await page.screenshot({ path: `test-results/shots/tablet-${test.info().project.name}.png` });
});
