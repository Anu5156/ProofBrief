import { describe, expect, it } from "vitest";
import { approvalText, buildDelivery, NO_WORK } from "../lib/delivery";
import { analyseDependencies, NO_EDITS } from "../lib/dependencies";
import { buildAnalysis } from "../lib/engine/analyze";
import { DECISION_IDS } from "../lib/engine/checklist";
import { mention } from "../lib/engine/evidence";
import { EXAMPLES } from "../lib/example";
import type { Language } from "../lib/language";
import * as P from "../lib/points";
import { buildQuestions } from "../lib/questions";
import { measure } from "../lib/readiness";
import { analysisSchema, quotesMatch, requestSchema } from "../lib/schema";
import { findRisks } from "../lib/risks";
import { NO_SCOPE } from "../lib/scope";
import { BUILT_IN, detectTemplate } from "../lib/template-data";
import { copyOf, drop, forRequest, merged, put, readFile, readStore, templateSchema, type Template } from "../lib/template";

const of = (id: string) => BUILT_IN.find((t) => t.id === id)!;
function make(text: string | string[], t: Template, language: Language = "en", edit = (p: P.EditablePoint) => p) {
  const messages = [text].flat().map((x, i) => ({ id: `m${i + 1}`, text: x }));
  const request = { messages, category: t.base, type: t.name, language, template: forRequest(t, language) };
  expect(requestSchema.safeParse(request).success, t.id).toBe(true);
  const analysis = buildAnalysis(request, null);
  expect(analysisSchema.safeParse(analysis).error?.issues ?? [], t.id).toEqual([]);
  expect(quotesMatch(messages, analysis.points)).toBe(true);
  const points = analysis.points.map(P.toEditable).map(edit);
  const deliverables = P.deliverablesOf(points.filter((p) => p.status === "confirmed"));
  const delivery = buildDelivery({ points, deliverables, category: t.base, work: { ...NO_WORK, template: t.criteria } });
  const dependencies = analyseDependencies({ points, deliverables, delivery, category: t.base, edits: { ...NO_EDITS, template: t.links } });
  const risks = findRisks({ dependencies, deliverables, delivery, scope: NO_SCOPE, changes: [], messages, patterns: t.patterns });
  return { analysis, points, delivery, dependencies, risks, get: (id: string) => points.find((p) => p.id === id)! };
}
const settleAll = (p: P.EditablePoint) => (p.status === "confirmed" ? p : P.relabel(p, { to: "confirmed", origin: "reported", value: "Settled on the phone", note: "Call" }));

describe("the built-in project types", () => {
  it("are the 15 we promised, and video", () => {
    expect(BUILT_IN.map((t) => t.name)).toEqual(["Website", "Mobile app", "Web application", "Software", "UI/UX design", "Graphic design", "Logo design", "Branding", "Digital marketing", "Content creation", "AI or machine learning", "Data analytics", "Consulting", "E-commerce", "Video and photo", "Custom project"]);
  });
  it.each(BUILT_IN.map((t) => [t.id, t] as const))("%s is complete, and points only at things that exist", (id, t) => {
    expect(templateSchema.safeParse(t).error?.issues ?? []).toEqual([]);
    if (id === "custom") return;
    for (const part of [t.checks, t.deliverables, t.links, t.criteria, t.patterns]) expect(part.length).toBeGreaterThan(0);
    const refs = new Set<string>([...DECISION_IDS, ...t.checks.map((c) => c.id)]);
    for (const l of t.links) expect(refs.has(l.from) && refs.has(l.to) && l.from !== l.to, `${l.from} needs ${l.to}`).toBe(true);
    for (const c of t.criteria) expect(refs.has(c.for), c.for).toBe(true);
    for (const c of t.checks) {
      expect(c.question.hi && c.question.kn, c.id).toBeTruthy();
      expect(c.question.hi).toMatch(/\p{Script=Devanagari}/u);
      expect(c.question.kn).toMatch(/\p{Script=Kannada}/u);
    }
  });
  it("give valid results for every example and language, without a circle", () => {
    for (const t of BUILT_IN) {
      // Also with every question switched on.
      const full = { ...t, checks: t.checks.map((c) => ({ ...c, on: true })) };
      for (const text of ["hello", ...EXAMPLES.map((e) => e.text)]) for (const language of ["en", "hi", "kn"] as const) {
        const r = make(text, full, language);
        expect(r.dependencies.circles, t.id).toEqual([]);
        expect(new Set(r.points.map((p) => P.keyOf(p.original))).size).toBe(r.points.length);
        expect(new Set(r.risks.map((x) => x.id)).size).toBe(r.risks.length);
      }
    }
  });
  it("have no circle when every decision is on the table", () => {
    for (const t of BUILT_IN) {
      const all = { ...t, skip: [], checks: t.checks.map((c) => ({ ...c, on: true })) };
      const base = make("hello", all).points;
      const extra = DECISION_IDS.filter((d) => !base.some((p) => p.id === d)).map((d) => ({ ...base[0], id: d, decision: d, extra: undefined, original: { ...base[0].original, id: d, decision: d, extra: undefined } }));
      const d = analyseDependencies({ points: [...base, ...extra], deliverables: [], delivery: { units: [] } as never, category: t.base, edits: { ...NO_EDITS, template: t.links } });
      expect(d.circles, t.id).toEqual([]);
    }
  });
});

describe("a decision of the project type", () => {
  it("is Missing when nobody mentions it, with its own question, reason and risk", () => {
    const { get, risks, points } = make("Logo for my cafe", of("logo"));
    expect(get("t-name")).toMatchObject({ status: "missing", quote: null, question: expect.stringContaining("What exactly should the logo say?") });
    expect(risks.find((r) => r.pointId === "t-name")).toMatchObject({ severity: "high", title: "We don't have the exact name for the logo" });
    expect(buildQuestions(points, "en").find((q) => q.point.id === "t-name")).toMatchObject({ level: "critical", why: "A wrong letter means doing the whole logo again." });
  });
  it("is only Unclear when the client uses a word about it. A word is a lead, never an answer", () => {
    const { get } = make("I need an app for my gym. We have an iPhone.", of("mobile"));
    expect(get("t-platforms")).toMatchObject({ status: "unclear", value: "" });
    expect(get("t-platforms").quote!.text).toContain("iPhone");
    for (const t of BUILT_IN) for (const c of t.checks) for (const w of c.words) {
      const p = make(`Something about ${w} please`, { ...t, checks: [{ ...c, on: true }] }).points.find((x) => x.id === c.id);
      if (p) expect(p.status, `${t.id} ${w}`).toBe("unclear");
    }
  });
  it("isn't asked twice if the client already talked about it", () => {
    const { points } = make("Online store for shirts. Customers should pay online by card and UPI.", of("ecommerce"));
    expect(points.some((p) => p.id === "t-pay")).toBe(false);
    expect(points.find((p) => p.decision === "features")!.status).toBe("confirmed");
  });
  it("is asked in the client's language", () => {
    expect(make("hello", of("ai"), "hi").get("t-task").question).toMatch(/\p{Script=Devanagari}/u);
    expect(make("hello", of("ai"), "kn").get("t-task").question).toMatch(/\p{Script=Kannada}/u);
  });
  it("brings its own criterion, which is only proposed", () => {
    const { delivery } = make("Logo for my cafe", of("logo"), "en", settleAll);
    const c = delivery.units.find((u) => u.pointId === "t-name")!.criteria;
    expect(c.map((x) => [x.text, x.standing])).toEqual([["The name on the logo is letter for letter what the client wrote.", "proposed"]]);
    expect(approvalText(delivery)).toContain("letter for letter");
  });
  it("brings its own links", () => {
    const { dependencies } = make("Logo for my cafe", of("logo"));
    expect(dependencies.edges.find((e) => e.from === "t-concepts" && e.to === "t-name")).toMatchObject({ by: "usual", blocks: true, why: "You need the name before you can draw." });
    expect(dependencies.nodes.find((n) => n.key === "t-concepts")!.blockedBy).toContain("t-name");
  });
  it("counts in the score", () => {
    const score = (edit?: typeof settleAll) => { const r = make("Logo for my cafe", of("logo"), "en", edit); return measure({ ...r, scope: NO_SCOPE, changes: [] }).score; };
    expect(score(settleAll)).toBeGreaterThan(score());
  });
  it("keeps the user's answer when messages are added", () => {
    const before = make("Logo for my cafe", of("logo"), "en", settleAll).points;
    const fresh = make(["Logo for my cafe", "Our name is Café Luna"], of("logo")).analysis.points;
    const merged = P.mergeEdits(before, fresh);
    expect(merged.filter((p) => p.id === "t-name")).toHaveLength(1);
    expect(merged.find((p) => p.id === "t-name")).toMatchObject({ status: "confirmed", value: "Settled on the phone" });
  });
  it("leaves out standard questions that make no sense, and renames others", () => {
    const ids = make("We need advice", of("consulting")).points.map((p) => p.id);
    expect(ids).not.toContain("images");
    expect(ids).not.toContain("style");
    expect(make("Design our app screens", of("ui-ux")).points.find((p) => p.id === "pages")).toMatchObject({ field: "Screens to design", question: expect.stringContaining("phone, laptop or both") });
  });
});

describe("warning signs", () => {
  const signs = (text: string, id: string) => make(text, of(id)).risks.filter((r) => r.id.includes("sign:"));
  it("are found with the client's own words", () => {
    expect(signs("Marketing for my shop. I want guaranteed leads.", "marketing")[0]).toMatchObject({ severity: "high", title: "The client expects a guaranteed result", evidence: [{ text: expect.stringContaining("guaranteed"), messageId: "m1" }] });
    expect(signs("Online store like Amazon", "ecommerce").map((r) => r.title)).toContain("The client compares it with a very large product");
    expect(signs("AI model that is 100% accurate", "ai").map((r) => r.title)).toContain("The client expects it to be always right");
  });
  it("stay quiet without such words, or if the client says no to it", () => {
    expect(signs("Marketing for my shop", "marketing")).toEqual([]);
    expect(signs("We don't need guaranteed leads", "marketing")).toEqual([]);
  });
});

describe("finding words", () => {
  it("needs whole words, takes a plural, and gives the real place", () => {
    expect(mention("We sell cardigans", ["card"])).toBeNull();
    const t = "Hello there. We take cards, not cheques.";
    const m = mention(t, ["card"])!;
    expect(t.slice(m.start, m.end)).toBe(m.text);
    expect(m.word).toBe("cards");
    expect(mention("anything", [])).toBeNull();
    expect(mention("a (b) c", ["(b"])).not.toBeUndefined();
  });
});

describe("detect", () => {
  it.each([
    ["Need an online store for our clothing brand. We'll provide the logo", "ecommerce"], ["A website for my bakery", "website"], ["An app for my gym", "mobile"], ["A web app for our clinic", "web-app"],
    ["Billing software for my shop", "software"], ["UI/UX design for our product", "ui-ux"], ["A poster for our school", "graphic"], ["Looking for a logo for my cafe", "logo"], ["Branding for our company", "branding"],
    ["Google ads for my shop", "marketing"], ["Five articles about health", "content"], ["A chatbot for our support team", "ai"], ["A sales dashboard in Power BI", "data"], ["Consulting for our factory", "consulting"], ["A promo video", "video"], ["Please help", "custom"],
  ])("%s", (text, id) => { expect(detectTemplate(text, BUILT_IN).id).toBe(id); });
  it("lets the user's own words win", () => {
    const mine = { ...copyOf(of("graphic"), "mine-1", "Wedding cards"), detect: ["wedding card"] };
    expect(detectTemplate("I need a website and a wedding card", [...BUILT_IN, mine]).id).toBe("mine-1");
  });
});

describe("the user's own templates", () => {
  const mine = { ...of("logo"), name: "My logo way" };
  it("take the place of a built-in one, and can be reset", () => {
    const store = put([], mine);
    expect(merged(BUILT_IN, store).find((t) => t.id === "logo")!.name).toBe("My logo way");
    expect(merged(BUILT_IN, store)).toHaveLength(BUILT_IN.length);
    expect(merged(BUILT_IN, drop(store, "logo")).find((t) => t.id === "logo")!.name).toBe("Logo design");
  });
  it("survive saving, and a broken save doesn't break the app", () => {
    expect(readStore(JSON.stringify([mine, { id: "x" }, 5]))).toEqual([mine]);
    expect([readStore(null), readStore("{"), readStore("{}")]).toEqual([[], [], []]);
  });
  it("can be shared as a file, and never replace yours", () => {
    expect(readFile(JSON.stringify(mine), "own-1")).toEqual({ ...mine, id: "own-1" });
    expect([readFile("no", "x"), readFile("{}", "x"), readFile(JSON.stringify({ ...mine, checks: [{ id: "features" }] }), "x")]).toEqual([null, null, null]);
  });
  it("a copy doesn't change the first one", () => {
    const copy = copyOf(of("logo"), "own-2");
    copy.checks[0].field = "Changed";
    expect(of("logo").checks[0].field).toBe("Exact name on the logo");
  });
  it("work with one question in any language", () => {
    const own: Template = { ...of("custom"), id: "own-3", checks: [{ ...of("logo").checks[0], id: "t-own-1", question: { en: "Ask this?" } }] };
    expect(make("hello", own, "kn").get("t-own-1").question).toBe("Ask this?");
  });
});
