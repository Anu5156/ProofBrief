import { expect, test, type Page } from "@playwright/test";

// The user has already allowed the AI reader. e2e/privacy-team.spec.ts covers saying no.
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem("proofbrief.ai", "yes")));

const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());
const message = (page: Page) => page.getByRole("textbox", { name: "Client's message" });

async function send(page: Page, text: string) {
  await page.goto("/");
  await message(page).fill(text);
  await page.getByRole("button", { name: "Check this request" }).click();
}

async function openExample(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Bakery" }).click();
  await page.getByRole("button", { name: "Check this request" }).click();
  await expect(page.getByRole("heading", { name: "Confirmed (4)" })).toBeVisible();
}

/** A phone shows one side at a time. A laptop shows both, so there is nothing to press. */
async function pane(page: Page, name: RegExp) {
  const button = page.getByRole("group", { name: "Show", exact: true }).getByRole("button", { name });
  if (await button.isVisible()) await button.click();
}
const showMessage = (page: Page) => pane(page, /^Message/);
const showPoints = (page: Page) => pane(page, /^Points/);

test("paste to copied questions", async ({ page }) => {
  await openExample(page);
  await page.getByRole("button", { name: "Copy questions" }).click();
  const lines = (await clipboard(page)).split("\n");
  expect(lines).toHaveLength(5);
  expect(lines[0]).toContain("pay online");
  expect(lines[1]).toContain("date");
});

test("the evidence checks catch the AI's two mistakes", async ({ page }) => {
  await openExample(page);
  await page.getByRole("button", { name: "AI suggestions left out 2" }).click();
  await expect(page.getByText("Deadline: Two weeks")).toBeVisible();
  await expect(page.getByText("The AI quoted “in two weeks”, but the client never wrote that.")).toBeVisible();
  // The guess is shown as a guess, and nowhere in the brief.
  await page.getByRole("button", { name: "Go to Order cakes", exact: true }).click();
  await expect(page.getByText("The AI suggested “Online payment”. The client didn't say that, so we left it out.")).toBeVisible();
  await expect(page.getByText("A detail isn't in the quote")).toBeVisible();
  await expect(page.locator("#row-features")).toContainText("people should be able to order cakes");
  await expect(page.locator("#row-deadline")).toContainText("ASAP");
});

/** Opens a point and confirms it, saying how we know. */
async function confirmPoint(page: Page, name: string, value: string, note: string) {
  await page.getByRole("button", { name: new RegExp(`^Go to ${name}`) }).click();
  await page.getByRole("group", { name: `Label for ${name}` }).getByRole("button", { name: "Confirmed" }).click();
  await page.getByLabel("What is the answer?").fill(value);
  const confirm = page.getByRole("button", { name: "Confirm", exact: true });
  await confirm.click(); // No reason yet, so nothing may happen.
  await expect(confirm).toBeVisible();
  await page.getByLabel("When and how did they tell you?").fill(note);
  await confirm.click();
}

test("confirming needs a reason, and the brief says who stands behind it", async ({ page }) => {
  await openExample(page);
  await confirmPoint(page, "Deadline", "15 January", "Phone call on Monday");
  await expect(page.getByRole("heading", { name: "Confirmed (5)" })).toBeVisible();
  await expect(page.getByText("Reported by you: Phone call on Monday")).toBeVisible();
  // The client's own words are still highlighted.
  await expect(page.locator("mark[data-selected]")).toHaveText("ASAP");

  await page.getByRole("tab", { name: "Brief" }).click();
  await page.getByRole("button", { name: "Copy brief" }).click();
  const brief = await clipboard(page);
  expect(brief).toContain("Deadline: 15 January (client told us)");
  expect(brief).toMatch(/Budget: ₹15,000\n/);
  expect(brief).toContain("Style: To be confirmed");
});

test("our own idea never becomes a client fact", async ({ page }) => {
  await openExample(page);
  await page.getByRole("tab", { name: "Brief" }).click();
  const box = (name: string) => page.getByRole("textbox", { name, exact: true });
  await box("Style").fill("Dark green");
  await box("Style").press("Enter");
  await expect(page.getByText("4 of 11 confirmed")).toBeVisible();
  // Changing the client's amount opens the point again.
  await box("Budget").fill("₹18,000");
  await box("Budget").press("Enter");
  await expect(page.getByText("3 of 11 confirmed")).toBeVisible();
  await page.getByRole("button", { name: "Copy brief" }).click();
  const brief = await clipboard(page);
  const [agreed, ours] = brief.split("ASSUMPTIONS");
  expect(agreed).toContain("Budget: To be confirmed\n");
  expect(agreed).not.toMatch(/18,000|Dark green/);
  expect(ours).toContain("Budget: ₹18,000 (not agreed yet)");
  expect(ours).toContain("Style: Dark green (not agreed yet)");

  await page.getByRole("tab", { name: /Questions/ }).click();
  await expect(page.locator("#q-style")).toHaveValue("We suggest “Dark green”. Is that right for you?");

  await page.getByRole("button", { name: /^Go to Budget/ }).click();
  await page.getByRole("button", { name: "Undo my change" }).click();
  await expect(page.locator("#row-budget")).toContainText("Budget is ₹15,000");
  await expect(page.getByText("4 of 11 confirmed")).toBeVisible();

  await page.getByRole("tab", { name: "History" }).click();
  await page.getByRole("button", { name: "Changes", exact: true }).click();
  await expect(page.getByText("Budget: you suggested “₹18,000”. The client hasn't agreed yet. It replaces “₹15,000”, so the point is open again.")).toBeVisible();
  await expect(page.getByText("Budget: you went back to ProofBrief's label, Confirmed.")).toBeVisible();
});

for (const [word, why] of [["AI-DOWN", "The AI service had a problem"], ["AI-BROKEN", "The AI's answer couldn't be read"]]) {
  test(`still useful when the AI fails: ${word}`, async ({ page }) => {
    await send(page, `${word} I need a website for my gym. Budget is ₹20,000.`);
    await expect(page.getByText(`${why}, so only our own rules ran.`)).toBeVisible();
    await expect(page.locator("#row-budget")).toContainText("Budget is ₹20,000");
    await expect(page.getByRole("heading", { name: /^Not checked/ })).toBeVisible();
  });
}

test("treats code in a message as plain text", async ({ page }) => {
  await send(page, `Website for a shop <img src=x onerror="document.title='hacked'"> by 5 March`);
  await expect(page.locator(".message")).toContainText("<img src=x");
  await expect(page).not.toHaveTitle("hacked");
});

test("says so when there is nothing to find", async ({ page }) => {
  await send(page, "hello there");
  await expect(page.getByText("We found no project details in this message.")).toBeVisible();
});

test("works with the keyboard alone", async ({ page }) => {
  await openExample(page);
  await showMessage(page);
  await page.getByRole("button", { name: /^modern\./ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("group", { name: "Label for Style" })).toBeVisible();
  await page.getByRole("tab", { name: "Review" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("heading", { name: "Project brief" })).toBeVisible();
});

test("shows clear errors and keeps the message", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Check this request" }).click();
  await expect(page.getByText("Paste the client's message first.")).toBeVisible();
  await page.route("**/api/analyze", (r) => r.abort());
  await message(page).fill("I need a logo");
  await page.getByRole("button", { name: "Check this request" }).click();
  await expect(page.getByText("We couldn't reach the server.")).toBeVisible();
  await expect(message(page)).toHaveValue("I need a logo");
});

test("refuses a result with an invented quote", async ({ page }) => {
  await page.route("**/api/analyze", (r) =>
    r.fulfill({
      json: {
        mode: "full", rejected: [],
        points: [{ id: "d", decision: "deadline", others: [], conflict: false, checks: { found: true, supported: true, definite: true }, inferred: null, foundBy: ["ai"], field: "Deadline", value: "Two weeks", status: "confirmed", quote: { messageId: "m1", text: "in two weeks", start: 0, end: 12 }, reason: "", question: "", priority: 1, deliverables: [] }],
      },
    }),
  );
  await send(page, "I need a logo soon please");
  await expect(page.getByText("The result didn't match the messages")).toBeVisible();
});

test("leaving a project keeps it, and a refresh comes back to it", async ({ page }) => {
  await openExample(page);
  await confirmPoint(page, "Deadline", "15 January", "Phone call on Monday");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Confirmed (5)" })).toBeVisible();
  await page.getByRole("button", { name: "All projects" }).click();
  await expect(page.getByRole("heading", { name: "Your projects" })).toBeVisible();
  await page.getByRole("button", { name: /^Open / }).click();
  await expect(page.getByText("5 of 11 confirmed")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Your projects" })).toBeVisible();
});

test("the page never scrolls sideways", async ({ page }) => {
  await openExample(page);
  for (const tab of ["Review", "Brief", "Questions", "Scope", "Delivery", "Risks", "Readiness", "Write", "Graph", "History"]) {
    await page.getByRole("tab", { name: tab }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  }
});

test("the server turns away bad input", async ({ request }) => {
  const send = async (messages: unknown) =>
    (await request.post("/api/analyze", { data: { messages, category: "auto", type: "", language: "auto" } })).status();
  expect(await send([{ id: "a", text: "A logo please" }])).toBe(200);
  expect(await send([{ id: "a", text: " " }])).toBe(400);
  expect(await send([{ id: "a", text: "a".repeat(5001) }])).toBe(400);
  expect((await request.post("/api/analyze", { data: "nonsense" })).status()).toBe(400);
});

test("clear, examples and undo never lose the user's words", async ({ page }) => {
  await page.goto("/");
  await message(page).fill("My own message");
  await expect(page.getByText("14 of 5,000")).toBeVisible();
  await page.getByRole("button", { name: "Clear the message" }).click();
  await expect(message(page)).toHaveValue("");
  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("button", { name: "Gym app" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(message(page)).toHaveValue("My own message");
});

test("warns about meaningless and unsupported text, but lets the user go on", async ({ page }) => {
  await send(page, "asdfgh zxcvbn qwrtp");
  await expect(page.getByText("This doesn't look like a real message.")).toBeVisible();
  await message(page).fill("எனக்கு ஒரு இணையதளம் வேண்டும்");
  await page.getByRole("button", { name: "Check this request" }).click();
  await expect(page.getByText("This looks like a language we don't support yet.")).toBeVisible();
  await page.getByRole("button", { name: "Check it anyway" }).click();
  await expect(page.getByText("We found no project details in this message.")).toBeVisible();
});

test("project title, id, type and language", async ({ page }) => {
  await page.goto("/");
  await message(page).fill("AI-DOWN Make a logo for my cafe. Budget is ₹8,000.");
  await page.getByText("Project details (optional)").click();
  await expect(page.getByLabel(/^Project type/)).toContainText("Detect (Logo design)");
  await page.getByLabel(/^Project type/).selectOption("Logo design");
  await page.getByRole("button", { name: "Check this request" }).click();
  await expect(page.getByText(/^PB-\w{8}$/)).toBeVisible();
  await expect(page.locator("#row-pages")).toContainText("Sizes and formats");
  await page.getByLabel("Project title").fill("Corner Cafe logo");

  await page.getByRole("button", { name: "Edit details" }).click();
  await page.getByLabel(/^Language for questions/).selectOption("kn");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("tab", { name: /Questions/ }).click();
  await expect(page.locator("#q-deadline")).toHaveValue(/ದಿನಾಂಕ/);
  await page.getByRole("tab", { name: "Brief" }).click();
  await page.getByRole("button", { name: "Copy brief" }).click();
  expect(await clipboard(page)).toMatch(/^Corner Cafe logo\nProject brief, PB-\w{8}\n/);
});

test("adding and removing messages keeps proof and edits straight", async ({ page }) => {
  await send(page, "AI-DOWN I need a website for my gym ASAP.\n\nBudget is ₹20,000.");
  await expect(page.locator("#row-deadline")).toContainText("ASAP");

  // The user's own answer must survive everything below.
  await confirmPoint(page, "Revision rounds", "Two rounds", "Said it in person");

  await showMessage(page);
  await page.getByRole("button", { name: "Add another message" }).click();
  await page.getByLabel("Next message").fill("Please launch by 15 January");
  await page.getByLabel("Where is it from?").selectOption("email");
  await page.getByRole("button", { name: "Add and check" }).click();
  await expect(page.locator("#row-deadline")).toContainText("15 January");
  await page.getByRole("button", { name: /^Go to Deadline/ }).click();
  await expect(page.getByText("From message 2, email")).toBeVisible();
  await expect(page.locator("#row-revisions")).toContainText("Reported by you");

  // An older message goes first.
  await showMessage(page);
  await page.getByRole("button", { name: "Add another message" }).click();
  await page.getByLabel("Next message").fill("Hello, are you free for some work?");
  await page.getByLabel("When did it arrive?").fill("2020-01-01T09:00");
  await page.getByRole("button", { name: "Add and check" }).click();
  await expect(page.locator(".messages li").first()).toContainText("are you free");

  // Removing proof asks first, and says what is lost.
  await page.getByRole("button", { name: "Remove message 3" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Deadline: “15 January”");
  await dialog.getByRole("button", { name: "Keep it" }).click();
  await expect(page.locator(".messages li")).toHaveCount(3);
  await page.getByRole("button", { name: "Remove message 3" }).click();
  await dialog.getByRole("button", { name: "Remove message" }).click();
  await expect(page.locator(".messages li")).toHaveCount(2);
  await expect(page.locator("#row-deadline")).toContainText("ASAP");
  await expect(page.locator("#row-revisions")).toContainText("Reported by you");

  // The lost proof is still in the history.
  await page.getByRole("tab", { name: "History" }).click();
  await page.getByRole("button", { name: "Changes", exact: true }).click();
  await expect(page.getByText("Removed message 3 (email).")).toBeVisible();
  await expect(page.getByText(/Deadline: Confirmed to Unclear.*Earlier proof: “15 January”/)).toBeVisible();
});

test("a failed check changes nothing", async ({ page }) => {
  await openExample(page);
  await page.route("**/api/analyze", (r) => r.abort());
  await showMessage(page);
  await page.getByRole("button", { name: "Add another message" }).click();
  await page.getByLabel("Next message").fill("Please launch by 15 January");
  await page.getByRole("button", { name: "Add and check" }).click();
  await expect(page.getByText("We couldn't reach the server.")).toBeVisible();
  await expect(page.getByLabel("Next message")).toHaveValue("Please launch by 15 January");
  await expect(page.locator(".messages li")).toHaveCount(1);
});

test("keeps the good part of an answer that was cut off, and says so", async ({ page }) => {
  await send(page, "AI-CUT I need a site with a home page. Budget is ₹20,000.");
  await expect(page.getByText("The AI reader's answer was incomplete, so we kept only the good part.")).toBeVisible();
  await expect(page.locator("#row-budget")).toContainText("Budget is ₹20,000");
  await expect(page.getByRole("heading", { name: /^Not checked/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Missing/ })).toHaveCount(0);
});

test("retries once, then splits a compound requirement", async ({ page }) => {
  await send(page, "AI-SHAKY I need a site with a contact form and photo gallery");
  await expect(page.locator("#row-features")).toContainText("Contact form");
  await expect(page.locator("#row-features1")).toContainText("Photo gallery");
  await expect(page.getByText(/AI reader/)).toHaveCount(0);
});

test("groups by topic, and shows every place a point was said", async ({ page }) => {
  await send(page, "AI-DOWN Website with a contact form. Use WordPress. Don't forget the contact form!");
  await page.getByLabel("Sort by").selectOption("Topic");
  await showPoints(page);
  await expect(page.getByRole("heading", { name: "Technology (2)" })).toBeVisible();
  await showMessage(page);
  await page.getByRole("button", { name: "Add another message" }).click();
  await page.getByLabel("Next message").fill("Please add a contact form");
  await page.getByRole("button", { name: "Add and check" }).click();
  await page.getByRole("button", { name: /^Go to Contact form/ }).click();
  await expect(page.getByText("Mentioned 3 times:")).toBeVisible();
  await expect(page.locator("mark[data-selected]")).toHaveCount(3);
});

test("downloads the brief as valid JSON", async ({ page }) => {
  await openExample(page);
  await page.getByRole("tab", { name: "Brief" }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download JSON" }).click()]);
  expect(file.suggestedFilename()).toMatch(/^PB-\w{8}\.json$/);
  const json = JSON.parse(await (await import("node:fs/promises")).readFile(await file.path(), "utf8"));
  expect(json.requirements.find((r: { name: string }) => r.name === "Budget")).toMatchObject({ status: "confirmed", confirmedBy: "client", proof: [{ message: 1, words: "Budget is ₹15,000" }] });
  expect(json.history.length).toBeGreaterThan(0);
});

test("a vague word is explained, and can be resolved with a reason", async ({ page }) => {
  await send(page, "AI-DOWN I want a modern and professional website for my clinic.");
  await page.getByRole("button", { name: /^Go to Style/ }).click();
  const words = page.getByRole("list", { name: "Vague words" });
  await expect(words).toContainText("“modern” could mean lots of white space");
  await expect(words).toContainText("Who must be impressed by it");

  for (const [word, meaning] of [["modern", "White, with large photos"], ["professional", "Doctors in uniform"]]) {
    await page.getByRole("button", { name: `Mark “${word}” as resolved` }).click();
    await page.getByLabel(`What does “${word}” mean here?`).fill(meaning);
    await page.getByRole("button", { name: "Mark as resolved" }).click(); // No reason yet.
    await page.getByLabel("When and how did they tell you?").fill("Video call");
    await expect(page.locator("#row-style")).not.toContainText("Reported by you: Video call: ");
    await page.getByRole("button", { name: "Mark as resolved" }).click();
    await expect(words).toContainText(`“${word}” is settled: ${meaning}`);
  }
  await expect(page.locator(".detail .main")).toHaveText("Modern: White, with large photos; Professional: Doctors in uniform");
  await page.getByRole("tab", { name: "History" }).click();
  await page.getByRole("button", { name: "Changes", exact: true }).click();
  await expect(page.getByText(/“modern” settled as “White, with large photos”.*1 vague word left/)).toBeVisible();
});

const rows = (page: Page) => page.locator(".points .row");

test("filters, search and sorting change only what is shown", async ({ page }) => {
  await openExample(page);
  const only = page.getByRole("group", { name: "Show only" });
  await only.getByRole("button", { name: "Confirmed 4" }).click();
  await expect(rows(page)).toHaveCount(4);
  await only.getByRole("button", { name: /^Still open/ }).click();
  await expect(rows(page)).toHaveCount(7);
  await only.getByRole("button", { name: /^All/ }).click();

  const search = page.getByRole("searchbox", { name: "Search the points" });
  await search.fill("15000");
  await expect(rows(page)).toHaveCount(1);
  await expect(page.locator("#row-budget")).toBeVisible();
  await search.fill("zebra");
  await expect(page.getByText("No points match “zebra”.")).toBeVisible();
  await page.getByRole("button", { name: "Show all points" }).click();
  await expect(rows(page)).toHaveCount(11);

  await page.getByLabel("Sort by").selectOption("Importance");
  await expect(page.getByRole("heading", { name: "Most important first (11)" })).toBeVisible();
  await page.getByLabel("Sort by").selectOption("Order in messages");
  await expect(page.getByRole("heading", { name: /^Message 1/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Not in any message/ })).toBeVisible();
  await expect(page.getByText("4 of 11 confirmed")).toBeVisible();
});

test("a hidden point comes back when it is chosen from the strip", async ({ page }) => {
  await openExample(page);
  await page.getByRole("group", { name: "Show only" }).getByRole("button", { name: "Missing", exact: false }).click();
  await page.getByRole("button", { name: /^Go to Budget/ }).click();
  await expect(page.locator("#row-budget .row")).toHaveAttribute("aria-expanded", "true");
  await expect(rows(page)).toHaveCount(11);
});

test("edited points are marked and can be filtered", async ({ page }) => {
  await openExample(page);
  await expect(page.getByRole("button", { name: /^Edited by you/ })).toHaveCount(0);
  await confirmPoint(page, "Deadline", "15 January", "Phone call on Monday");
  await expect(page.locator("#row-deadline .edited")).toHaveText("Edited");
  await page.getByRole("button", { name: "Edited by you 1" }).click();
  await expect(rows(page)).toHaveCount(1);
  // Undoing it empties the filter, and the user can get out.
  await page.getByRole("button", { name: "Undo my change" }).click();
  await page.getByRole("button", { name: "Show all points" }).click();
  await expect(rows(page)).toHaveCount(11);
});

test("a point and its words find each other", async ({ page }) => {
  await openExample(page);
  await page.getByRole("button", { name: /^Go to Budget/ }).click();
  await page.getByRole("button", { name: "See it in the message" }).click();
  const mark = page.locator("mark[data-selected]");
  await expect(mark).toHaveText("Budget is ₹15,000");
  await expect(mark).toBeInViewport();
  await expect(mark).toBeFocused();
  await page.getByRole("button", { name: /^modern\./ }).click();
  await expect(page.locator("#row-style .row")).toBeVisible();
  await expect(page.locator("#row-style .row")).toHaveAttribute("aria-expanded", "true");
});

test("arrow keys walk the list, and / searches", async ({ page }) => {
  await openExample(page);
  await rows(page).first().focus();
  await page.keyboard.press("ArrowDown");
  await expect(rows(page).nth(1)).toBeFocused();
  await expect(rows(page).nth(1)).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("End");
  await expect(rows(page).last()).toBeFocused();
  await page.keyboard.press("Home");
  await expect(rows(page).first()).toBeFocused();
  await page.keyboard.press("/");
  const search = page.getByRole("searchbox");
  await expect(search).toBeFocused();
  await page.keyboard.type("a/b");
  await expect(search).toHaveValue("a/b");
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("");
  await page.keyboard.press("ArrowDown");
  await expect(rows(page).first()).toBeFocused();
});

async function openBrief(page: Page) {
  await openExample(page);
  await page.getByRole("tab", { name: "Brief" }).click();
}
const part = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

test("requirements can be added, and an idea stays an idea", async ({ page }) => {
  await openBrief(page);
  await page.getByRole("button", { name: "Add to Functional requirements" }).click();
  const form = page.getByRole("form", { name: "New requirement" });
  await form.getByLabel("Short name").fill("Gift cards");
  await form.getByLabel("What is needed?").fill("Sell gift cards");
  await form.getByRole("button", { name: "Add requirement" }).click();
  await expect(form).toBeVisible(); // No reason given yet.
  await form.getByLabel("When and how did they tell you?").fill("Call on Monday");
  await form.getByRole("button", { name: "Add requirement" }).click();
  await expect(page.getByText("5 of 12 confirmed")).toBeVisible();
  await expect(part(page, "Functional requirements")).toContainText("Reported by you: Call on Monday");

  await page.getByRole("button", { name: "Add to Out of scope" }).click();
  await form.getByLabel("Short name").fill("App");
  await form.getByLabel("What is not included?").fill("Mobile app");
  await form.getByLabel("It's our own suggestion").check();
  await form.getByRole("button", { name: "Add requirement" }).click();
  await page.getByRole("button", { name: "Preview" }).click();
  const paper = page.getByRole("article", { name: "Final brief" });
  await expect(paper.getByRole("heading", { name: "Out of scope" })).toHaveCount(0);
  await expect(paper).toContainText("App: No mobile app (not agreed yet)");
  await expect(paper).toContainText("Gift cards: Sell gift cards (client told us)");
  await expect(paper).toContainText("“Budget is ₹15,000” (message 1, chat)");
  await page.getByLabel("Show where each detail came from").uncheck();
  await expect(paper).not.toContainText("message 1, chat");
});

test("a requirement can be removed and put back", async ({ page }) => {
  await openBrief(page);
  await page.getByRole("button", { name: "Options for Budget" }).click();
  await page.getByRole("button", { name: "Remove from the brief" }).click();
  await expect(page.getByText("3 of 10 confirmed")).toBeVisible();
  const back = page.getByRole("button", { name: "Put Budget back" });
  await expect(back).toBeFocused();
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByText("You removed something the client wrote about: Budget.")).toBeVisible();
  await expect(page.getByRole("article")).not.toContainText("15,000");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await back.click();
  await expect(page.getByRole("textbox", { name: "Budget", exact: true })).toHaveValue("₹15,000");
});

test("labels change inside the brief, and the source stays linked", async ({ page }) => {
  await openBrief(page);
  await page.getByRole("button", { name: "Options for Deadline" }).click();
  await part(page, "Deadline").getByRole("button", { name: "Confirmed" }).click();
  await page.getByLabel("What is the answer?").fill("15 January");
  await page.getByLabel("When and how did they tell you?").fill("Phone call");
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Deadline", exact: true })).toHaveValue("15 January");
  await part(page, "Deadline").getByRole("button", { name: /“ASAP”/ }).click();
  await expect(page.locator("#row-deadline .row")).toHaveAttribute("aria-expanded", "true");
});

test("sections move, and the copy follows", async ({ page }) => {
  await openBrief(page);
  const up = page.getByRole("button", { name: "Move Budget up" });
  await up.click();
  await expect(up).toBeFocused();
  await page.getByRole("button", { name: "Copy brief" }).click();
  const brief = await clipboard(page);
  expect(brief.indexOf("\nBUDGET")).toBeLessThan(brief.indexOf("\nCONSTRAINTS"));
  expect(brief.indexOf("\nBUDGET")).toBeGreaterThan(0);
});

test("the overview follows the facts until the user writes one", async ({ page }) => {
  await openBrief(page);
  const overview = page.getByRole("textbox", { name: "Overview" });
  await expect(overview).toHaveValue(/Budget: ₹15,000\./);
  await page.getByRole("textbox", { name: "Budget", exact: true }).fill("₹18,000");
  await page.keyboard.press("Enter");
  await expect(overview).toHaveValue(/Budget: to be confirmed\./);
  await overview.fill("A small bakery site.");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Use the generated overview" }).click();
  await expect(overview).toHaveValue(/^A website for a bakery\./);
});

test("the PDF holds the brief and nothing else", async ({ page }, info) => {
  await openBrief(page);
  // Headless browsers have no print window, so only record the call.
  await page.evaluate(() => { window.print = () => { document.body.dataset.printed = document.title; }; });
  await page.getByRole("button", { name: "Save as PDF" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-printed", "A website for a bakery - project brief");
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("article", { name: "Final brief" })).toBeVisible();
  for (const hidden of [".bar", ".summary", ".brief-tools >> nth=0"]) await expect(page.locator(hidden)).toBeHidden();
  const pdf = await page.pdf({ path: info.outputPath("brief.pdf"), preferCSSPageSize: true });
  expect(pdf.length).toBeGreaterThan(5_000);
});

test("the delivery plan keeps proposals and agreements apart", async ({ page }) => {
  await openExample(page);
  await page.getByRole("tab", { name: "Delivery" }).click();
  const card = page.getByRole("region", { name: "Home page", exact: true });
  await expect(card).toContainText("Waiting for the client");
  await page.getByRole("button", { name: "Copy criteria for the client" }).click();
  expect(await clipboard(page)).toContain("Home page: The Home page opens on a phone and on a laptop");

  await card.getByRole("button", { name: "The client agreed" }).click();
  await card.getByRole("button", { name: "Save agreement" }).click();
  await expect(card).toContainText("Waiting for the client"); // No reason given yet.
  await card.getByLabel("When and how did they agree?").fill("Email on Monday");
  await card.getByRole("button", { name: "Save agreement" }).click();
  await expect(card).toContainText("Client agreed: Email on Monday");

  await card.getByRole("checkbox", { name: "Home page is done", exact: true }).check();
  await expect(card).toContainText("Marked done, but 1 criterion hasn't passed yet.");
  await page.getByRole("button", { name: "Tests", exact: true }).click();
  await page.getByRole("group", { name: /^Result for Home page/ }).getByRole("button", { name: "Passed" }).click();
  await page.getByRole("button", { name: "Criteria", exact: true }).click();
  await expect(card).toContainText("Done.");
  await expect(card).not.toContainText("Marked done, but");

  // Changing what it says takes the agreement and the result away.
  const text = card.getByRole("textbox", { name: "Criterion for Home page" });
  await text.fill("The Home page looks modern.");
  await text.press("Enter");
  await expect(card).toContainText("Not clear enough to check");
  await expect(card.getByRole("button", { name: "The client agreed" })).toHaveCount(0);
  await card.getByRole("button", { name: "Undo my change" }).click();
  await expect(card).toContainText("Client agreed: Email on Monday");

  await page.getByRole("tab", { name: "History" }).click();
  await page.getByRole("button", { name: "Changes", exact: true }).click();
  await expect(page.getByText(/The client agreed to “The Home page opens/)).toBeVisible();
});

test("open points can't be checked, and checklists can be changed", async ({ page }) => {
  await openExample(page);
  await page.getByRole("tab", { name: "Delivery" }).click();
  await page.getByRole("button", { name: "Settle Order cakes" }).click();
  await expect(page.locator("#row-features .row")).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("tab", { name: "Delivery" }).click();
  await page.getByRole("button", { name: "Handover", exact: true }).click();
  const list = page.getByRole("region", { name: "Client handover" });
  const before = await list.getByRole("checkbox").count();
  await list.getByRole("button", { name: /^Add a step/ }).click();
  await list.getByRole("textbox", { name: "New step for Client handover" }).fill("Show the owner how to edit the menu");
  await list.getByRole("button", { name: "Add", exact: true }).click();
  await expect(list.getByRole("checkbox")).toHaveCount(before + 1);
  await list.getByLabel("Show the owner how to edit the menu is done").check();
  await expect(list).toContainText(`1 of ${before + 1}`);
});

test("fits a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openExample(page);
  for (const tab of ["Review", "Brief", "Questions", "Scope", "Delivery", "Risks", "Readiness", "Write", "Graph", "History"]) {
    await page.getByRole("tab", { name: tab }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    // Nothing may stick out of the white sheet either.
    const out = await page.locator(".page .switch").evaluateAll((all) => all.filter((e) => e.getBoundingClientRect().right > e.closest(".page")!.getBoundingClientRect().right).length);
    expect(out).toBe(0);
  }
  await page.getByRole("tab", { name: "Risks" }).click();
  const kinds = page.getByLabel("Kind");
  expect(await kinds.evaluate((e) => e.getBoundingClientRect().right <= e.closest(".page")!.getBoundingClientRect().right)).toBe(true);
  await page.getByRole("tab", { name: "Graph" }).click();
  await page.getByRole("button", { name: "Dependencies", exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("questions are grouped, limited to five, and can be removed", async ({ page }) => {
  await openExample(page);
  await page.getByRole("tab", { name: /Questions/ }).click();
  const critical = page.getByRole("region", { name: "Critical questions" });
  await expect(critical.getByRole("listitem").first()).toContainText("Blocks the work");
  await expect(critical).toContainText("Without a date you can't plan the work");
  const spare = page.getByRole("checkbox", { name: "Include the question about Revision rounds" });
  await expect(spare).toBeDisabled();
  await page.getByRole("checkbox", { name: "Include the question about Style" }).uncheck();
  await spare.check();
  await expect(page.getByRole("button", { name: "Copy 5 questions" })).toBeVisible();

  await page.getByRole("button", { name: "Remove the question about Deadline" }).click();
  await expect(critical.getByRole("textbox", { name: /Deadline/ })).toHaveCount(0);
  await page.getByText("Removed questions (1)").click();
  await page.getByRole("button", { name: "Put Deadline back" }).click();
  await critical.getByRole("textbox", { name: /Deadline/ }).fill("Which day do you open?");
  await page.getByRole("button", { name: "Copy the question about Deadline" }).click();
  expect(await clipboard(page)).toBe("Which day do you open?");
});

test("writes WhatsApp messages and emails in two tones", async ({ page }) => {
  await openExample(page);
  await page.getByRole("tab", { name: /Questions/ }).click();
  await page.getByLabel("Client's name").fill("Asha");
  const box = page.getByRole("textbox", { name: "Message" });
  await expect(box).toHaveValue(/^Hi Asha! Thanks for your message\./);
  await page.getByRole("button", { name: "Email" }).click();
  await page.getByRole("button", { name: "Formal" }).click();
  await expect(box).toHaveValue(/^Subject: [\s\S]*Dear Asha,/);
  await box.fill("My own words");
  await page.getByRole("tab", { name: "Brief" }).click();
  await page.getByRole("tab", { name: /Questions/ }).click();
  await expect(box).toHaveValue("My own words");
  await page.getByRole("button", { name: "Copy message" }).click();
  expect(await clipboard(page)).toBe("My own words");
  // A new choice writes the message again.
  await page.getByRole("button", { name: "Friendly" }).click();
  await expect(box).toHaveValue(/Hi Asha!/);
});

async function addMessage(page: Page, text: string) {
  await page.getByRole("tab", { name: "Review" }).click();
  await showMessage(page);
  await page.getByRole("button", { name: "Add another message" }).click();
  await page.getByLabel("Next message").fill(text);
  await page.getByRole("button", { name: "Add and check" }).click();
  await expect(page.getByLabel("Next message")).toHaveCount(0);
}

test("the timeline links answers and compares states", async ({ page }) => {
  await send(page, "AI-DOWN Website for my shop, need it ASAP. Customers can order cakes. Budget is ₹15,000.");
  await page.getByRole("tab", { name: /Questions/ }).click();
  await page.getByRole("button", { name: "I sent this" }).click();
  await expect(page.getByRole("button", { name: "Marked as sent" })).toBeDisabled();
  await addMessage(page, "They should pay online\n3. 15 January 2027\nActually the budget is ₹20,000");
  await addMessage(page, "Thanks! Good night");

  await page.getByRole("tab", { name: "History" }).click();
  // The questions sit between the messages, even within the same minute.
  await expect(page.locator(".timeline > li > h3")).toHaveText([/^Message 1/, /^You sent/, /^Message 2/, /^Message 3/]);
  const reply = page.locator(".timeline > li").filter({ has: page.getByRole("heading", { name: /^Message 2/ }) });
  await expect(reply).toContainText("Answers your question about Deadline.");
  await expect(reply).toContainText("Budget: ₹15,000 → ₹20,000");
  await expect(page.locator(".timeline > li").last()).toContainText("Only a greeting or thanks.");

  await reply.getByRole("button", { name: "Link message 2 to a question" }).click();
  const form = page.getByRole("form", { name: "Link an answer" });
  await form.getByLabel("Which question does it answer?").selectOption({ label: "Order cakes: Should they pay online, or send an order that you confirm?" });
  await form.getByLabel("Which words are the answer?").selectOption("They should pay online");
  await expect(form.getByLabel("What goes in the brief?")).toHaveValue("Pay online");
  await form.getByLabel("What goes in the brief?").fill("Pay by credit card");
  await form.getByRole("button", { name: "Link this answer" }).click();
  await expect(form.getByRole("alert")).toContainText("The point stays open.");
  await form.getByLabel("What goes in the brief?").fill("Pay online");
  await form.getByRole("button", { name: "Link this answer" }).click();
  await expect(reply).toContainText("Linked as the answer about Order cakes: Pay online");

  // A wrong reading can be rejected and accepted again.
  await reply.getByRole("button", { name: "The reading of Budget is wrong" }).click();
  await expect(page.locator(".timeline > li").first()).toContainText("Budget: ₹15,000");
  await expect(reply).toContainText("Rejected");
  await page.getByRole("button", { name: /^Go to Budget, Confirmed/ }).click();
  await expect(page.locator("#row-budget")).toContainText("₹15,000");
  await page.getByRole("tab", { name: "History" }).click();
  await reply.getByRole("button", { name: "Accept the reading of Budget again" }).click();

  await page.getByRole("button", { name: "Compare", exact: true }).click();
  const table = page.getByRole("table");
  await expect(table.getByRole("row", { name: /Deadline/ })).toContainText("Settled");
  await expect(table.getByRole("row", { name: /Budget/ })).toContainText("₹20,000");
  await expect(table.getByRole("row", { name: /Order cakes/ })).toContainText("Pay online");
  await page.getByLabel("Later").selectOption("After message 1");
  await expect(page.getByText("Nothing changed between these two.")).toBeVisible();

  await page.getByRole("button", { name: "Conversation", exact: true }).click();
  await page.getByRole("button", { name: "Unlink Order cakes" }).click();
  await expect(reply).not.toContainText("Linked as the answer");
});

test("the reply loop: ask, read the reply, correct it, ask again", async ({ page }) => {
  await send(page, "AI-DOWN Website for my shop, need it ASAP. Customers can order cakes. Budget is ₹15,000.");
  await page.getByRole("tab", { name: /Questions/ }).click();
  await page.getByRole("button", { name: "I sent this" }).click();
  await page.getByRole("button", { name: "Paste the reply" }).click();
  await expect(page.getByText("No reply yet. 5 questions are waiting.")).toBeVisible();
  await page.getByLabel("Paste the client's reply").fill("1. They should pay online\n2. a home page and a contact page\n3. soon\nAlso drop the newsletter. Actually the budget is ₹20,000");
  await page.getByRole("button", { name: "Read this reply" }).click();

  const round = page.getByRole("region", { name: "Round 1" });
  await expect(round).toContainText("2 answered, 1 partly answered, 2 not answered");
  const line = (n: number) => round.locator(".answers > li").nth(n);
  await expect(line(0)).toContainText(/Unclear.*now\s+Confirmed: Pay online/);
  await expect(line(1)).toContainText(/now\s+Confirmed: Home and contact pages/);
  await expect(line(2)).toContainText("Ask next: Which exact date do you mean by “soon”?");
  await expect(round).toContainText("Budget: ₹15,000 → ₹20,000");
  await expect(round).toContainText("the Delivery tab now covers: Order cakes, Home page, Contact page");
  await expect(page.getByText("4 of 11 confirmed")).toHaveCount(0);

  // The user says we got one wrong. It opens again, and nothing else changes.
  await line(0).getByRole("button", { name: "This is wrong: Order cakes" }).click();
  await expect(round).toContainText("1 answered, 1 partly answered, 3 not answered");
  await line(0).getByRole("button", { name: "Find the answer about Order cakes" }).click();
  await page.getByRole("form", { name: "Link an answer" }).getByLabel("Which words are the answer?").selectOption("They should pay online");
  await page.getByRole("button", { name: "Link this answer" }).click();
  await expect(round).toContainText("2 answered");

  await round.getByRole("button", { name: /^Write the next message \(3 questions\)/ }).click();
  await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(/Which exact date do you mean by “soon”\?/);
  await page.getByRole("button", { name: "I sent this" }).click();
  await page.getByRole("button", { name: "Paste the reply" }).click();
  await page.getByLabel("Paste the client's reply").fill("1. 15 January 2027");
  await page.getByRole("button", { name: "Read this reply" }).click();
  await expect(page.getByRole("region", { name: "Round 2" })).toContainText("1 answered, 0 partly answered, 2 not answered");
  // The first round is still there.
  await expect(round.getByText(/answered, /).first()).toBeVisible();
});

test("a conflict shows both statements, and the decision is recorded", async ({ page }) => {
  await send(page, "AI-DOWN Website for my shop. Budget is ₹15,000. Use WordPress.");
  await addMessage(page, "The budget is ₹25,000. Use Shopify instead of WordPress.");
  await showPoints(page);
  await page.getByRole("button", { name: "Conflicts 1" }).click();
  const box = page.getByRole("region", { name: "Conflict", exact: true });
  await expect(box.getByRole("listitem")).toHaveText([/Message 1.*“Budget is ₹15,000”/, /Message 2.*“The budget is ₹25,000”/]);
  await expect(box).toContainText("These are two different amounts.");
  await box.getByRole("button", { name: "“The budget is ₹25,000” is right" }).click();
  await box.getByRole("button", { name: "Record the decision" }).click();
  await expect(box).toBeVisible(); // No reason yet.
  await box.getByLabel("Who decided, when and how?").fill("Ravi, phone call on Monday");
  await box.getByRole("button", { name: "Record the decision" }).click();

  await page.getByRole("button", { name: /^Go to Budget, Confirmed/ }).click();
  await expect(page.getByRole("region", { name: "Final decision" })).toContainText("Final decision: ₹25,000");
  await page.getByRole("tab", { name: "History" }).click();
  await expect(page.getByRole("region", { name: "Conflicts" })).toContainText("Reported by you: Ravi, phone call on Monday. Not: ₹15,000");
  await expect(page.getByText("On purpose, because they wrote “instead”.")).toBeVisible();
  await page.getByRole("tab", { name: "Brief" }).click();
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByRole("article")).toContainText("Budget: ₹25,000 (client told us)");
});

test("ScopeGuard: approve a scope, find a change, decide together, keep versions", async ({ page }) => {
  await send(page, "AI-DOWN Website for my shop with a contact form. Budget is ₹15,000. Launch by 5 March 2027.");
  await page.getByRole("tab", { name: "Scope" }).click();
  await page.getByRole("button", { name: "Save the approved scope" }).click();
  await expect(page.getByRole("form", { name: "Approve the scope" })).toBeVisible(); // Needs a reason.
  await page.getByLabel("When and how did the client approve this scope?").fill("Email from Asha");
  await page.getByRole("button", { name: "Save the approved scope" }).click();
  await expect(page.getByText("Everything matches version 1 of the scope.")).toBeVisible();

  await page.getByLabel("Paste a new request from the client").fill("Please add a photo gallery. Actually launch by 1 February 2027");
  await page.getByRole("button", { name: "Compare with the scope" }).click();
  await expect(page.getByText("2 differences from version 1. 2 may add work.")).toBeVisible();
  const card = (name: string) => page.getByRole("listitem", { name });
  await expect(card("New: Photo gallery")).toContainText("Not in the scope");
  await expect(card("Changed: Deadline")).toContainText("5 March 2027");
  await expect(card("Changed: Deadline")).toContainText("May affect: Project, Contact form, Budget".replace("Project, ", ""));
  await expect(page.locator(".request")).toContainText("Should it be part of this project, or a later one?");

  await page.getByRole("tab", { name: "Brief" }).click();
  await expect(page.getByText("2 differences from the approved scope: Deadline, Photo gallery.")).toBeVisible();
  await page.getByRole("tab", { name: /^Scope/ }).click();

  await card("New: Photo gallery").getByRole("button", { name: "Accept" }).click();
  await expect(card("New: Photo gallery")).toContainText("Waiting for the client");
  await expect(page.getByRole("button", { name: /^Save version 2/ })).toHaveCount(0);
  await card("New: Photo gallery").getByRole("button", { name: "Client approved" }).click();
  await card("New: Photo gallery").getByLabel("When and how did the client answer?").fill("Call on Tuesday");
  await card("New: Photo gallery").getByRole("button", { name: "Save" }).click();
  await card("Changed: Deadline").getByRole("button", { name: "Reject" }).click();
  await card("Changed: Deadline").getByLabel("Why isn't it part of this project?").fill("Not enough time");
  await card("Changed: Deadline").getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "Save version 2 with 1 approved change" }).click();
  await expect(page.getByText("1 difference from version 2.")).toBeVisible();

  await page.getByRole("button", { name: "Versions", exact: true }).click();
  await expect(page.getByRole("region", { name: "Version 2" })).toContainText("Photo gallery: new, “Photo gallery”");
  await page.getByText(/^Everything in version 1/).click();
  await expect(page.getByRole("region", { name: "Version 1" })).not.toContainText("Photo gallery");
  await page.getByRole("button", { name: "Report", exact: true }).click();
  const report = page.getByRole("article", { name: "Scope report" });
  await expect(report).toContainText("It doesn't say that extra payment is owed");
  await expect(report).toContainText("Client: Photo gallery: new, “Photo gallery”: approved it. Call on Tuesday.");
});

test("ProofGraph: pick a requirement, follow its links, find the gaps, export", async ({ page }) => {
  await openExample(page);
  await confirmPoint(page, "Deadline", "15 January", "Phone call on Monday");
  await page.getByRole("tab", { name: "Graph" }).click();
  const graph = page.getByRole("group", { name: "Requirements graph" });
  await graph.getByRole("button", { name: /^REQ-\d+, Pages, Confirmed/ }).click();
  const details = page.getByRole("region", { name: "Requirement details" });
  await expect(details).toContainText("“a home page, a menu and a contact page” message 1, chat");
  await expect(details).toContainText("Contact page");
  // The keyboard walks the graph.
  await page.keyboard.press("ArrowDown");
  await expect(details.getByRole("heading")).not.toContainText("Pages");
  await graph.getByRole("button", { name: /, Photos,/ }).click();
  await details.getByRole("button", { name: /Pages/ }).click();
  await expect(details.getByRole("heading")).toContainText("Pages");

  await page.getByRole("button", { name: "Without the client's words 1" }).click();
  await expect(details.getByRole("heading")).toContainText("Deadline");
  await expect(details).toContainText("The client's words don't prove this. It rests on your report.");
  await details.getByText(/^History of REQ/).click();
  await expect(details).toContainText("Phone call on Monday");

  await page.getByRole("button", { name: /^Problems/ }).click();
  await expect(page.getByRole("region", { name: "Broken links" })).toContainText("None.");
  await page.getByRole("button", { name: "Report", exact: true }).click();
  await expect(page.getByRole("article", { name: "Traceability report" })).toContainText("REQ-001");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download CSV" }).click()]);
  expect(file.suggestedFilename()).toMatch(/-traceability\.csv$/);
});

test("dependencies: order, impact, own links, a circle, and the next message", async ({ page }) => {
  await openExample(page);
  await page.getByRole("tab", { name: "Graph" }).click();
  await page.getByRole("button", { name: "Dependencies", exact: true }).click();
  const first = page.getByRole("region", { name: "Settle these first" }).getByRole("listitem").first();
  await expect(first).toContainText("Order cakes Holds up Definition of done");
  const graph = page.getByRole("group", { name: "Dependencies between requirements" });
  const details = page.getByRole("region", { name: "Dependency details" });
  await graph.getByRole("button", { name: /Definition of done, Missing, blocked/ }).click();
  await expect(details).toContainText("Blocked. Settle Order cakes first.");

  const photos = page.getByRole("region", { name: "Have these ready" }).getByRole("checkbox").first();
  await photos.check();
  await expect(photos).toBeChecked();

  // Order cakes needs Definition of done, which already needs Order cakes.
  await graph.getByRole("button", { name: /Order cakes/ }).click();
  await details.getByRole("button", { name: "Add something it depends on" }).click();
  const form = page.getByRole("form", { name: "New dependency" });
  await form.getByLabel("Order cakes depends on").selectOption({ label: await form.getByRole("option", { name: /Definition of done/ }).innerText() });
  await form.getByLabel("Kind").selectOption("approval");
  await form.getByLabel("Why?").fill("The client wants to agree the test first");
  await form.getByRole("button", { name: "Add dependency" }).click();
  const circle = page.getByRole("region", { name: "Circle" });
  await expect(circle).toContainText("These wait for each other");
  await expect(page.getByRole("button", { name: "Problems (1)" })).toBeVisible();
  await circle.getByRole("button", { name: "Definition of done needs Order cakes" }).click();
  await expect(circle).toHaveCount(0);
  await expect(first).toContainText("Definition of done Holds up Order cakes");
  await details.getByText("Links you removed (1)").click();
  await expect(details.getByRole("button", { name: "Put back" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

  await page.getByRole("button", { name: "Ask the client the first 5" }).click();
  await expect(page.getByRole("tab", { name: /Questions/ })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "History" }).click();
  await page.getByRole("button", { name: "Changes", exact: true }).click();
  await expect(page.locator(".page")).toContainText("You added a dependency: Order cakes needs Definition of done.");
});

test("risks: see the proof, decide with a reason, resolve, ask, and report", async ({ page }) => {
  await openExample(page);
  const tab = page.getByRole("tab", { name: /^Risks/ });
  await expect(tab).toHaveText("Risks (8)");
  await tab.click();
  const card = (name: RegExp) => page.getByRole("listitem", { name });
  await expect(page.getByRole("listitem", { name: /Order cakes/ })).toContainText("“people should be able to order cakes” message 1");

  // No reason, no decision.
  const style = card(/The look may need/);
  await style.getByRole("button", { name: "Dismiss" }).click();
  await style.getByRole("button", { name: "Dismiss" }).click();
  await expect(style).toBeVisible();
  await style.getByLabel("Why isn't this a risk here?").fill("They like our last website");
  await style.getByRole("button", { name: "Dismiss" }).click();
  await expect(style).toHaveCount(0);
  const deadline = card(/There is no clear deadline/);
  await deadline.getByRole("button", { name: "Accept the risk" }).click();
  await deadline.getByLabel("Why do you go on with this risk?").fill("We start with the design");
  await deadline.getByRole("button", { name: "Accept", exact: true }).click();
  await card(/photos from the client/).getByRole("button", { name: "It's ready now" }).click();
  await expect(tab).toHaveText("Risks (5)");

  await page.getByRole("button", { name: "Resolved 1" }).click();
  await expect(card(/photos from the client/)).toContainText("You marked it as ready.");
  await page.getByRole("button", { name: "Dismissed 1" }).click();
  await expect(style).toContainText("They like our last website");
  await style.getByRole("button", { name: /^Open again/ }).click();
  await page.getByRole("button", { name: "Open 6" }).click();
  await page.getByLabel("Kind").selectOption("growth");
  await expect(page.locator(".risk-card")).toHaveCount(3);

  // Asking puts that question in the message, and still only five.
  await card(/There is no limit on changes/).getByRole("button", { name: "Ask the client" }).click();
  await expect(page.getByRole("tab", { name: /Questions/ })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "Copy questions" }).click();
  const lines = (await clipboard(page)).split("\n");
  expect(lines).toHaveLength(5);
  expect(lines.join()).toContain("rounds");

  await confirmPoint(page, "Deadline", "15 January", "Phone call on Monday");
  await tab.click();
  await page.getByRole("button", { name: "Report", exact: true }).click();
  const report = page.getByRole("article", { name: "Risk report" });
  await expect(report).toContainText("Deadline: 15 January. Reported by you: Phone call on Monday.");
  await expect(report).toContainText("They are not predictions.");
  await page.getByRole("tab", { name: "History" }).click();
  await page.getByRole("button", { name: "Changes", exact: true }).click();
  await expect(page.locator(".page")).toContainText("You accepted a risk: There is no clear deadline.");
});

test("readiness: the score, its formula, and what moves it", async ({ page }) => {
  await openExample(page);
  const tab = page.getByRole("tab", { name: /^Readiness/ });
  const score = async () => Number((await tab.innerText()).match(/\d+/)![0]);
  const first = await score();
  await tab.click();
  const sheet = page.locator(".page");
  await expect(sheet).toContainText("even 100 doesn't mean that a contract is complete, fair or binding");
  await expect(page.getByRole("region", { name: "Score of each part" }).getByRole("listitem")).toHaveCount(8);
  const lowers = page.getByRole("region", { name: "What lowers the score" });
  await expect(lowers.getByRole("listitem").first()).toContainText("“ASAP” is not a date");
  await page.getByRole("button", { name: "Formula", exact: true }).click();
  await expect(sheet).toContainText("No AI is involved");
  await expect(sheet).toContainText("Deadline 40 × 15%");

  // A reply from the client moves the score, and so does a new contradiction.
  await page.getByRole("tab", { name: "Review" }).click();
  await addMessage(page, "Launch by 5 March 2027.");
  await expect.poll(score).toBeGreaterThan(first);
  const better = await score();
  await tab.click();
  await expect(page.getByRole("region", { name: "How the score moved" })).toContainText("New message from the client");
  await expect(page.getByRole("region", { name: "How the score moved" })).toContainText("Deadline: 40 to 100");

  // Save the scope, then approve a change together.
  await page.getByRole("tab", { name: "Scope" }).click();
  await page.getByLabel("When and how did the client approve this scope?").fill("Call with Asha");
  await page.getByRole("button", { name: "Save the approved scope" }).click();
  await page.getByLabel("Paste a new request from the client").fill("Please add a newsletter signup.");
  await page.getByRole("button", { name: "Compare with the scope" }).click();
  const change = page.locator(".change").first();
  await change.getByRole("button", { name: "Accept" }).click();
  const waiting = await score();
  await change.getByRole("button", { name: "Client approved" }).click();
  await change.getByLabel("When and how did the client answer?").fill("Email");
  await change.getByRole("button", { name: "Save" }).click();
  await expect.poll(score).toBeGreaterThan(waiting);
  await page.getByRole("button", { name: /^Save version 2/ }).click();
  await tab.click();
  await expect(page.getByRole("region", { name: "How the score moved" })).toContainText("Scope version 2, with the approved changes");
  expect(better).toBeGreaterThan(first);
  await page.getByRole("button", { name: "Report", exact: true }).click();
  await expect(page.getByRole("article", { name: "Readiness report" })).toContainText("It is not legal advice");
});

test("simulator: try a change, discard it, then make it a request the client approves", async ({ page }) => {
  await send(page, "Website for my shop with a home page, a menu page and a contact form. Budget is ₹15,000. Launch by 5 March 2027.");
  await page.getByRole("tab", { name: "Scope" }).click();
  await page.getByLabel("When and how did the client approve this scope?").fill("Email from Asha");
  await page.getByRole("button", { name: "Save the approved scope" }).click();
  await page.getByRole("button", { name: "Simulator" }).click();
  const form = page.getByRole("form", { name: "What if" });
  const sim = page.getByRole("region", { name: "Simulation", exact: true });
  const count = page.locator(".count");
  const start = await count.innerText();

  await form.getByLabel("What if…").selectOption("pages");
  await form.getByLabel(/^Page names/).fill("Home, Menu, Gallery");
  await form.getByRole("button", { name: "Simulate" }).click();
  await expect(sim).toContainText("Nothing in your project has changed");
  await expect(sim).toContainText("The number goes up from 2 to 3.");
  await expect(page.getByRole("region", { name: "Affected acceptance criteria" })).toContainText("Gallery page");
  await expect(page.getByRole("region", { name: "Affected scope items" })).toContainText("Would change: Pages");
  // It survives a look at another tab, and the brief knows nothing about it.
  await page.getByRole("tab", { name: "Brief" }).click();
  await expect(page.locator(".page")).not.toContainText("Gallery");
  await page.getByRole("tab", { name: "Scope" }).click();
  await page.getByRole("button", { name: "Simulator" }).click();
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(sim).toHaveCount(0);
  expect(await count.innerText()).toBe(start);

  // Unclear wording can't become a request.
  await form.getByLabel("What if…").selectOption("feature");
  await form.getByLabel("What should people be able to do?").fill("A modern gallery");
  await form.getByRole("button", { name: "Simulate" }).click();
  await expect(page.getByRole("button", { name: "Turn into a change request" })).toBeDisabled();
  await sim.getByRole("button", { name: /^Remove from the simulation/ }).click();
  await form.getByLabel("What should people be able to do?").fill("Photo gallery");
  await form.getByRole("button", { name: "Simulate" }).click();
  await form.getByLabel("What if…").selectOption("deadline");
  await form.getByLabel("New date").fill("2027-04-01");
  await form.getByRole("button", { name: "Add to the simulation" }).click();
  await page.getByRole("button", { name: "Copy summary" }).click();
  expect(await clipboard(page)).toContain("Should we change “5 March 2027” to “1 April 2027”?");
  await page.getByRole("button", { name: "Turn into a change request" }).click();

  const card = page.getByRole("listitem", { name: "Change request CR-001" });
  await expect(card).toContainText("Not sent yet");
  expect(await count.innerText()).toBe(start);
  await card.getByRole("button", { name: "I sent it" }).click();
  await card.getByRole("button", { name: "Client approved" }).click();
  await card.getByLabel("When and how did the client answer?").fill("Call on Friday");
  await card.getByRole("button", { name: "Save" }).click();
  expect(await count.innerText()).toBe(start);
  await card.getByRole("button", { name: "Put it in the project" }).click();
  await expect(card).toContainText("In the project");
  expect(await count.innerText()).not.toBe(start);

  // ScopeGuard knows that both sides agreed. The old version is still there.
  await page.getByRole("button", { name: "Changes", exact: true }).click();
  await page.getByRole("button", { name: "Save version 2 with 2 approved changes" }).click();
  await expect(page.getByText("Everything matches version 2 of the scope.")).toBeVisible();
  await page.getByRole("tab", { name: "Brief" }).click();
  await expect(page.locator(".page")).toContainText("Photo gallery");
  await page.getByRole("tab", { name: "History" }).click();
  await page.getByRole("button", { name: "Changes", exact: true }).click();
  await expect(page.locator(".page")).toContainText("Change request CR-001, approved by the client: Call on Friday.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("project types: special questions, a type of your own, and suggestions", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Café logo" }).click();
  await expect(page.getByText("Type: Logo design")).toBeVisible();
  await page.getByText("Project details (optional)").click();
  await page.getByRole("button", { name: "See or change what each type asks" }).click();
  const box = page.getByRole("dialog", { name: "Project types" });
  const pick = box.getByLabel("Project type");
  await expect(pick).toHaveValue("logo");

  // Change a built-in type. Nothing is lost by accident.
  await box.getByLabel("Question about Exact name on the logo").fill("How do you spell the name?");
  await box.getByRole("button", { name: "Close" }).click();
  await expect(box).toContainText("Your changes aren't saved.");
  await box.getByRole("group", { name: "Final files" }).getByRole("checkbox").uncheck();
  await box.getByRole("button", { name: "Add a question" }).click();
  await box.getByRole("button", { name: "Save type" }).click();
  await expect(box).toContainText("Some boxes are empty or too long.");
  await box.getByRole("button", { name: "Remove the question: New question" }).click();
  await box.getByRole("button", { name: "Save type" }).click();
  await expect(box).toContainText("Saved.");
  await expect(pick).toContainText("Logo design (changed)");

  // A type of your own.
  await box.getByRole("button", { name: "New type" }).click();
  await box.getByLabel("Name", { exact: true }).fill("Wedding cards");
  await box.getByLabel(/^Choose it when the message says/).fill("wedding card, invitation");
  await box.getByRole("button", { name: "Add a question" }).click();
  await box.getByLabel("Question about the new point").fill("On which date is the wedding?");
  await box.getByLabel("Short name").fill("Wedding day");
  await box.getByLabel("How important?").selectOption("critical");
  await box.getByLabel("Why does it matter?").fill("The cards must arrive long before it.");
  await box.getByLabel("The risk while it is open").fill("We don't know the wedding day");
  await box.getByLabel("What to do").first().fill("Ask for the date first.");
  await box.getByRole("button", { name: "Save type" }).click();
  await box.getByRole("button", { name: "Close" }).click();

  // They are still there after a reload.
  await page.reload();
  await message(page).fill("AI-DOWN We need a printed invitation by 5 March 2027.");
  await expect(page.getByText("Type: Wedding cards")).toBeVisible();
  await page.getByRole("button", { name: "Check this request" }).click();
  await expect(page.getByText("Wedding day").first()).toBeVisible();
  await page.getByRole("tab", { name: /^Risks/ }).click();
  await expect(page.getByRole("listitem", { name: "We don't know the wedding day" })).toContainText("The cards must arrive long before it.");

  // The same message as a logo: other questions, and the changed one.
  await page.getByRole("button", { name: "Edit details" }).click();
  await page.getByLabel(/^Project type/).selectOption({ label: "Logo design (changed)" });
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Copy questions" }).click();
  expect(await clipboard(page)).toContain("How do you spell the name?");
  await page.getByRole("tab", { name: "Review" }).click();
  await expect(page.locator("#row-t-name")).toBeVisible();
  await expect(page.locator("#row-t-files")).toHaveCount(0);

  // A suggestion is a question for the client, not a fact.
  await page.getByRole("tab", { name: "Delivery" }).click();
  await page.getByRole("button", { name: "Suggest to the client: Version in one colour" }).click();
  await expect(page.getByRole("button", { name: "Suggest to the client: Version in one colour" })).toHaveCount(0);
  await page.getByRole("tab", { name: "Brief" }).click();
  await expect(page.locator(".page")).toContainText("Version in one colour");
  await page.getByRole("tab", { name: "Review" }).click();
  await expect(page.getByRole("heading", { name: "Confirmed (1)" })).toBeVisible(); // Only the date.
  await expect(page.getByRole("button", { name: /We suggest “Version in one colour”/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("writes messages from the project, keeps your edits, and never sends", async ({ page }) => {
  await openExample(page);
  await page.getByRole("tab", { name: "Write" }).click();
  const text = page.getByRole("textbox", { name: "Message text" });
  await expect(text).toHaveValue(/pay online/);
  const kind = (name: string) => page.getByRole("group", { name: "What to write" }).getByRole("button", { name, exact: true }).click();
  await kind("Requirement confirmation");
  await expect(text).toHaveValue(/Budget: .*15,000/);
  await expect(text).not.toHaveValue(/Deadline/);
  await page.getByRole("group", { name: "Format" }).getByRole("button", { name: "Email" }).click();
  await page.getByRole("group", { name: "Tone" }).getByRole("button", { name: "Formal" }).click();
  await page.getByLabel("Client's name").fill("Asha");
  await expect(page.getByLabel("Subject")).toHaveValue(/^Please confirm the requirements/);
  await expect(text).toHaveValue(/^Dear Asha,[\s\S]*Yours sincerely,/);
  await text.fill("My own words");
  await page.getByRole("button", { name: "Copy message" }).click();
  expect(await clipboard(page)).toBe("My own words");
  await page.getByRole("tab", { name: "Review" }).click();
  await page.getByRole("tab", { name: "Write" }).click();
  await expect(text).toHaveValue("My own words");
  await page.getByRole("button", { name: "Write it again" }).click();
  await expect(text).toHaveValue(/^Dear Asha,/);
  await kind("Scope change");
  await expect(page.getByText("Save an approved scope first")).toBeVisible();
  await kind("Delivery confirmation");
  await expect(page.getByText("Nothing is marked done yet.")).toBeVisible();
  await kind("Meeting summary");
  await page.getByLabel("What we decided, one on each line").fill("Green boxes");
  await expect(text).toHaveValue(/- Green boxes/);
  await expect(page.getByRole("button", { name: /^Send/ })).toHaveCount(0);
  await expect(page.locator('a[href^="mailto:"], a[href*="wa.me"]')).toHaveCount(0);
});

test("dashboard: counts, search, filter, sort, archive and delete with a warning", async ({ page }) => {
  await openExample(page);
  await page.getByRole("button", { name: "All projects" }).click();
  await page.getByRole("button", { name: "New project" }).click();
  await message(page).fill("I need a logo by 5 March 2027.");
  await page.getByRole("button", { name: "Check this request" }).click();
  await page.getByRole("textbox", { name: "Project title" }).fill("Cafe logo");
  await page.getByRole("button", { name: "All projects" }).click();

  const cards = page.locator(".projects > li");
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText("Cafe logo");
  await expect(cards.first()).toContainText("Needs answers");
  await expect(cards.first()).toContainText(/\d+ of 100/);
  await cards.first().getByText("See what is open and settled").click();
  await expect(cards.first().getByRole("heading", { name: /^Unresolved questions/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recent activity" })).toBeVisible();

  await page.getByLabel("Search").fill("cakes");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).not.toContainText("Cafe logo");
  await page.getByLabel("Search").fill("");
  await page.getByLabel("Status").selectOption("done");
  await expect(cards).toHaveCount(0);
  await page.getByLabel("Status").selectOption("all");
  await page.getByLabel("Sort by").selectOption("name");
  await expect(cards).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

  // Looking at a project doesn't count as changing it.
  const stored = () => page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith("proofbrief.project.")).map(([k, v]) => k + JSON.parse(v).updatedAt).sort().join());
  const before = await stored();
  await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Open Cafe logo" }).click();
  await page.getByRole("tab", { name: "Readiness" }).click();
  await page.getByRole("button", { name: "All projects" }).click();
  expect(await stored()).toBe(before);

  await page.getByRole("button", { name: "Archive Cafe logo" }).click();
  await expect(cards).toHaveCount(1);
  await page.getByRole("button", { name: "Archived (1)" }).click();
  await page.getByRole("button", { name: "Restore Cafe logo" }).click();
  await page.getByRole("button", { name: "Active (2)" }).click();

  await page.getByRole("button", { name: "Delete Cafe logo" }).click();
  await page.getByRole("button", { name: "Keep it" }).click();
  await expect(cards).toHaveCount(2);
  await page.getByRole("button", { name: "Delete Cafe logo" }).click();
  await page.getByRole("button", { name: "Delete for good" }).click();
  await expect(cards).toHaveCount(1);
  await page.reload();
  await expect(cards).toHaveCount(1);
});
