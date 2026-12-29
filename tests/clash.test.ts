import { describe, expect, it } from "vitest";
import { buildAnalysis } from "../lib/engine/analyze";
import { describeChange } from "../lib/history";
import * as P from "../lib/points";
import { newMessage } from "../lib/project";
import { buildQuestions } from "../lib/questions";
import { analysisSchema, quotesMatch } from "../lib/schema";

const chat = (...texts: string[]) => texts.map((t, i) => newMessage((i ? "" : "Website for my shop. ") + t, "chat", `2026-12-29T1${i}:00`));
const run = (messages: ReturnType<typeof chat>, category: "website" | "design" = "website") => buildAnalysis({ messages, category, type: "", language: "en" }, null);
const read = (...texts: string[]) => run(chat(...texts)).points;

describe("finds statements that can't both be true", () => {
  it.each<[string, string, string[]]>([
    ["page counts", "pages", ["5 pages please.", "It will have 8 pages."]],
    ["a count and a list", "pages", ["I need 3 pages: a home page, an about page, a menu page, a gallery page and a contact page."]],
    ["a feature that works two ways", "features", ["Customers should pay online.", "Cash on delivery only."]],
    ["yes and no in one message", "features", ["Add a photo gallery. No photo gallery."]],
    ["budgets", "budget", ["Budget is ₹15,000.", "Our budget is ₹25,000."]],
    ["budgets in one message", "budget", ["Budget is ₹15,000. Total budget ₹20,000."]],
    ["deadlines", "deadline", ["Launch by 5 March.", "It must be ready by 1 March."]],
    ["deadlines in one message", "deadline", ["Launch by 5 March. The website must be live by 20 February."]],
    ["quantities", "quantities", ["50 products.", "80 products."]],
    ["technology", "technology", ["Use WordPress.", "Build it on Shopify."]],
    ["a choice left open", "technology", ["WordPress or Shopify."]],
    ["dark and light", "style", ["Dark theme please.", "White background please."]],
    ["main colours", "style", ["The main colour is blue.", "Main colour should be red."]],
    ["moods", "style", ["Fun and playful look.", "It must look formal and professional."]],
    ["who sends photos", "images", ["We'll send the photos.", "You should arrange the photos."]],
    ["who writes", "text", ["We will write the content.", "Please write the content."]],
    ["advances", "payment", ["50% advance.", "30% advance."]],
    ["advance or later", "payment", ["50% advance.", "Payment after completion."]],
    ["file formats", "delivery", ["Send files in PDF only.", "Files in PNG and SVG."]],
    ["approvers", "approval", ["My partner will approve the design.", "I will approve the design."]],
    ["revisions", "revisions", ["2 rounds of changes.", "5 rounds of changes."]],
    ["hosting", "hosting", ["We already have a domain.", "We don't have a domain."]],
  ])("%s", (_n, decision, texts) => {
    const messages = chat(...texts);
    const a = run(messages);
    expect(analysisSchema.safeParse(a).success).toBe(true);
    expect(quotesMatch(messages, a.points)).toBe(true);
    const found = a.points.filter((p) => p.conflict);
    expect(found.map((p) => p.decision)).toEqual([decision]);
    const [p] = found;
    expect(p).toMatchObject({ status: "unclear", value: "" });
    expect(p.rivals.length).toBeGreaterThan(1);
    // Both statements are in the reason and in the question, word for word.
    for (const r of p.rivals) expect(p.reason).toContain(r.quote.text);
    expect(p.question).toContain("Which one is right?");
    expect(buildQuestions(a.points.map(P.toEditable), "en").find((q) => q.point.id === p.id)!.level).toBe("critical");
  });
});

describe("tells a change of mind from a contradiction", () => {
  it.each<[string, string, string, string[]]>([
    ["budget", "₹20,000", "Actually", ["Budget is ₹15,000.", "Actually, make it ₹20,000 budget."]],
    ["technology", "Shopify", "instead", ["Use WordPress.", "Use Shopify instead of WordPress."]],
    ["images", "Builder provides the photos", "Actually", ["We'll send the photos.", "Actually you should arrange the photos."]],
    ["approval", "I will approve the design", "Change", ["My partner will approve the design.", "Change: I will approve the design."]],
    ["payment", "30% advance", "changed", ["50% advance.", "We changed our mind: 30% advance."]],
    ["style", "White background", "Actually", ["Dark theme.", "Actually white background."]],
    ["pages", "8 pages", "make it", ["5 pages.", "Let's make it 8 pages."]],
    ["budget", "₹20,000", "Sorry", ["Budget is ₹15,000. Sorry, budget is ₹20,000."]],
  ])("%s: %s, because of “%s”", (id, value, because, texts) => {
    const p = read(...texts).find((x) => x.id === id)!;
    expect(p).toMatchObject({ status: "confirmed", value, conflict: false, rivals: [] });
    expect(p.trail.at(-1)!.because).toBe(because);
  });
});

it("names a changed tool by what it is, not by the old choice", () => {
  expect(read("Use WordPress.", "Use Shopify instead of WordPress.").find((p) => p.decision === "technology")!.field).toBe("Technology");
});

describe("no false alarms", () => {
  it.each<string[][]>([
    [["Budget is ₹15,000.", "Budget is 15k."]], [["Launch by 5 March.", "5 March 2027 is the launch."]], [["Launch by 5 March.", "I am away on 10 March."]],
    [["First draft by 1 March, launch by 10 March."]], [["Budget is ₹50,000. ₹20,000 advance."]], [["50 products.", "5 categories."]], [["Use React.", "Use Next.js."]],
    [["We are on Wix now. Build it on WordPress."]], [["We'll send the photos.", "We will write the content."]], [["50% advance and the rest after launch.", "50% advance."]],
    [["In PNG format.", "Also in SVG format."]], [["5 pages: a home page, an about page and a contact page."]], [["My partner will approve the design.", "approved by my partner"]],
    [["Launch by 5 March.", "The shop opening is on 10 March."]], [["10 products.", "10 products, 3 languages."]], [["Customers should pay online.", "Cash on delivery too."]],
  ])("%j", (texts) => expect(read(...texts).filter((p) => p.conflict)).toEqual([]));
});

describe("the final decision", () => {
  const messages = chat("Budget is ₹15,000.", "Our budget is ₹25,000.");
  const p = P.toEditable(run(messages).points.find((x) => x.id === "budget")!);
  const rule = (over: Partial<P.Ruling> = {}, quote = p.rivals[1].quote as P.EditablePoint["quote"]) =>
    P.relabel(p, { to: "ruled", quote, ruling: { value: "₹25,000", note: "Ravi, phone, Monday", origin: "reported", against: ["₹15,000"], ...over } });
  it("needs a value and a reason", () => {
    expect(rule({ note: " " })).toBe(p);
    expect(rule({ value: "" })).toBe(p);
  });
  it("keeps both statements, the choice and the reason", () => {
    const r = rule();
    expect(r).toMatchObject({ status: "confirmed", value: "₹25,000", origin: "reported", quote: { text: "Our budget is ₹25,000" }, ruling: { against: ["₹15,000"] } });
    expect(r.original.rivals).toHaveLength(2);
    expect(P.inConflict(r)).toBe(false);
    expect(describeChange(p, r)).toBe("Budget: conflict settled. Final decision: “₹25,000”. Reported by you. Reason: Ravi, phone, Monday. It replaces “₹15,000”.");
  });
  it("can be undone", () => expect(P.relabel(rule(), { to: "original" })).toMatchObject({ status: "unclear", ruling: null, quote: { text: "Budget is ₹15,000" } }));
  it("both may be right", () => expect(describeChange(p, rule({ value: "₹15,000 now; ₹25,000 later", against: [] }, null))).toContain("Both statements are right."));
  it("survives a new message, unless the client says something else", () => {
    const after = (text: string) => { const m = [...messages, newMessage(text, "chat", "2026-12-29T15:00")]; return P.mergeEdits([rule()], run(m).points, m).find((x) => x.id === "budget")!; };
    expect(after("Thanks!")).toMatchObject({ status: "confirmed", value: "₹25,000", ruling: { note: "Ravi, phone, Monday" } });
    expect(after("Yes, budget is ₹25,000")).toMatchObject({ status: "confirmed", value: "₹25,000" });
    expect(after("The budget is ₹30,000")).toMatchObject({ status: "unclear", ruling: null });
    expect(after("Final budget is ₹30,000")).toMatchObject({ status: "confirmed", value: "₹30,000", origin: "client", ruling: null });
  });
});
