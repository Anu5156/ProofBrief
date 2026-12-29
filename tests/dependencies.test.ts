import { describe, expect, it } from "vitest";
import { buildDelivery, NO_WORK } from "../lib/delivery";
import { addEdge, analyseDependencies, findCircles, NO_EDITS, putBackEdge, removeEdge, setReady, type Edge, type Edits } from "../lib/dependencies";
import { buildAnalysis } from "../lib/engine/analyze";
import { IMPACT } from "../lib/engine/impact";
import { EXAMPLES } from "../lib/example";
import { buildGraph, giveIds } from "../lib/graph";
import * as P from "../lib/points";
import { CATEGORY_IDS, newMessage, type Category } from "../lib/project";
import { buildQuestions } from "../lib/questions";
import { findChanges, NO_SCOPE, snapshot } from "../lib/scope";

const SHOP = "Website for my shop with a home page and a contact form. Budget is ₹15,000. Launch by 5 March 2027. We'll send the photos.";
function make(text = SHOP, category: Category = "website", edits: Edits = NO_EDITS, edit = (p: P.EditablePoint) => p) {
  const messages = [{ ...newMessage(text, "chat", "2026-12-29T10:00"), id: "m1" }];
  const points = buildAnalysis({ messages, category, type: "", language: "en" }, null).points.map(P.toEditable).map(edit);
  const deliverables = P.deliverablesOf(points.filter((p) => p.status === "confirmed" && !p.removed));
  const delivery = buildDelivery({ points, deliverables, category, work: NO_WORK });
  const d = analyseDependencies({ points, deliverables, delivery, category, edits });
  const node = (id: string) => d.nodes.find((n) => n.point.decision === id)!;
  const names = (keys: Iterable<string>) => [...keys].map((k) => d.nodes.find((n) => n.key === k)!.point.decision);
  return { messages, points, deliverables, delivery, d, node, names };
}
const link = (from: string, to: string): Edge => ({ id: `${from}>${to}`, from, to, kind: "technical", why: "", blocks: true, by: "you" });

describe("the usual links", () => {
  it("never make a circle, in any kind of project", () => {
    for (const category of CATEGORY_IDS) for (const text of [SHOP, "hello", ...EXAMPLES.map((e) => e.text)]) {
      const { d } = make(text, category);
      expect(d.circles).toEqual([]);
      for (const n of d.nodes) expect(n.allUp.has(n.key)).toBe(false);
    }
  });
  it("hold everything the question order already used", () => {
    for (const [id, i] of Object.entries(IMPACT)) for (const to of i.after ?? []) {
      const every = make("hello", "website").points[0];
      const two = [id, to].map((x) => ({ ...every, id: x, decision: x as never, original: { ...every.original, id: x, decision: x as never, quote: null } }));
      const d = analyseDependencies({ points: two, deliverables: [], delivery: { units: [], checks: [] } as never, category: "website" });
      expect(d.edges.find((e) => e.from === id && e.to === to)?.blocks, `${id} needs ${to}`).toBe(true);
    }
  });
  it("cover technical, content, approval and delivery links, each with a reason", () => {
    const { d } = make();
    expect(new Set(d.edges.map((e) => e.kind))).toEqual(new Set(["basis", "technical", "content", "approval", "delivery"]));
    expect(d.edges.every((e) => e.why.length > 5)).toBe(true);
  });
  it("tie a feature to the named service that carries it", () => {
    const { d, node } = make("Website for my shop. Customers must pay online. Connect it with Razorpay.");
    const e = d.edges.find((x) => x.by === "words")!;
    expect(d.nodes.find((n) => n.key === e.to)!.point.value).toMatch(/Razorpay/);
    expect(e).toMatchObject({ kind: "service", blocks: true });
    expect(d.circles).toEqual([]);
    expect(node("integrations").needs.map((n) => n.text)).toEqual(["Access to the client's Razorpay account"]);
  });
  it("leave out what the client doesn't want", () => {
    const { d } = make("Website for my shop with a home page and a contact form. No blog.");
    expect(d.nodes.some((n) => /blog/i.test(n.point.value))).toBe(false);
  });
});

describe("blocked and waiting", () => {
  it("finds what an open decision holds up, near and far", () => {
    const { node, names } = make("I need something for my shop");
    const open = make(SHOP, "website", NO_EDITS, (p) => (p.decision === "features" ? { ...p, status: "unclear" } : p));
    const features = open.node("features");
    expect(open.names(features.blocks)).toEqual(expect.arrayContaining(["done"]));
    expect(open.names(open.node("done").blockedBy)).toContain("features");
    expect(open.node("project").blocks).toEqual([]);
    expect(names(node("deadline").blockedBy)).toEqual([]);
  });
  it("lists what must be ready, and remembers a tick", () => {
    const need = make().node("images").needs[0];
    expect(need).toMatchObject({ text: "The photos from the client", kind: "content", ready: false });
    expect(make(SHOP, "website", setReady(NO_EDITS, need.id, true)).node("images").needs[0].ready).toBe(true);
    expect(setReady(setReady(NO_EDITS, "a", true), "a", false).ready).toEqual([]);
  });
});

describe("impact", () => {
  it("counts direct and further links, deliverables and criteria", () => {
    const { node, d } = make();
    const project = node("project");
    expect(project.impact).toBe("high");
    expect(project.allDown.size).toBeGreaterThan(project.down.length);
    expect(project.deliverables.length).toBeGreaterThan(0);
    expect(node("deadline")).toMatchObject({ impact: "none", down: [] });
    for (const n of d.nodes) for (const [k] of n.allDown) expect(d.nodes.find((x) => x.key === k)!.allUp.has(n.key)).toBe(true);
  });
  it("reaches the change report", () => {
    const a = make();
    const from = a.node("budget").key;
    const to = a.node("images").key;
    const b = make(SHOP, "website", addEdge(NO_EDITS, { from: to, to: from, kind: "content", why: "We buy photos if the budget allows" }));
    const v = { ...snapshot(a), number: 1, at: "", note: "", known: [], changes: [] };
    const points = a.points.map((p) => (p.decision === "budget" ? { ...p, value: "₹20,000", status: "confirmed" as const, origin: "reported" as const, note: "Call" } : p));
    const reach = (k: string) => [...b.d.nodes.find((n) => n.key === k)!.allDown.keys()];
    expect(findChanges(v, { ...a, points, reach }).find((c) => c.key === from)!.touches).toContain(to);
  });
});

describe("order", () => {
  it("never puts a decision before one it needs, and holds every open one", () => {
    for (const category of CATEGORY_IDS) for (const e of EXAMPLES) {
      const { d, points } = make(e.text, category);
      expect(d.order).toHaveLength(points.filter((p) => p.status !== "confirmed").length);
      const place = new Map(d.order.map((s, i) => [s.key, i]));
      for (const x of d.edges) if (x.blocks && place.has(x.from) && place.has(x.to)) expect(place.get(x.to)!).toBeLessThan(place.get(x.from)!);
    }
  });
});

describe("the user's own links", () => {
  const keys = () => ({ budget: make().node("budget").key, pages: make().node("pages").key });
  it("can be added, removed and put back", () => {
    const { budget, pages } = keys();
    const added = addEdge(NO_EDITS, { from: pages, to: budget, kind: "basis", why: "Pages depend on money" });
    const e = make(SHOP, "website", added).d.edges.find((x) => x.id === `${pages}>${budget}`)!;
    expect(e).toMatchObject({ by: "you", blocks: true });
    expect(make(SHOP, "website", removeEdge(added, e)).d.edges.some((x) => x.id === e.id)).toBe(false);
    const usual = make().d.edges[0];
    const gone = removeEdge(NO_EDITS, usual);
    expect(make(SHOP, "website", gone).d.edges.some((x) => x.id === usual.id)).toBe(false);
    expect(make(SHOP, "website", putBackEdge(gone, usual.id)).d.edges.some((x) => x.id === usual.id)).toBe(true);
    expect(addEdge(NO_EDITS, { from: pages, to: pages, kind: "basis", why: "x" })).toEqual(NO_EDITS);
  });
  it("ignore a requirement that is gone", () => {
    expect(make(SHOP, "website", addEdge(NO_EDITS, { from: "gone", to: keys().pages, kind: "basis", why: "x" })).d.circles).toEqual([]);
  });
  it("can make a circle, which is found and never hangs the app", () => {
    const { points, deliverables, delivery, messages } = make("I need something for my shop");
    const all = points.map((p) => P.keyOf(p.original));
    const [a, b, c] = ["features", "project", "done"].map((id) => all[points.findIndex((p) => p.decision === id)]);
    const edits = addEdge(NO_EDITS, { from: b, to: c, kind: "approval", why: "x" });
    const { d } = make("I need something for my shop", "website", edits);
    expect(d.circles.length).toBeGreaterThan(0);
    expect(new Set(d.circles[0])).toEqual(new Set([a, b, c]));
    expect(d.order).toHaveLength(points.filter((p) => p.status !== "confirmed").length);
    expect(buildQuestions(points, "en", d.edges).length).toBeGreaterThan(0);
    const g = buildGraph({ points, messages, deliverables, delivery, rounds: [], scope: NO_SCOPE, changes: [], history: [], ids: giveIds({}, points), edges: d.edges });
    expect(g.problems.filter((p) => p.level === "broken").map((p) => p.text).join()).toContain("These wait for each other");
  });
  it("finds each circle once", () => {
    expect(findCircles([link("a", "b"), link("b", "a"), link("c", "a"), link("b", "c")])).toEqual([["a", "b"], ["a", "b", "c"]]);
    expect(findCircles([link("a", "b"), link("b", "c"), link("a", "c")])).toEqual([]);
  });
});
