import { describe, expect, it } from "vitest";
import { explain, findVague } from "../lib/engine/ambiguity";
import { buildAnalysis } from "../lib/engine/analyze";
import type { Candidate } from "../lib/engine/types";
import * as P from "../lib/points";

const run = (text: string | string[], ai: Candidate[] | null = null) =>
  buildAnalysis({ messages: [text].flat().map((t, i) => ({ id: `m${i + 1}`, text: t })), category: "auto", type: "", language: "auto" }, ai && { candidates: ai, complete: true }).points;
const open = (text: string) => findVague(text).filter((v) => !v.settled).map((v) => v.word.toLowerCase());

describe("finds every word on the list", () => {
  it.each([
    ["a modern website", "modern"], ["keep it simple", "simple"], ["something professional", "professional"],
    ["an attractive design", "attractive"], ["it should be user-friendly", "user-friendly"], ["the site must be fast", "fast"],
    ["need it ASAP", "asap"], ["at an affordable price", "affordable"], ["high quality work", "high quality"],
    ["a responsive website", "responsive"], ["a secure app", "secure"], ["it must be scalable", "scalable"],
    ["a flexible system", "flexible"], ["very easy to use", "easy to use"], ["we want a complete solution", "complete solution"],
    ["the best possible result", "best possible"], ["it should be future-ready", "future-ready"],
    ["with unlimited revisions", "unlimited revisions"], ["we have a reasonable budget", "reasonable budget"],
    ["add some products", "some products"], ["a few nice pages", "a few nice pages"], ["whenever you can", "whenever you can"],
    ["done when it looks good", "when it looks good"], ["until I'm happy", "until i'm happy"], ["to our satisfaction", "to our satisfaction"],
    ["photos will be provided", "photos will be provided"], ["someone from our side will send it", "someone from our side will send it"],
    ["you or us can do it", "you or us can do it"],
  ])("%s", (text, word) => expect(open(`We need this: ${text}.`)).toEqual([word]));
});

describe("leaves a word alone when the client explained it", () => {
  it.each([
    "Make it modern, like apple.com", "A modern look similar to Zomato", "It must be fast, under 3 seconds",
    "Pages should load in 2 seconds, so fast", "Responsive on phones and tablets", "Secure, with OTP login",
    "Scalable to 5,000 users", "Need it ASAP, by 15 January", "Something affordable, max ₹20,000",
    "Easy to use: two taps to order", "High quality photos at 300 dpi", "Flexible so that we can edit the menu",
    "Unlimited revisions within two weeks", "Some products (about 20)", "A complete solution including hosting, content and training",
    "Photos will be provided by us",
  ])("%s", (t) => expect(open(t)).toEqual([]));
  it("isn't fooled by an explanation in another sentence, or by a vague one", () => {
    expect(open("It must be fast. The office closes in 30 seconds.")).toEqual(["fast"]);
    expect(open("Make it modern, like you know")).toEqual(["modern"]);
    expect(open("A modern and clean look, like nice sites")).toContain("modern");
  });
  it("confirms the explained wording, with the explanation in the quote", () => {
    const style = run("Website for my cafe. Make it modern, like apple.com, please").find((p) => p.decision === "style")!;
    expect(style).toMatchObject({ status: "confirmed", value: "Modern, like apple.com", quote: { text: "modern, like apple.com" } });
  });
});

describe("knows when a word means something else", () => {
  it.each([
    "Website for a fast food shop", "We teach modern art", "Site for Modern Bakery in Udupi", "We are Royal Premium Stores",
    "We are professional photographers", "An NGO for clean water", "Nice to meet you", "Quick question about the site",
    "We sell cool drinks", "Members on the premium plan see it", "We offer flexible hours", "We are a security company",
  ])("%s", (t) => expect(open(t)).toEqual([]));
  it("still flags a capital letter at the start of a sentence", () => expect(open("Modern design please")).toEqual(["modern"]));
});

describe("explains it in context", () => {
  const say = (t: string) => explain(t, findVague(t)[0]);
  it("names the thing being described", () => expect(say("a modern website")).toMatch(/^In “modern website”, “modern” could mean/));
  it("doesn't force it", () => expect(say("keep it modern and clean")).toMatch(/^“modern” could mean/));
  it("never repeats one explanation for everything", () => {
    const whys = ["modern", "simple", "professional", "fast", "secure", "responsive", "scalable", "flexible", "future-ready", "best possible"].map((w) => say(`It is ${w}.`).replace(/“[^”]+”/g, ""));
    expect(new Set(whys).size).toBe(whys.length);
  });
  it("says what to ask for, every time", () => {
    for (const p of run("Site, fast, secure, modern, simple, some pages, unlimited changes, ASAP, cheap, etc. Done when it looks good").filter((x) => x.status === "unclear")) {
      expect(p.ambiguities.length, p.field).toBeGreaterThan(0);
      for (const a of p.ambiguities) expect(a.clarify.length).toBeGreaterThan(0);
    }
  });
});

describe("in the result", () => {
  const c = (x: Partial<Candidate>): Candidate => ({ message: 0, decision: "features", field: "", value: "", quote: "", clear: true, reason: "", question: "", deliverables: [], ...x });
  it("overrules an AI that calls a vague word clear", () => {
    const [p] = run("I need a site with a fast checkout", [c({ field: "Checkout", value: "Checkout", quote: "a fast checkout" })]).filter((x) => x.decision === "features");
    expect(p).toMatchObject({ status: "unclear", ambiguities: [{ word: "fast" }] });
  });
  it("treats unlimited revisions and vague endings as unclear", () => {
    const by = (id: string) => run("A logo with unlimited revisions. It is finished when it looks good.").find((p) => p.decision === id);
    expect(by("revisions")?.status).toBe("unclear");
    expect(by("done")?.status).toBe("unclear");
  });
  it("asks who, when nobody is named", () => {
    expect(run("Website for a shop. Photos will be provided.").find((p) => p.id === "images")).toMatchObject({ status: "unclear", question: "Who will provide the photos and images?" });
  });
  it("keeps clear and vague style wishes apart", () => {
    const style = run("Website. Modern, like apple.com. Also something elegant.").filter((p) => p.decision === "style");
    expect(style.map((p) => p.status).sort()).toEqual(["confirmed", "unclear"]);
  });
});

describe("marking a word as resolved", () => {
  const style = () => P.toEditable(run("A modern, simple website").find((p) => p.decision === "style")!);
  const told = { meaning: "Dark blue", origin: "reported" as const, note: "Call" };
  it("needs a meaning and a reason", () => {
    const p = style();
    expect(P.resolveWord(p, "modern", { ...told, note: " " })).toBe(p);
    expect(P.resolveWord(p, "modern", { ...told, meaning: "" })).toBe(p);
    expect(P.resolveWord(p, "purple", told)).toBe(p);
  });
  it("confirms the point only after the last word, and never as the client's words", () => {
    const one = P.resolveWord(style(), "modern", told);
    expect(one.status).toBe("unclear");
    expect(P.unresolved(one).map((a) => a.word)).toEqual(["simple"]);
    const two = P.resolveWord(one, "simple", { meaning: "3 pages", origin: "judged", note: "They list three" });
    expect(two).toMatchObject({ status: "confirmed", origin: "judged", value: "Modern: Dark blue; Simple: 3 pages", quote: { text: "modern" } });
    expect(P.relabel(two, { to: "original" })).toEqual(style());
  });
  it("survives a new message, and opens again for a new vague word", () => {
    let p = P.resolveWord(style(), "modern", told);
    p = P.resolveWord(p, "simple", told);
    const after = (more: string) => P.mergeEdits([p], run(["A modern, simple website", more])).find((x) => x.id === "style")!;
    expect(after("Launch 5 May").status).toBe("confirmed");
    const reopened = after("Make it elegant too");
    expect(reopened.status).toBe("unclear");
    expect(P.unresolved(reopened).map((a) => a.word)).toEqual(["elegant"]);
  });
});
