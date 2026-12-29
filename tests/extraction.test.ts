import { describe, expect, it } from "vitest";
import { buildAnalysis } from "../lib/engine/analyze";
import { DECISION_IDS, type DecisionId } from "../lib/engine/checklist";
import { parseAnswer } from "../lib/engine/parse";
import { splitCompound } from "../lib/engine/split";
import type { Candidate } from "../lib/engine/types";
import { segments, toEditable } from "../lib/points";
import { analysisSchema, quotesMatch } from "../lib/schema";

const c = (x: Partial<Candidate>): Candidate => ({
  message: 0, decision: "features", field: "", value: "", quote: "", clear: true, reason: "", question: "", deliverables: [], ...x,
});
const msgs = (r: string | string[]) => [r].flat().map((text, i) => ({ id: `m${i + 1}`, text }));
const run = (r: string | string[], ai: Candidate[] | null = null) =>
  buildAnalysis({ messages: msgs(r), category: "auto", type: "", language: "auto" }, ai && { candidates: ai, complete: true });
const all = (r: string | string[], id: DecisionId, ai: Candidate[] | null = null) => run(r, ai).points.filter((p) => p.decision === id);

describe("every kind of requirement, using rules alone", () => {
  it.each<[DecisionId, string, string]>([
    ["project", "I need a website for my bakery", "Website for the client's bakery"],
    ["objective", "I need a website to get more wedding orders.", "Get more wedding orders"],
    ["objective", "Website please. Our goal is to reach young parents.", "Reach young parents"],
    ["pages", "Website with a home page and a contact page", "Home and contact pages"],
    ["features", "Website with a contact form", "Contact form"],
    ["deliverables", "I need a logo and business cards", "Business cards"],
    ["quantities", "An online store with 50 products", "50 products"],
    ["quality", "The website must load in 3 seconds", "Load in 3 seconds"],
    ["quality", "Website should be in English and Kannada", "In English and Kannada"],
    ["technology", "Build the site with WordPress", "WordPress"],
    ["integrations", "Connect the site to Razorpay", "Razorpay"],
    ["images", "Site for a shop. We'll send the photos", "Client provides the photos"],
    ["text", "Site for a shop. I will write the content", "Client provides the content"],
    ["clientTasks", "Site for a shop. We will provide the logo", "Client provides the logo"],
    ["builderTasks", "Site for a shop. You will train our staff", "Builder to train our staff"],
    ["deadline", "Website by 5 March 2027", "5 March 2027"],
    ["constraints", "Website for a clinic. It must follow our brand rules", "Must follow our brand rules"],
    ["budget", "Website, my budget is ₹15,000", "₹15,000"],
    ["payment", "Website for a shop. 50% advance and the rest after launch.", "50% advance and the rest after launch"],
    ["revisions", "A logo with 3 rounds of changes", "3 rounds of changes"],
    ["hosting", "Website for a shop. We already have a domain and hosting", "We already have a domain and hosting"],
    ["testing", "The app should be tested on older phones", "Should be tested on older phones"],
    ["done", "The site is finished when customers can pay", "Finished when customers can pay"],
    ["approval", "Website for a shop. My partner will approve the design", "My partner will approve the design"],
    ["approval", "Website for a shop. Asha and Ravi will approve it.", "Asha and Ravi will approve it"],
    ["delivery", "I need a logo in PNG and SVG format", "In PNG and SVG format"],
  ])("%s: %s", (id, text, value) => {
    expect(all(text, id)).toContainEqual(expect.objectContaining({ status: "confirmed", value }));
  });
  it.each([
    ["Website with a home page and a contact form", "Home page"],
    ["Site with a home page, a menu and a contact page", "Home, menu and contact pages"],
    ["Site with home, about and contact pages", "Home, about and contact pages"],
    ["Site with a home page and a booking system", "Home page"],
    ["Site with a home page and a photo gallery", "Home page"],
  ])("names only real pages: %s", (text, value) => expect(all(text, "pages").map((p) => p.value)).toEqual([value]));
  it("covers every decision above", () => expect(DECISION_IDS).toHaveLength(24));
  it("doesn't confirm quality words that can't be measured", () => {
    expect(all("The site must be fast and secure", "quality")[0]).toMatchObject({ status: "unclear", quote: { text: "fast" } });
  });
  it("never asks about extras the client didn't mention", () => {
    const missing = run("I need a website").points.filter((p) => p.status === "missing").map((p) => p.id);
    for (const extra of ["technology", "integrations", "payment", "testing", "objective"]) expect(missing).not.toContain(extra);
  });
});

describe("ordinary words that look like requirements", () => {
  it.each<[string, DecisionId]>([
    ["I need an app. I react quickly to emails", "technology"],
    ["Send me a quote for the website", "delivery"],
    ["You will be happy to work with us on this website", "builderTasks"],
  ])("%s", (r, id) => expect(all(r, id)).toEqual([]));
});

describe("splitting", () => {
  const cut = (quote: string, value = quote) => splitCompound(c({ quote, value })).map((x) => x.value);
  it("cuts real lists", () => {
    expect(cut("contact form, photo gallery and newsletter")).toEqual(["Contact form", "Photo gallery", "Newsletter"]);
    expect(cut("customers should be able to order cakes and pay online", "Order cakes and pay online")).toEqual(["Order cakes", "Pay online"]);
  });
  it.each(["book and cancel appointments", "terms and conditions page", "black and white photos", "customers can order cakes and cupcakes"])("leaves alone: %s", (q) => {
    expect(cut(q)).toEqual([q]);
  });
  it("gives each piece its own proof", () => {
    const r = "Site with a contact form and photo gallery";
    const p = all(r, "features", [c({ field: "Contact form and gallery", value: "Contact form and photo gallery", quote: "a contact form and photo gallery" })]);
    expect(p.map((x) => x.quote!.text)).toEqual(["a contact form", "photo gallery"]);
  });
  it("still removes a compound whose quote is invented", () => {
    expect(run("I need a site", [c({ value: "Live chat and blog posts", quote: "live chat and blog posts" })]).rejected).toHaveLength(2);
  });
});

describe("repeats and duplicates", () => {
  it("keeps one point for the same thing said in two messages", () => {
    const p = all(["Site with a contact form", "Don't forget the contact forms!", "Website please"], "features");
    expect(p).toHaveLength(1);
  });
  it("records each place it was said", () => {
    const p = all(["Site with a contact form", "And please add a contact form"], "features");
    expect(p).toHaveLength(1);
    expect(p[0].others).toMatchObject([{ messageId: "m2", text: "contact form" }]);
    expect(p[0].conflict).toBe(false);
  });
  it("joins vague words of one kind, and highlights them all", () => {
    const text = "Logo please. Modern, clean and simple.";
    const points = run(text).points;
    expect(points.filter((p) => p.decision === "style")).toHaveLength(1);
    const marked = segments({ id: "m1", text }, points.map(toEditable)).filter((s) => s.pointId === "style");
    expect(marked.map((s) => s.text)).toEqual(["Modern", "clean", "simple"]);
  });
  it("shows both sides of a disagreement", () => {
    const [p] = all(["Site, budget ₹15,000", "Budget is ₹20,000"], "budget");
    expect(p).toMatchObject({ status: "unclear", conflict: true, others: [{ messageId: "m2" }] });
  });
  it("notes a repeated budget as agreement", () => {
    const [p] = all(["Site, budget ₹15,000", "Budget is 15k"], "budget");
    expect(p).toMatchObject({ status: "confirmed", conflict: false, others: [{ messageId: "m2" }] });
  });
});

describe("keeping the meaning", () => {
  it("puts back a limit the AI dropped", () => {
    const [p] = all("Site where only members can leave reviews", "features", [c({ field: "Leave reviews", value: "Leave reviews", quote: "only members can leave reviews" })]);
    expect(p).toMatchObject({ status: "confirmed", value: "Only members can leave reviews" });
  });
  it("won't confirm when the limit is outside the quote", () => {
    const [p] = all("Site with reviews only for members", "features", [c({ field: "Reviews", value: "Reviews", quote: "reviews" })]);
    expect(p.status).toBe("unclear");
  });
  it("keeps 'up to' on a budget", () => {
    expect(all("Site for a shop. We can spend up to ₹20,000", "budget")[0].value).toBe("Up to ₹20,000");
  });
});

describe("reading the AI's answer", () => {
  const good = { message: 1, decision: "budget", field: "Budget", value: "₹9,000", quote: "₹9,000", clear: true, reason: "", question: "", deliverables: [] };
  const answer = JSON.stringify({ points: [good, good] });
  it("reads a complete answer", () => expect(parseAnswer(answer)).toMatchObject({ complete: true, candidates: [{ message: 0 }, { message: 0 }] }));
  it("accepts an honest 'nothing found'", () => expect(parseAnswer('{"points":[]}')).toEqual({ complete: true, candidates: [] }));
  it("reads through a code fence and a bare list", () => {
    expect(parseAnswer("```json\n" + answer + "\n```")?.complete).toBe(true);
    expect(parseAnswer(JSON.stringify([good]))?.candidates).toHaveLength(1);
  });
  it("saves the finished points when the answer is cut off anywhere", () => {
    for (let n = 1; n < answer.length; n++) {
      const got = parseAnswer(answer.slice(0, n), true);
      if (got) expect(got.complete).toBe(false);
      expect(got?.candidates.length ?? 0).toBeLessThanOrEqual(2);
    }
    expect(parseAnswer(answer.slice(0, -20), true)?.candidates).toHaveLength(1);
  });
  it("isn't confused by brackets inside a quote", () => {
    const odd = { ...good, quote: 'a "}]{" sign' };
    expect(parseAnswer(`{"points":[${JSON.stringify(odd)},{"mess`)?.candidates[0].quote).toBe('a "}]{" sign');
  });
  it("drops one bad point and keeps the good one", () => {
    expect(parseAnswer(JSON.stringify({ points: [good, { ...good, decision: "weather" }, null] }))).toMatchObject({ complete: false, candidates: [{ decision: "budget" }] });
  });
  it.each(["", "Sorry, I can't help.", "{not json", "null", "42"])("gives up on: %j", (t) => expect(parseAnswer(t)).toBeNull());
  it("marks a partial result, so Missing is never claimed", () => {
    const a = buildAnalysis({ messages: msgs("Site, ₹9,000 budget"), category: "auto", type: "", language: "auto" }, parseAnswer(answer.slice(0, -20), true));
    expect(a.mode).toBe("partial");
  });
});

describe("a long, messy request", () => {
  const LONG = `Hi team! We run a small pottery studio and want a website for our studio to get more workshop bookings.
Pages: home, about, gallery and contact pages. Visitors should be able to book workshops and pay online.
Please add a contact form, photo gallery and newsletter. It must be mobile friendly and load in 3 seconds. In English and Kannada.
Use WordPress and connect Razorpay and Google Analytics. About 40 products, maybe more later.
We'll provide the logo, photos and text. You will train our staff. We already have a domain.
Budget is up to ₹80,000, 40% advance and the rest after launch. Launch by 10 April 2027. Three rounds of revisions.
My sister will approve the design. It is done when bookings work on phones. Send us the source code. Modern but not flashy. Contact form is a must!`;
  const a = run(LONG);
  it("keeps its promises", () => {
    expect(analysisSchema.safeParse(a).success).toBe(true);
    expect(quotesMatch(msgs(LONG), a.points)).toBe(true);
    expect(new Set(a.points.map((p) => p.id)).size).toBe(a.points.length);
  });
  it("finds something for nearly every decision", () => {
    const found = new Set(a.points.filter((p) => p.status !== "missing").map((p) => p.decision));
    const lost = DECISION_IDS.filter((d) => !found.has(d));
    expect(lost).toEqual(["deliverables", "testing", "constraints"]);
  });
});

describe("ways to pay", () => {
  const pay = (text: string) => buildAnalysis({ messages: [{ id: "m1", text }], category: "website", type: "", language: "en" }, null).points.filter((p) => p.decision === "features" && p.quote);
  it("are clear when the client names them, and unclear when not", () => {
    for (const text of ["Website for my shop. Customers should pay online by card and UPI.", "Website for my shop with online payment by UPI, card or net banking."]) {
      const [p, ...more] = pay(text);
      expect(p.status, text).toBe("confirmed");
      expect(p.value.toLowerCase()).toContain("upi");
      expect(more).toEqual([]);
    }
    expect(pay("Website for my shop. Customers should pay online with Razorpay.")[0].status).toBe("unclear");
    expect(pay("Website for my shop. Customers should pay online by Friday.")[0].status).toBe("unclear");
  });
});
