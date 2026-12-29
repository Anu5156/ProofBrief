import { buildQuestions, pick } from "../lib/questions";
import { describe, expect, it } from "vitest";
import { buildAnalysis } from "../lib/engine/analyze";
import { EXAMPLE_REQUEST } from "../lib/example";
import * as P from "../lib/points";
import { analysisSchema, quotesMatch, requestSchema } from "../lib/schema";
import { briefText, buildBrief, SECTION_IDS } from "../lib/brief";
const textOf = (points: P.EditablePoint[]) =>
  briefText(buildBrief({ title: "T", projectId: "PB-1", category: "website", points, deliverables: [], messages: [], overview: null, order: SECTION_IDS }));

const ONE = [{ id: "m1", text: EXAMPLE_REQUEST }];
const run = (messages = ONE) => buildAnalysis({ messages, category: "auto", type: "", language: "auto" }, null).points;
const points = () => run().map(P.toEditable);
const get = (id: string) => points().find((p) => p.id === id)!;

describe("contract", () => {
  it("rejects a confirmed point with no quote", () => {
    expect(analysisSchema.safeParse({ mode: "full", rejected: [], points: [{ ...get("budget").original, quote: null }] }).success).toBe(false);
  });
  it("catches a quote the client never wrote, or one from another message", () => {
    const p = get("budget").original;
    expect(quotesMatch(ONE, [p])).toBe(true);
    expect(quotesMatch(ONE, [{ ...p, quote: { ...p.quote!, text: "in two weeks" } }])).toBe(false);
    expect(quotesMatch(ONE, [{ ...p, quote: { ...p.quote!, messageId: "m2" } }])).toBe(false);
  });
  it("limits messages, total length and repeated ids", () => {
    const ok = (messages: { id: string; text: string }[]) => requestSchema.safeParse({ messages, category: "auto", type: "", language: "auto" }).success;
    expect(ok(ONE)).toBe(true);
    expect(ok([])).toBe(false);
    expect(ok([...ONE, ...ONE])).toBe(false);
    expect(ok([{ id: "a", text: "x".repeat(5001) }])).toBe(false);
    expect(ok(Array.from({ length: 7 }, (_, i) => ({ id: `${i}`, text: "x".repeat(5000) })))).toBe(false);
  });
});

describe("output", () => {
  it("writes open points as To be confirmed", () => {
    const text = textOf(points());
    expect(text).toContain("Budget: ₹15,000");
    expect(text).toContain("Deadline: To be confirmed");
    expect(text).not.toContain("ASAP");
  });
  it("picks five questions, most important first", () => {
    expect(pick(buildQuestions(points(), "en"), {}).map((q) => q.point.id)).toEqual(["features", "deadline", "text", "done", "style"]);
  });
  it("splits a message without losing a character", () => {
    const text = "  Hi!\n\n\tI need a modern website  ASAP 👋🏽\n";
    const s = P.segments({ id: "m1", text }, run([{ id: "m1", text }]).map(P.toEditable));
    expect(s.map((x) => x.text).join("")).toBe(text);
    expect(s.filter((x) => x.pointId).length).toBe(3);
  });
});

describe("keeping the user's edits when messages change", () => {
  const TWO = [...ONE, { id: "m2", text: "The text will be written by me. Launch on 5 February." }];
  it("keeps typed answers and edited questions, and takes new facts", () => {
    const before = points().map((p) =>
      p.id === "style" ? P.relabel(p, { to: "confirmed", origin: "reported", value: "Dark green", note: "Phone call" }) : p.id === "done" ? { ...p, question: "Who signs off?" } : p);
    const after = P.mergeEdits(before, run(TWO));
    const by = (id: string) => after.find((p) => p.id === id)!;
    expect(by("style")).toMatchObject({ value: "Dark green", origin: "reported", note: "Phone call", status: "confirmed" });
    expect(by("done").question).toBe("Who signs off?");
    expect(by("deadline")).toMatchObject({ status: "confirmed", value: "5 February", origin: "client" });
  });
  it("keeps ticks, renamed and removed checklist items", () => {
    const list = P.deliverablesOf(run());
    expect(list.map((d) => d.label)).toEqual(["Home page", "Menu page", "Contact page"]);
    const edited = [{ ...list[0], done: true, label: "Home" }, list[2], { id: "user-1", label: "Logo", done: false, pointId: null }];
    expect(P.mergeDeliverables(edited, run(), run(TWO)).map((d) => [d.label, d.done])).toEqual([["Home", true], ["Contact page", false], ["Logo", false]]);
  });
  it("knows which points lose their proof with a message", () => {
    const all = run(TWO).map(P.toEditable);
    expect(P.provenBy(all, "m2").map((p) => p.id)).toEqual(["deadline"]);
  });
});
