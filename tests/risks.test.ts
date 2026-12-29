import { describe, expect, it } from "vitest";
import { buildDelivery, NO_WORK } from "../lib/delivery";
import { addEdge, analyseDependencies, NO_EDITS, setReady, type Edits } from "../lib/dependencies";
import { buildAnalysis } from "../lib/engine/analyze";
import { EXAMPLES } from "../lib/example";
import * as P from "../lib/points";
import { CATEGORY_IDS, type Category } from "../lib/project";
import { CATEGORIES, choose, findRisks, listRisks, NO_RISKS, reopen, riskReport, track, type Risk } from "../lib/risks";
import { findChanges, NO_SCOPE, reportText, snapshot, type Answer, type Version } from "../lib/scope";

type Options = { category?: Category; edits?: Edits; edit?: (p: P.EditablePoint) => P.EditablePoint; version?: Version; answers?: Record<string, Answer>; extra?: P.Deliverable[] };
function make(texts: string | string[], { category = "website", edits = NO_EDITS, edit = (p) => p, version, answers = {}, extra = [] }: Options = {}) {
  const messages = [texts].flat().map((text, i) => ({ id: `m${i + 1}`, text, source: "chat" as const, receivedAt: `2026-12-29T1${i}:00` }));
  const points = buildAnalysis({ messages, category, type: "", language: "en" }, null).points.map(P.toEditable).map(edit);
  const live = points.filter((p) => !p.removed);
  const deliverables = [...P.deliverablesOf(live.filter((p) => p.status === "confirmed")), ...extra];
  const delivery = buildDelivery({ points: live, deliverables, category, work: NO_WORK });
  const dependencies = analyseDependencies({ points: live, deliverables, delivery, category, edits });
  const changes = version ? findChanges(version, { points, deliverables, delivery }) : [];
  const risks = findRisks({ dependencies, deliverables, delivery, scope: { ...NO_SCOPE, answers }, changes, messages });
  return { messages, points, deliverables, delivery, dependencies, changes, risks, of: (c: Risk["category"]) => risks.filter((r) => r.category === c), about: (id: string) => risks.filter((r) => points.find((p) => p.id === r.pointId)?.decision === id) };
}
const settle = (id: string, value: string) => (p: P.EditablePoint) => (p.decision === id ? P.relabel(p, { to: "confirmed", origin: "reported", value, note: "Phone call" }) : p);

describe("finds", () => {
  it.each<[string, string, Risk["category"], RegExp]>([
    ["an unclear deadline", "Website for my shop, need it ASAP", "deadline", /no clear deadline/],
    ["no budget", "Website for my shop", "budget", /no agreed budget/],
    ["material that is still with the client", "Website for my shop. We'll send the photos.", "content", /photos from the client/],
    ["work without an owner", "Website for my shop", "people", /Nobody is named for the text/],
    ["an account you depend on", "Website for my shop. Connect it with Mailchimp.", "outside", /access to the client's Mailchimp account/],
    ["pages nobody named", "Website for my shop", "deliverable", /Not settled yet: pages/],
    ["two budgets", "Website for my shop. Budget is ₹15,000. The budget is ₹25,000.", "conflict", /Two different answers: budget/],
    ["two approvers", "Website for my shop. Asha and Ravi will approve it.", "approval", /More than one person/],
    ["a vague feature", "Website for my shop. People should be able to order cakes.", "growth", /“Order cakes” can mean more/],
  ])("%s", (_, text, category, title) => {
    expect(make(text).of(category).map((r) => r.title).join("\n")).toMatch(title);
  });
  it("a payment feature with no service", () => {
    const r = make("Website for my shop. Customers must pay online.", { edit: settle("features", "Pay online by card") });
    expect(r.of("integration")[0].title).toBe("“Pay online” needs an outside service, and none is named");
  });
  it("a deliverable the client never asked for", () => {
    const r = make("Website for my shop", { extra: [{ id: "x", label: "Business cards", done: false, pointId: null }] });
    expect(r.of("deliverable").map((x) => x.title)).toContain("The client hasn't agreed to “Business cards”");
  });
  it("nobody to approve, but only if nobody is named", () => {
    const done = "Website for my shop. It is done when bookings work on phones.";
    expect(make(done).of("approval").map((r) => r.title)).toContain("We found nobody named to approve the work");
    expect(make(`${done} My sister will approve the design.`).of("approval").map((r) => r.title).join()).not.toContain("nobody named");
  });
  it("a circle", () => {
    const { points } = make("I need something");
    const key = (id: string) => P.keyOf(points.find((p) => p.decision === id)!.original);
    const r = make("I need something", { edits: addEdge(NO_EDITS, { from: key("project"), to: key("done"), kind: "basis", why: "x" }) });
    expect(r.risks.some((x) => x.title === "Some requirements wait for each other" && x.severity === "high")).toBe(true);
  });
  it("changes that may add work, and changes that wait for an answer", () => {
    const base = "Website for my shop with a home page and a contact form. Budget is ₹15,000. Launch by 5 March 2027.";
    const a = make(base);
    const version = { ...snapshot(a), number: 1, at: "", note: "", known: ["m1"], changes: [] };
    const b = make([base, "Actually launch by 1 February 2027."], { version });
    const c = b.changes[0];
    const mine = (x: typeof b) => x.risks.filter((r) => r.id.endsWith(c.id)).map((r) => r.category);
    expect(mine(b)).toEqual(["growth"]);
    const again = (answer: Answer) => make([base, "Actually launch by 1 February 2027."], { version, answers: { [c.id]: answer } });
    expect(mine(again({ you: "asked" }))).toEqual(["approval"]);
    expect(mine(again({ you: "rejected" }))).toEqual([]);
  });
});

describe("every risk", () => {
  it("has its own id, a reason, evidence that is really there, and something to do", () => {
    for (const category of CATEGORY_IDS) for (const e of EXAMPLES) {
      const { risks, messages } = make(e.text, { category });
      expect(new Set(risks.map((r) => r.id)).size).toBe(risks.length);
      for (const r of risks) {
        expect(CATEGORIES[r.category]).toBeTruthy();
        expect(r.why.length > 5 && r.because.length > 5 && r.actions.length > 0 && r.evidence.length > 0, r.title).toBe(true);
        for (const x of r.evidence) if (x.messageId) expect(messages.find((m) => m.id === x.messageId)!.text).toContain(x.text);
        expect(`${r.title} ${r.why} ${r.actions}`).not.toMatch(/\bowed?\b|breach|broke an|fault|undefined/i);
      }
    }
  });
  it("is sorted, with a reason for the severity", () => {
    const { risks, about } = make("Website for my shop");
    expect(risks.map((r) => ["high", "medium", "low"].indexOf(r.severity))).toEqual(risks.map((r) => ["high", "medium", "low"].indexOf(r.severity)).sort());
    expect(about("features")[0].because).toContain("It holds up Definition of done.");
    expect(about("revisions")[0].severity).toBe("low");
  });
  it("is shown once: a conflict isn't also an open budget", () => {
    expect(make("Website for my shop. Budget is ₹15,000. The budget is ₹25,000.").about("budget")).toHaveLength(1);
  });
  it("a settled project has no open decisions left", () => {
    const r = make("Website for my shop", { edit: (p) => (p.status === "confirmed" ? p : P.relabel(p, { to: "confirmed", origin: "reported", value: "Settled", note: "Call" })) });
    expect(r.risks.filter((x) => x.fix.do === "ask")).toEqual([]);
  });
});

describe("tracking", () => {
  const text = "Website for my shop, need it ASAP. We'll send the photos.";
  const at = "2026-12-29T12:00";
  const before = make(text);
  const deadline = before.about("deadline")[0];
  const log = track(NO_RISKS, before.risks, before.points, at);

  it("needs a reason to accept or dismiss", () => {
    expect(choose(log, deadline, "dismissed", " ", at)).toBe(log);
    const l = choose(log, deadline, "accepted", "The client is a friend", at);
    expect(listRisks(l, before.risks).find((x) => x.risk.id === deadline.id)).toMatchObject({ state: "accepted", note: "The client is a friend" });
    expect(listRisks(reopen(l, deadline.id), before.risks).find((x) => x.risk.id === deadline.id)!.state).toBe("open");
  });
  it("opens a decided risk again when the facts change", () => {
    const l = choose(log, deadline, "dismissed", "No hurry", at);
    const now = make([text, "By next Friday please"]);
    expect(listRisks(l, now.risks).find((x) => x.risk.id === deadline.id)).toMatchObject({ state: "open", reopened: true });
  });
  it("marks what is gone as resolved, says how, and notices if it comes back", () => {
    const after = make(text, { edit: settle("deadline", "15 January") });
    const l = track(log, after.risks, after.points, "2026-12-29T13:00");
    expect(listRisks(l, after.risks).find((x) => x.risk.id === deadline.id)).toMatchObject({ state: "resolved", how: "Deadline: 15 January. Reported by you: Phone call." });
    expect(listRisks(track(l, before.risks, before.points, at), before.risks).find((x) => x.risk.id === deadline.id)!.state).toBe("open");
    expect(track(l, after.risks, after.points, at)).toBe(l);
  });
  it("resolves waiting material when it is ready", () => {
    const photos = before.of("content")[0];
    const after = make(text, { edits: setReady(NO_EDITS, photos.fix.do === "ready" ? photos.fix.needId : "", true) });
    expect(listRisks(track(log, after.risks, after.points, at), after.risks).find((x) => x.risk.id === photos.id)).toMatchObject({ state: "resolved", how: "You marked it as ready." });
  });
  it("puts every state in the report, with the evidence", () => {
    const l = choose(log, deadline, "dismissed", "No hurry", at);
    const t = reportText(riskReport(listRisks(l, before.risks), "Shop", before.messages, (x) => x));
    expect(t).toContain("DISMISSED RISKS (1)\n- High, deadline: There is no clear deadline.");
    expect(t).toContain("“ASAP” (message 1)");
    expect(t).toContain("You dismissed it: No hurry.");
    expect(t).toContain("They are not predictions.");
  });
});
