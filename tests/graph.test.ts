import { describe, expect, it } from "vitest";
import { buildDelivery, NO_WORK } from "../lib/delivery";
import { buildAnalysis } from "../lib/engine/analyze";
import { EXAMPLES } from "../lib/example";
import { buildGraph, COLUMNS, giveIds, graphCsv, graphText, pickTraces, summary, traceRows, type GraphInput } from "../lib/graph";
import { firstLabels } from "../lib/history";
import * as P from "../lib/points";
import { newMessage, type Category, type Message } from "../lib/project";
import { findChanges, NO_SCOPE, snapshot } from "../lib/scope";

const at = (i: number) => `2026-12-29T1${i}:00`;
const TEXT = "Website for my shop with a home page and a contact form, need it ASAP. Budget is ₹15,000. Must follow our brand rules.";
function make(texts: string[] = [TEXT], category: Category = "website", edit = (p: P.EditablePoint) => p, over: Partial<GraphInput> = {}): GraphInput {
  const messages = texts.map((t, i) => newMessage(t, "chat", at(i)));
  const fresh = buildAnalysis({ messages, category, type: "", language: "en" }, null).points;
  const points = fresh.map(P.toEditable).map(edit);
  const live = points.filter((p) => !p.removed);
  const deliverables = P.deliverablesOf(live.filter((p) => p.status === "confirmed"));
  return { points, messages, deliverables, delivery: buildDelivery({ points: live, deliverables, category, work: NO_WORK }), rounds: [], scope: NO_SCOPE, changes: [], history: firstLabels(fresh, at(0)), ids: giveIds({}, points), ...over };
}
const trace = (g: GraphInput, name: string) => buildGraph(g).traces.find((t) => t.name === name)!;
const kinds = (g: GraphInput, name: string) => trace(g, name).links.map((l) => l.kind);
const broken = (g: GraphInput) => buildGraph(g).problems.filter((p) => p.level === "broken").map((p) => p.text);

describe("numbers", () => {
  it("are unique, and never change or come back", () => {
    const a = make();
    const first = giveIds({}, a.points);
    expect(new Set(Object.values(first)).size).toBe(a.points.length);
    const fewer = giveIds(first, a.points.slice(3));
    expect(fewer).toBe(first);
    const extra = { ...a.points[0], original: { ...a.points[0].original, id: "added-9", decision: "features", quote: null } } as P.EditablePoint;
    expect(giveIds(first, [extra])["added-9"]).toBe(a.points.length + 1);
  });
  it("stay when a new message settles the point", () => {
    const before = make();
    const after = make([TEXT, "15 January 2027"], "website", (p) => p, {});
    const same = { ...after, messages: before.messages };
    expect(giveIds(before.ids, same.points.filter((p) => p.id === "deadline"))["deadline"]).toBe(before.ids["deadline"]);
  });
});

describe("links", () => {
  it("has no broken link in any example", () => {
    for (const e of EXAMPLES) expect(broken(make([e.text], e.category))).toEqual([]);
  });
  it("joins a requirement to its words, deliverables and criteria", () => {
    const g = make();
    expect(kinds(g, "Pages")).toEqual(["evidence", "deliverable", "criterion"]);
    expect(trace(g, "Pages").links[0]).toMatchObject({ text: "a home page", note: "message 1, chat", broken: false });
    expect(trace(g, "Pages").id).toMatch(/^REQ-\d{3}$/);
  });
  it("joins open points to their question, and sent questions to their round", () => {
    const g = make();
    const p = g.points.find((x) => x.id === "deadline")!;
    const sent = { at: at(1), known: [], items: [{ key: P.keyOf(p.original), pointId: p.id, decision: p.decision, status: p.status, field: p.field, text: p.question }] };
    expect(trace(g, "Deadline").links.find((l) => l.kind === "question")!.note).toBe("not sent yet");
    expect(trace({ ...g, rounds: [sent] }, "Deadline").links.filter((l) => l.kind === "question").map((l) => l.note)).toEqual(["sent in round 1"]);
  });
  it("joins dependencies in both directions", () => {
    const g = buildGraph(make());
    const by = (n: string) => g.traces.find((t) => t.name === n)!;
    expect(by("Photos").needs).toEqual([by("Pages").key]);
    expect(by("Pages").neededBy).toContain(by("Photos").key);
  });
  it("joins changes, approvals and what a change may affect", () => {
    const one = make();
    const v1 = { ...snapshot(one), number: 1, at: at(0), note: "Email from Asha", known: one.messages.map((m) => m.id), changes: [] };
    const two = make([TEXT, "Actually the budget is ₹20,000"]);
    const v = { ...v1, items: v1.items.map((i) => ({ ...i, key: two.points.find((p) => p.field === i.field) ? P.keyOf(two.points.find((p) => p.field === i.field)!.original) : i.key })) };
    const g = { ...two, scope: { ...NO_SCOPE, versions: [v] }, changes: findChanges(v, two) };
    expect(trace(g, "Budget")).toMatchObject({ affected: "changed" });
    expect(trace(g, "Budget").links.find((l) => l.kind === "approval")).toMatchObject({ text: "Scope version 1", note: "Email from Asha" });
    expect(trace(g, "Budget").links.find((l) => l.kind === "change")!.text).toContain("₹15,000");
    expect(pickTraces(buildGraph(g), "affected").map((t) => t.name)).toEqual(expect.arrayContaining(["Budget", "Pages", "Contact form"]));
  });
});

describe("finds what is wrong", () => {
  it("a quote that is not in the message any more", () => {
    const g = make();
    expect(broken({ ...g, messages: g.messages.map((m) => ({ ...m, text: m.text.replace("₹15,000", "₹99,000") })) })).toEqual(["The quote “Budget is ₹15,000” is not in message 1, chat."]);
  });
  it("a message that is gone", () => {
    const g = make();
    expect(broken({ ...g, messages: [newMessage("Hi there")] as Message[] })[0]).toContain("is not in a message that is gone");
  });
  it("a deliverable that says something else, or has no requirement", () => {
    const g = make();
    expect(broken({ ...g, deliverables: [{ ...g.deliverables[0], label: "Admin panel" }] })[0]).toContain("“Admin panel” no longer says what the client asked for");
    expect(broken({ ...g, deliverables: [{ id: "x|Old", label: "Old", done: false, pointId: "gone" }] })).toEqual(["The deliverable “Old” has no requirement."]);
  });
  it("an open requirement that nobody asks about", () => expect(broken(make([TEXT], "website", (p) => (p.id === "style" || p.id === "deadline" ? { ...p, question: " " } : p))).length).toBeGreaterThan(0));
  it("an approved item that the project no longer has", () => {
    const g = make();
    const v = { ...snapshot(g), number: 1, at: "", note: "x", known: [], changes: [] };
    const gone = { ...g, points: g.points.filter((p) => p.id !== "budget"), scope: { ...NO_SCOPE, versions: [v] } };
    expect(broken(gone)).toEqual(["Version 1 of the scope includes “Budget: ₹15,000”, but the project no longer has it."]);
  });
  it("orphans: confirmed without the client's words", () => {
    const g = make([TEXT], "website", (p) => (["text", "deadline"].includes(p.id) ? P.relabel(p, { to: "confirmed", origin: "reported", value: "Settled", note: "Call" }) : p));
    const orphans = pickTraces(buildGraph(g), "orphan");
    expect(orphans.map((t) => t.name).sort()).toEqual(["Deadline", "Text and content"]);
    expect(orphans.find((t) => t.name === "Text and content")!.orphan).toContain("never wrote this");
    expect(orphans.find((t) => t.name === "Deadline")!.orphan).toContain("don't prove this");
    expect(summary(buildGraph(g))).toMatchObject({ orphans: 2, broken: 0 });
  });
  it("gaps: no way to check, or built on something open", () => {
    const gaps = buildGraph(make()).problems.filter((p) => p.level === "gap").map((p) => p.text).join("\n");
    expect(gaps).toContain("Nobody can check when “Constraint” is finished.");
    const g = make(["Website for my shop. Customers can order cakes. It is done when orders work."]);
    expect(buildGraph(g).problems.some((p) => p.text.includes("depends on Order cakes"))).toBe(true);
  });
});

describe("the report", () => {
  it("has one row for each requirement, in every format", () => {
    const g = buildGraph(make());
    expect(traceRows(g)).toHaveLength(g.traces.length);
    expect(traceRows(g).every((r) => r.length === COLUMNS.length)).toBe(true);
    const text = graphText(g, "Shop");
    for (const t of g.traces) expect(text).toContain(`${t.id}  ${t.name}`);
  });
  it("never lets the client's text run as a formula in a spreadsheet", () => {
    const g = buildGraph(make([TEXT], "website", (p) => (p.id === "budget" ? { ...p, value: '=HYPERLINK("http://x","y")' } : p)));
    expect(graphCsv(g)).toContain(`"'=HYPERLINK(""http://x"",""y"")"`);
    expect(graphCsv(g).split("\r\n")[0]).toContain('"ID","Requirement"');
  });
});
