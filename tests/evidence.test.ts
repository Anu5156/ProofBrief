import { describe, expect, it } from "vitest";
import { confidence } from "../lib/confidence";
import { buildAnalysis } from "../lib/engine/analyze";
import type { Candidate } from "../lib/engine/types";
import { EXAMPLE_REQUEST } from "../lib/example";
import { briefJson, briefSchema } from "../lib/export";
import { compare, describeChange, firstLabels } from "../lib/history";
import * as P from "../lib/points";
import { newMessage } from "../lib/project";
import { analysisSchema, pointSchema } from "../lib/schema";
import { buildDelivery, NO_WORK } from "../lib/delivery";
import { briefText, buildBrief, SECTION_IDS } from "../lib/brief";
const textOf = (points: P.EditablePoint[]) =>
  briefText(buildBrief({ title: "T", projectId: "PB-1", category: "website", points, deliverables: [], messages: [], overview: null, order: SECTION_IDS }));

const c = (x: Partial<Candidate>): Candidate => ({
  message: 0, decision: "features", field: "", value: "", quote: "", clear: true, reason: "", question: "", deliverables: [], ...x,
});
const run = (text: string | string[], ai: Candidate[] | null = null) =>
  buildAnalysis({ messages: [text].flat().map((t, i) => ({ id: `m${i + 1}`, text: t })), category: "auto", type: "", language: "auto" }, ai && { candidates: ai, complete: true });
const get = (id: string, a = run(EXAMPLE_REQUEST)) => P.toEditable(a.points.find((p) => p.id === id)!);

describe("proof checks", () => {
  it("stores the exact words, the message and the position", () => {
    const q = get("budget").quote!;
    expect(q).toMatchObject({ messageId: "m1", text: "Budget is ₹15,000" });
    expect(EXAMPLE_REQUEST.slice(q.start, q.end)).toBe(q.text);
  });
  it("records which check failed", () => {
    expect(get("budget").checks).toEqual({ found: true, supported: true, definite: true });
    expect(get("style").checks).toEqual({ found: true, supported: null, definite: false });
    expect(get("hosting").checks).toBeNull();
  });
  it("keeps an AI guess apart from the facts", () => {
    const p = get("features", run(EXAMPLE_REQUEST, [c({ field: "Online payment", value: "Online payment", quote: "people should be able to order cakes" })]));
    expect(p).toMatchObject({ status: "unclear", value: "", inferred: "Online payment", checks: { supported: false } });
    expect(textOf([p])).not.toContain("payment");
  });
  it("records a guess even if the AI itself had doubts", () => {
    const p = get("deadline", run("Site before summer", [c({ decision: "deadline", value: "1 May", quote: "before summer", clear: false, reason: "No date." })]));
    expect(p).toMatchObject({ status: "unclear", inferred: "1 May" });
  });
  it("the contract itself refuses a confirmed guess", () => {
    const p = get("budget").original;
    expect(pointSchema.safeParse({ ...p, inferred: "₹50,000" }).success).toBe(false);
    expect(pointSchema.safeParse({ ...p, checks: { found: true, supported: false, definite: null } }).success).toBe(false);
  });
  it("never confirms a value with a word the client didn't write, whatever the AI claims", () => {
    const text = "I need a site with a contact form. Budget is ₹9,000. By 5 May.";
    const quotes = ["a contact form", "Budget is ₹9,000", "By 5 May", "I need a site"];
    const values = ["Contact form with maps", "₹90,000", "15 May", "Site with blog", "Secure contact form", "Contact"];
    for (const decision of ["features", "budget", "deadline", "project", "quality", "payment"] as const)
      for (const quote of quotes) for (const value of values) {
        const a = run(text, [c({ decision, quote, value, field: value })]);
        expect(analysisSchema.safeParse(a).success).toBe(true);
        for (const p of a.points.filter((x) => x.status === "confirmed")) {
          expect(p.value).not.toMatch(/maps|90,000|15 May|blog|secure/i);
        }
      }
  });
});

describe("confidence is a diagnostic, not proof", () => {
  it("comes from countable facts", () => {
    const text = "Site with a contact form. Budget is ₹9,000";
    expect(confidence(get("budget", run(text)))?.level).toBe("Medium");
    expect(confidence(get("budget", run(text, [c({ decision: "budget", value: "₹9,000", quote: "Budget is ₹9,000" })])))?.level).toBe("High");
    expect(confidence(get("budget", run(["Site, budget ₹9,000", "Budget is ₹8,000"])))?.level).toBe("Low");
    expect(confidence(get("hosting"))).toBeNull();
  });
  it("can be high for something unclear", () => {
    const p = get("deadline", run("Site ASAP", [c({ decision: "deadline", quote: "ASAP", clear: false })]));
    expect([p.status, confidence(p)?.level]).toEqual(["unclear", "High"]);
  });
});

describe("changing a label", () => {
  it("needs a reason every time", () => {
    const p = get("deadline");
    expect(P.relabel(p, { to: "missing", note: "  " })).toBe(p);
    expect(P.relabel(p, { to: "confirmed", origin: "reported", value: "15 January", note: "" })).toBe(p);
    expect(P.relabel(p, { to: "confirmed", origin: "reported", value: " ", note: "call" })).toBe(p);
  });
  it("keeps the original evidence", () => {
    const p = P.relabel(get("deadline"), { to: "confirmed", origin: "reported", value: "15 January", note: "Call" });
    expect(p).toMatchObject({ status: "confirmed", origin: "reported", quote: { text: "ASAP" }, original: { status: "unclear", quote: { text: "ASAP" } } });
    expect(P.relabel(p, { to: "original" })).toEqual(get("deadline"));
  });
  it("can't read a quote differently when there is no quote", () => {
    const p = get("hosting");
    expect(P.relabel(p, { to: "confirmed", origin: "judged", value: "Yes", note: "obvious" })).toBe(p);
    expect(P.allowedStatuses(p)).not.toContain("unclear");
  });
  it("keeps a suggestion open", () => {
    const p = P.relabel(get("deadline"), { to: "proposal", value: "15 January" });
    expect(p).toMatchObject({ status: "unclear", value: "", proposal: "15 January" });
    expect(textOf([p])).toContain("Deadline: To be confirmed\n");
    expect(textOf([p])).toMatch(/ASSUMPTIONS\nDeadline: 15 January \(not agreed yet\)/);
  });
});

describe("editing the brief", () => {
  it.each(["₹15,000", "15k", "₹ 15000"])("accepts the same amount written as %s", (v) => {
    expect(P.editValue(get("budget"), v)).toMatchObject({ status: "confirmed", origin: "client", value: v });
  });
  it.each(["₹18,000", "₹15,000 plus tax", "About ₹20k"])("turns %s into our suggestion", (v) => {
    expect(P.editValue(get("budget"), v)).toMatchObject({ status: "unclear", value: "", proposal: v });
  });
  it("won't let a page disappear quietly, or a 'no' flip", () => {
    expect(P.editValue(get("pages"), "Home and menu pages").proposal).toBe("Home and menu pages");
    const blog = get("features", run("Website please. I don't need a blog"));
    expect(blog.value).toBe("No blog");
    expect(P.editValue(blog, "Blog").status).toBe("unclear");
  });
  it("does nothing when nothing changed", () => {
    for (const id of ["budget", "deadline", "hosting"]) {
      const p = get(id);
      expect(P.editValue(p, p.value)).toBe(p);
    }
  });
});

describe("suggestions and new messages", () => {
  const THEN = [EXAMPLE_REQUEST, "Yes, 20 January works"];
  it("gives way when the client answers", () => {
    const before = [P.relabel(get("deadline"), { to: "proposal", value: "15 January" })];
    const after = P.mergeEdits(before, run(THEN).points).find((p) => p.id === "deadline")!;
    expect(after).toMatchObject({ status: "confirmed", value: "20 January", origin: "client", proposal: "" });
  });
  it("stays while the client hasn't", () => {
    const before = [P.relabel(get("style"), { to: "proposal", value: "Dark green" })];
    expect(P.mergeEdits(before, run(THEN).points).find((p) => p.id === "style")).toMatchObject({ status: "unclear", proposal: "Dark green" });
  });
  it("asks about it in the client's language, but never replaces the user's own question", () => {
    expect(P.relabel(get("style"), { to: "proposal", value: "X" }, "kn").question).toMatch(/\p{Script=Kannada}/u);
    const mine = { ...get("style"), question: "My question?" };
    expect(P.relabel(mine, { to: "proposal", value: "X" }).question).toBe("My question?");
  });
});

describe("evidence history", () => {
  const at = "2026-12-29T12:00";
  it("starts with a label and proof for every point", () => {
    const points = run(EXAMPLE_REQUEST).points;
    const e = firstLabels(points, at);
    expect(e).toHaveLength(points.length);
    expect(e.find((x) => x.point === "budget")!.text).toContain("Proof: “Budget is ₹15,000”.");
  });
  it("describes each kind of change, with its reason", () => {
    const p = get("deadline");
    const told = P.relabel(p, { to: "confirmed", origin: "reported", value: "15 January", note: "Phone call" });
    expect(describeChange(p, told)).toBe("Deadline: Unclear to Confirmed as “15 January”. Reported by you. Reason: Phone call");
    expect(describeChange(p, P.relabel(p, { to: "missing", note: "Meant for another job" }))).toBe("Deadline: Unclear to Missing. Reason: Meant for another job");
    expect(describeChange(p, p)).toBeNull();
  });
  it("writes down proof that was lost", () => {
    const two = run([EXAMPLE_REQUEST, "By 20 January. Add a blog"]).points;
    const e = compare(two, run(EXAMPLE_REQUEST).points, "Removed message 2 (chat).", at).map((x) => x.text);
    expect(e[0]).toBe("Removed message 2 (chat).");
    expect(e.join("\n")).toMatch(/Deadline: Confirmed to Unclear.*Earlier proof: “20 January”/);
    expect(e.join("\n")).toContain("Blog: no longer in the messages. Earlier proof: “blog”.");
  });
});

it("changing who does a task is a new fact, not new wording", () => {
  const p = get("images");
  expect(p.value).toBe("Client provides the photos");
  expect(P.editValue(p, "Builder provides the photos")).toMatchObject({ status: "unclear", proposal: "Builder provides the photos" });
});

describe("JSON export", () => {
  it("shows who stands behind each detail, and keeps the first label and proof", () => {
    const messages = [newMessage("Site with a home page. Budget is ₹9,000. ASAP")];
    const points = buildAnalysis({ messages, category: "auto", type: "", language: "auto" }, null).points.map(P.toEditable)
      .map((p) => (p.id === "deadline" ? P.relabel(p, { to: "confirmed", origin: "reported", value: "5 May", note: "Call" }) : p));
    const json = briefJson({ id: "PB-1", title: "T", category: "Website", type: "" }, messages, points, P.deliverablesOf(points), [], buildBrief({ title: "T", projectId: "PB-1", category: "website", points, deliverables: P.deliverablesOf(points), messages, overview: null, order: SECTION_IDS }), buildDelivery({ points, deliverables: P.deliverablesOf(points), category: "website", work: NO_WORK }));
    expect(briefSchema.safeParse(JSON.parse(JSON.stringify(json))).success).toBe(true);
    const by = (n: string) => json.requirements.find((r) => r.name === n)!;
    expect(by("Budget")).toMatchObject({ value: "₹9,000", confirmedBy: "client", proof: [{ message: 1, words: "Budget is ₹9,000" }] });
    expect(by("Deadline")).toMatchObject({ confirmedBy: "reported", note: "Call", firstLabel: "unclear", proof: [{ words: "ASAP" }] });
    expect(json.deliverables).toEqual([{ name: "Home page", done: false, agreed: true }]);
  });
});
