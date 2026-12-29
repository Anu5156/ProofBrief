import { describe, expect, it } from "vitest";
import { buildDelivery, agree, NO_WORK, type Work } from "../lib/delivery";
import { addEdge, analyseDependencies, NO_EDITS, setReady, type Edits } from "../lib/dependencies";
import { buildAnalysis } from "../lib/engine/analyze";
import { EXAMPLES } from "../lib/example";
import * as P from "../lib/points";
import { CATEGORY_IDS, type Category } from "../lib/project";
import { BANDS, LIMITS, measure, NO_MOVES, PART_IDS, PARTS, READINESS_NOTICE, readinessReport, record, type PartId } from "../lib/readiness";
import { findChanges, NO_SCOPE, reportText, snapshot, type Answer, type Version } from "../lib/scope";

type Options = { category?: Category; edits?: Edits; edit?: (p: P.EditablePoint) => P.EditablePoint; version?: Version; answers?: Record<string, Answer>; work?: Work };
function make(texts: string | string[], { category = "website", edits = NO_EDITS, edit = (p) => p, version, answers = {}, work = NO_WORK }: Options = {}) {
  const messages = [texts].flat().map((text, i) => ({ id: `m${i + 1}`, text, source: "chat" as const, receivedAt: `2026-12-29T1${i}:00` }));
  const points = buildAnalysis({ messages, category, type: "", language: "en" }, null).points.map(P.toEditable).map(edit);
  const live = points.filter((p) => !p.removed);
  const deliverables = P.deliverablesOf(live.filter((p) => p.status === "confirmed"));
  const delivery = buildDelivery({ points: live, deliverables, category, work });
  const dependencies = analyseDependencies({ points: live, deliverables, delivery, category, edits });
  const changes = version ? findChanges(version, { points, deliverables, delivery }) : [];
  const r = measure({ points, dependencies, delivery, scope: { ...NO_SCOPE, answers }, changes });
  return { messages, points, deliverables, delivery, changes, r, part: (id: PartId) => r.parts.find((p) => p.id === id)!.score };
}
const report = (id: string, value: string) => (p: P.EditablePoint) => (p.decision === id ? P.relabel(p, { to: "confirmed", origin: "reported", value, note: "Phone call" }) : p);
const SHOP = "Website for my shop with a home page and a contact form. Budget is ₹15,000. Launch by 5 March 2027. We'll send the photos.";
const NOISY = "Website for my shop. Budget is ₹15,000. The budget is ₹25,000.";

describe("the formula", () => {
  it("has shares that add up to 100", () => {
    expect(PART_IDS.reduce((n, id) => n + PARTS[id].share, 0)).toBe(100);
  });
  it("gives a deadline 100, 80, 40 or 0", () => {
    const at = (text: string, edit?: Options["edit"]) => make(text, { edit }).part("deadline");
    expect(at("Website for my shop. Launch by 5 March 2027.")).toBe(100);
    expect(at("Website for my shop", report("deadline", "15 January"))).toBe(80);
    expect(at("Website for my shop, need it ASAP")).toBe(40);
    expect(at("Website for my shop")).toBe(0);
  });
  it("counts critical decisions three times and optional ones once", () => {
    // Text (important) missing, photos (important) confirmed, hosting (optional) missing: 2 × 100 / 5.
    expect(make(SHOP).part("people")).toBe(40);
  });
  it("adds up: the average and everything taken off make 100, in every project", () => {
    for (const category of CATEGORY_IDS) for (const e of [...EXAMPLES.map((x) => x.text), NOISY, SHOP, "hello"]) {
      const { r } = make(e, { category });
      const costs = r.factors.reduce((n, f) => n + f.costs, 0);
      expect(Math.floor(100 - costs + 1e-6)).toBe(r.average);
      expect(r.parts.reduce((n, p) => n + p.share, 0)).toBeCloseTo(100);
      expect(r.score).toBeGreaterThanOrEqual(0);
      expect(r.score).toBeLessThanOrEqual(r.average);
      for (const p of r.parts) if (p.score !== null) expect(p.score >= 0 && p.score <= 100).toBe(true);
      for (const f of r.factors) expect(f.why.length > 3 && f.action.length > 3 && f.fix, f.name).toBeTruthy();
      // The same sum again, from the shown numbers. Each part is rounded down by less than one.
      const again = r.parts.reduce((n, p) => n + ((p.score ?? 0) * p.share) / 100, 0);
      expect(r.average - again).toBeLessThan(1.001);
      expect(again - r.average).toBeLessThan(1);
    }
  });
  it("gives the same project the same score", () => {
    expect(make(SHOP).r).toEqual(make(SHOP).r);
  });
  it("leaves out parts that a project doesn't have, and shares their weight", () => {
    const { r } = make(SHOP, { edit: (p) => (p.decision === "deadline" ? { ...p, removed: true } : p) });
    expect(r.parts.find((p) => p.id === "deadline")).toMatchObject({ score: null, share: 0 });
    expect(r.parts.find((p) => p.id === "acceptance")!.share).toBeCloseTo((15 / 85) * 100);
    expect(r.removed).toEqual(["Deadline"]);
  });
});

describe("the parts", () => {
  it("contradictions take off 50 each, and limit the score", () => {
    const { r, part } = make(NOISY);
    expect(part("conflicts")).toBe(50);
    expect(r.score).toBeLessThanOrEqual(LIMITS.conflict);
  });
  it("acceptance grows when the client agrees on a criterion", () => {
    const a = make(SHOP);
    const c = a.delivery.units.flatMap((u) => u.criteria).find((x) => x.standing === "proposed")!;
    expect(make(SHOP, { work: agree(NO_WORK, c, "Email") }).part("acceptance")!).toBeGreaterThan(a.part("acceptance")!);
  });
  it("dependencies grow when material arrives, and fall with a circle", () => {
    const a = make(SHOP);
    const need = a.r.factors.find((f) => f.part === "dependencies" && f.fix?.do === "ready")!.fix as { needId: string };
    expect(make(SHOP, { edits: setReady(NO_EDITS, need.needId, true) }).part("dependencies")!).toBeGreaterThan(a.part("dependencies")!);
    const key = (id: string) => P.keyOf(a.points.find((p) => p.decision === id)!.original);
    const circle = make(SHOP, { edits: addEdge(NO_EDITS, { from: key("project"), to: key("pages"), kind: "basis", why: "x" }) });
    expect(circle.part("dependencies")!).toBeLessThan(a.part("dependencies")!);
    expect(circle.r.score).toBeLessThanOrEqual(LIMITS.conflict);
  });
  it("an open critical decision limits the score, however good the rest is", () => {
    const all = (except: string) => (p: P.EditablePoint) => (p.decision === except || p.status === "confirmed" ? p : P.relabel(p, { to: "confirmed", origin: "reported", value: "Settled", note: "Call" }));
    const { r } = make(SHOP.replace("Launch by 5 March 2027. ", ""), { edit: all("deadline") });
    expect(r.score).toBeLessThanOrEqual(LIMITS.critical);
    expect(make(SHOP, { edit: all("") }).r.limit).toBeNull();
  });
});

describe("moves with the project", () => {
  it("rises after a clear answer, and falls after a contradiction", () => {
    const one = make("Website for my shop, need it ASAP. Budget is ₹15,000.").r.score;
    expect(make(["Website for my shop, need it ASAP. Budget is ₹15,000.", "Launch by 5 March 2027."]).r.score).toBeGreaterThan(one);
    expect(make(["Website for my shop, need it ASAP. Budget is ₹15,000.", "The budget is ₹25,000."]).r.score).toBeLessThan(one);
  });
  it("comes back when both sides approve a change", () => {
    const base = make(SHOP);
    const version = { ...snapshot(base), number: 1, at: "", note: "", known: ["m1"], changes: [] };
    const texts = [SHOP, "Actually launch by 1 February 2027."];
    const open = make(texts, { version });
    const answers = { [open.changes[0].id]: { you: "accepted", client: "approved", clientNote: "Email" } as Answer };
    expect(open.part("conflicts")).toBe(75);
    expect(make(texts, { version, answers }).part("conflicts")).toBe(100);
  });
  it("writes down every move with its cause, and nothing twice", () => {
    const now = { messages: ["m1"], versions: 0, at: "2026-12-29T10:00" };
    const [a, b] = [make("Website for my shop, need it ASAP").r, make(["Website for my shop, need it ASAP", "Launch by 5 March 2027."]).r];
    const one = record(NO_MOVES, a, now);
    expect(record(one, a, now)).toBe(one);
    const two = record(one, b, { ...now, messages: ["m1", "m2"] });
    expect(two.list.at(-1)).toMatchObject({ cause: "New message from the client", score: b.score });
    expect(two.list.at(-1)!.parts).toContain("Deadline: 40 to 100");
    expect(record(two, b, { ...now, messages: ["m1", "m2"], versions: 2 }).list.at(-1)!.cause).toBe("Scope version 2, with the approved changes");
  });
});

describe("never promises a contract", () => {
  it("says so in the report, whatever the score", () => {
    for (const text of ["hello", SHOP]) {
      const t = reportText(readinessReport(make(text).r, [], "Shop", (x) => x));
      expect(t).toContain(READINESS_NOTICE);
      expect(t).toContain("WHAT THIS SCORE DOESN'T CHECK");
    }
  });
  it("has no level that sounds like a legal go-ahead", () => {
    expect(BANDS.map((b) => b.name).join()).not.toMatch(/sign|contract|legal|complete|agreed|safe|guarantee|approved/i);
  });
});
