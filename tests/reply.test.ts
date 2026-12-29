import { describe, expect, it } from "vitest";
import { linkNumbered, readTurns, stateAfter, stateNow, difference, type Round } from "../lib/conversation";
import { buildAnalysis } from "../lib/engine/analyze";
import { ask } from "../lib/engine/phrases";
import * as P from "../lib/points";
import { newMessage, type Message } from "../lib/project";
import { followUp, reportOn } from "../lib/reply";
import { buildQuestions, pick } from "../lib/questions";

const FIRST = "Website for my shop, need it ASAP. Customers can order cakes. Budget is ₹15,000.";
const run = (messages: Message[]) => buildAnalysis({ messages, category: "website", type: "", language: "en" }, null).points;

/** Sends the five questions, then reads the reply the way the screen does. */
function loop(reply: string, wrong: string[] = []) {
  const m1 = newMessage(FIRST, "chat", "2026-12-29T10:00");
  const before = run([m1]).map(P.toEditable);
  const asked = pick(buildQuestions(before, "en"), {});
  const round: Round = { at: "2026-12-29T10:00", known: [m1.id], items: asked.map((q) => ({ key: q.id, pointId: q.point.id, decision: q.point.decision, status: q.point.status, field: q.point.field, text: q.text })) };
  const messages = [m1, newMessage(reply, "chat", "2026-12-29T10:00")];
  const { points, done } = linkNumbered(messages, P.mergeEdits(before, run(messages), messages), [round], wrong);
  const report = (pts = points) => reportOn([round], readTurns(messages, pts, [round], wrong), pts, "en", "website")[0];
  return { messages, before, asked, points, done, report, round, get: (id: string) => points.find((p) => p.id === id)! };
}
const outcomes = (l: ReturnType<typeof loop>) => Object.fromEntries(l.report().answers.map((a) => [a.field, a.outcome]));

describe("reading a reply", () => {
  it("asks these five first", () => expect(loop("ok").asked.map((q) => q.point.id)).toEqual(["features", "pages", "deadline", "text", "images"]));
  it("sorts every question into answered, partly or open", () => {
    const l = loop("1. They should pay online\n2) a home page and a contact page\n3 - soon\n4: maybe my sister");
    expect(outcomes(l)).toEqual({ "Order cakes": "answered", Pages: "answered", Deadline: "partly", "Text and content": "partly", Photos: "open" });
    expect(l.get("features")).toMatchObject({ origin: "answered", value: "Pay online" });
    expect(l.get("text").status).toBe("missing");
  });
  it("shows before and after", () => {
    const a = loop("3. 15 January 2027").report().answers.find((x) => x.field === "Deadline")!;
    expect(a).toMatchObject({ before: "unclear", after: "confirmed", value: "15 January 2027", words: "15 January 2027", number: 2, needed: false });
  });
  it("asks about what is missing, not the same question again", () => {
    const next = Object.fromEntries(loop("3. soon\n4. maybe my sister").report().answers.map((a) => [a.field, a.next]));
    expect(next.Deadline).toBe("Which exact date do you mean by “soon”?");
    expect(next["Text and content"]).toBe("You wrote “maybe my sister”. Is that decided, or still open?");
    expect(next.Photos).toBe("Who will provide the photos and images?");
  });
  it("has follow-ups in Hindi and Kannada", () => {
    const p = loop("ok").get("deadline");
    expect(followUp(p, "जल्दी", "hi")).toContain("जल्दी");
    expect(followUp(p, "ಬೇಗ", "kn")).toContain("ಬೇಗ");
  });
  it("lists what changed without being asked", () => {
    const o = loop("3. 15 January 2027\nActually the budget is ₹20,000").report().others;
    expect(o.map((x) => [x.effect.point.id, x.effect.before, x.effect.value])).toEqual([["budget", "₹15,000", "₹20,000"]]);
  });
  it("a reply without numbers never confirms a match by itself", () => {
    const l = loop("They should pay online");
    expect(l.done).toEqual([]);
    expect(l.get("features").status).toBe("unclear");
  });
  it("two questions in one are only half answered", () => {
    const l = loop("ok");
    const text = ask("done", "en", "website");
    const points = l.points.map((p) => (p.id === "done" ? P.relabel(p, { to: "confirmed", origin: "reported", value: "Orders work", note: "Call" }) : p));
    const round: Round = { ...l.round, items: [{ key: "done", pointId: "done", decision: "done", status: "missing", field: "Definition of done", text }] };
    expect(reportOn([round], readTurns(l.messages, points, [round]), points, "en", "website")[0].answers[0]).toMatchObject({ outcome: "partly", next: "Who will approve the work?" });
  });
});

describe("rejecting a wrong reading", () => {
  it("a rejected match is not made again", () => {
    const l = loop("1. They should pay online");
    expect(l.done).toHaveLength(1);
    const again = loop("1. They should pay online");
    const wrong = [`${P.keyOf(again.get("features").original)}|${again.messages[1].id}`];
    const pts = P.mergeEdits(again.before, run(again.messages), again.messages);
    expect(linkNumbered(again.messages, pts, [again.round], wrong).done).toEqual([]);
  });
  it("goes back to what the client said before", () => {
    const l = loop("Actually the budget is ₹20,000");
    const b = l.get("budget");
    const back = P.withoutSteps(b, [P.stepId(b.original.trail[1])]);
    expect(back).toMatchObject({ status: "confirmed", value: "₹15,000", quote: { messageId: l.messages[0].id, text: "Budget is ₹15,000" } });
    expect(back.original.value).toBe("₹20,000");
    expect(P.withoutSteps(back, [])).toMatchObject({ value: "₹20,000", rejected: [] });
    const now = l.points.map((p) => (p === b ? back : p));
    expect(difference(stateAfter(2, l.messages, now, "website"), stateNow(now))).toEqual([]);
  });
  it("a point with no other reading goes away, and a decision becomes missing", () => {
    const l = loop("Add a photo gallery. Two rounds of changes");
    const all = (id: string) => { const p = l.points.find((x) => x.id === id || x.field === id)!; return P.withoutSteps(p, p.original.trail.map(P.stepId)); };
    expect(all("Photo gallery").removed).toBe(true);
    expect(all("revisions")).toMatchObject({ status: "missing", value: "", quote: null, removed: false });
  });
  it("stays rejected after the next message, but newer words still count", () => {
    const l = loop("Actually the budget is ₹20,000");
    const b = l.get("budget");
    const now = l.points.map((p) => (p === b ? P.withoutSteps(b, [P.stepId(b.original.trail[1])]) : p));
    const add = (text: string) => { const m = [...l.messages, newMessage(text, "chat", "2026-12-29T11:00")]; return P.mergeEdits(now, run(m), m).find((p) => p.id === "budget")!; };
    expect(add("Thanks")).toMatchObject({ status: "confirmed", value: "₹15,000" });
    expect(add("Final budget is ₹18,000")).toMatchObject({ status: "confirmed", value: "₹18,000" });
  });
  it("brings back the deliverable it had taken out", () => {
    const m = [newMessage("Website with a home page and a contact page", "chat", "2026-12-29T10:00"), newMessage("Remove the contact page", "chat", "2026-12-29T11:00")];
    const before = run(m).map(P.toEditable);
    const id = P.stepId(before.find((p) => p.id === "pages")!.original.trail[1]);
    const after = before.map((p) => (p.original.trail.some((s) => P.stepId(s) === id) ? P.withoutSteps(p, [id]) : p));
    expect(after.filter((p) => p.decision === "pages" && !p.removed).map((p) => p.value)).toEqual(["Home and contact pages"]);
    expect(P.mergeDeliverables(P.deliverablesOf(before), before, after).map((d) => d.label)).toEqual(["Home page", "Contact page"]);
  });
});
