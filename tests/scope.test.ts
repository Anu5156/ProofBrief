import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildDelivery, NO_WORK, agree, add } from "../lib/delivery";
import { buildAnalysis } from "../lib/engine/analyze";
import { EXAMPLES } from "../lib/example";
import * as P from "../lib/points";
import { newMessage, type Message } from "../lib/project";
import { changeQuestion, changeRequest, findChanges, NO_SCOPE, nextVersion, NOTICE, reportText, scopeReport, snapshot, standing, type Answer, type Change, type Version } from "../lib/scope";

const at = (i: number) => `2026-12-29T1${i}:00`;
const FIRST = "Website for my shop with a home page and a contact form. Budget is ₹15,000. Launch by 5 March 2027. We'll send the photos. 2 rounds of changes. No blog.";

function state(messages: Message[], before?: P.EditablePoint[], work = NO_WORK) {
  const fresh = buildAnalysis({ messages, category: "website", type: "", language: "en" }, null).points;
  const points = before ? P.mergeEdits(before, fresh, messages) : fresh.map(P.toEditable);
  const live = points.filter((p) => !p.removed);
  const deliverables = P.deliverablesOf(live.filter((p) => p.status === "confirmed"));
  return { points, deliverables, delivery: buildDelivery({ points: live, deliverables, category: "website", work }) };
}
function guard(...later: string[]) {
  const m1 = newMessage(FIRST, "chat", at(0));
  const base = state([m1]);
  const v1: Version = { ...snapshot(base), number: 1, at: at(0), note: "Email", known: [m1.id], changes: [] };
  const messages = [m1, ...later.map((t, i) => newMessage(t, "chat", at(i + 1)))];
  const now = state(messages, base.points);
  return { v1, base, now, messages, changes: findChanges(v1, now) };
}
const one = (...later: string[]) => { const { changes } = guard(...later); expect(changes.map((c) => `${c.kind} ${c.field}`)).toHaveLength(1); return changes[0]; };

describe("finding differences", () => {
  it("finds none if nothing changed, for every example", () => {
    for (const e of EXAMPLES) {
      const s = state([newMessage(e.text, "chat", at(0))]);
      expect(findChanges({ ...snapshot(s), number: 1, at: "", note: "", known: [], changes: [] }, s)).toEqual([]);
    }
    expect(guard("Thanks! Good morning").changes).toEqual([]);
  });
  it.each(["Budget is 15k", "Please launch by 5 March", "The contact form is important", "We will send you the photos"])("saying it again is no change: %s", (t) => expect(guard(t).changes).toEqual([]));
  it.each<[string, string, Partial<Change>]>([
    ["new functionality", "Please add a photo gallery", { kind: "added", area: "function", before: "", after: "Photo gallery", mayAdd: "The approved scope doesn't list this." }],
    ["a new deliverable", "We also need business cards", { kind: "added", area: "deliverable", after: "Business cards" }],
    ["something that was ruled out", "Please add a blog", { kind: "added", area: "function", before: "No blog", after: "Blog", mayAdd: "The approved scope left this out." }],
    ["an earlier date", "Actually launch by 1 February 2027", { kind: "changed", area: "deadline", mayAdd: "The new date is earlier, for the same work." }],
    ["a later date", "Actually launch by 1 April 2027", { kind: "changed", area: "deadline", mayAdd: "" }],
    ["a moved task", "Actually you should arrange the photos", { kind: "changed", area: "who", mayAdd: "A task moves from the client to you." }],
    ["more rounds", "Make it 5 rounds of changes", { kind: "changed", mayAdd: "The number goes up from 2 to 5." }],
    ["a smaller budget", "Actually the budget is ₹10,000", { kind: "changed", area: "money", mayAdd: "The budget is smaller, for the same work." }],
    ["a bigger budget", "Actually the budget is ₹30,000", { kind: "changed", area: "money", mayAdd: "" }],
    ["something taken out", "Drop the contact form", { kind: "removed", area: "function", before: "Contact form", mayAdd: "" }],
    ["a contradiction", "The budget is ₹30,000", { kind: "unclear", before: "₹15,000" }],
    ["an answer to an open decision", "We already have a domain", { kind: "settled", mayAdd: "" }],
  ])("%s", (_n, text, want) => expect(one(text)).toMatchObject({ ...want, by: "client" }));
  it("a vague request counts too, and can't be accepted yet", () => {
    const c = one("Customers can also book appointments");
    expect(c).toMatchObject({ kind: "unclear", before: "", area: "function" });
    expect(standing(c, { you: "accepted" })).toBe("unclear");
  });
  it("shows the client's words and message", () => {
    const g = guard("Hello", "Please add a photo gallery");
    expect(g.changes[0]).toMatchObject({ words: "photo gallery", messageId: g.messages[2].id });
  });
  it("tells the user's own edits from the client's", () => {
    const g = guard();
    const points = g.now.points.map((p) => (p.id === "budget" ? { ...p, removed: true } : p));
    expect(findChanges(g.v1, { ...g.now, points })[0]).toMatchObject({ kind: "removed", by: "you", words: "" });
  });
  it("finds a changed acceptance criterion", () => {
    const g = guard();
    const u = g.now.delivery.units.find((x) => x.name === "Contact form")!;
    const work = agree(add(NO_WORK, u.id, "criterion", "Messages arrive in one minute", "1"), { ...u.criteria[0], id: "mine-1", text: "Messages arrive in one minute" }, "Call");
    expect(findChanges(g.v1, state(g.messages, g.base.points, work))[0]).toMatchObject({ area: "acceptance", kind: "changed", after: "Messages arrive in one minute" });
  });
  it("lists what a change may touch, from the approved scope only", () => {
    const c = one("Actually launch by 1 February 2027");
    expect(c.deliverables).toEqual(["Home page"]);
    expect(c.dependents).toEqual(expect.arrayContaining(["Contact form", "Budget"]));
    expect(c.dependents).not.toContain("Blog");
  });
});

describe("deciding", () => {
  const c = guard("Please add a photo gallery").changes[0];
  it.each<[Answer, string]>([
    [{}, "new"], [{ you: "asked" }, "asked"], [{ you: "accepted" }, "waiting"], [{ you: "accepted", client: "approved" }, "approved"],
    [{ client: "approved" }, "new"], [{ you: "rejected" }, "declined"], [{ you: "accepted", client: "rejected" }, "declined"],
  ])("%j is %s", (a, want) => expect(standing(c, a)).toBe(want));

  it("a new version holds only what both sides approved, and the old one never changes", () => {
    const g = guard("Please add a photo gallery", "Actually launch by 1 February 2027", "Drop the contact form", "Add a newsletter");
    const id = (f: string) => g.changes.find((x) => x.field === f)!.id;
    const yes: Answer = { you: "accepted", client: "approved" };
    const frozen = JSON.stringify(g.v1);
    const v2 = nextVersion(g.v1, g.changes, { [id("Photo gallery")]: yes, [id("Contact form")]: yes, [id("Deadline")]: { you: "accepted" }, [id("Newsletter")]: { you: "rejected" } }, at(9), "Call", g.messages.map((m) => m.id));
    expect(JSON.stringify(g.v1)).toBe(frozen);
    const value = (f: string) => v2.items.find((i) => i.field === f)?.value;
    expect([v2.number, value("Photo gallery"), value("Contact form"), value("Deadline"), value("Newsletter")]).toEqual([2, "Photo gallery", "No contact form", "5 March 2027", undefined]);
    // What is undecided or rejected is still visible, with the same id.
    expect(findChanges(v2, g.now).map((x) => x.id).sort()).toEqual([id("Deadline"), id("Newsletter")].sort());
  });
});

describe("what it says", () => {
  const g = guard("Please add a photo gallery", "Actually launch by 1 February 2027", "The budget is ₹10,000", "Customers can also book appointments", "Drop the contact form");
  it("never says that money is owed or that anybody is to blame", () => {
    const report = reportText(scopeReport({ ...NO_SCOPE, versions: [g.v1] }, g.changes, "Shop", (x) => x)).replace(NOTICE, "");
    const all = [report, changeRequest(g.changes, {}, "en"), ...g.changes.flatMap((c) => [c.mayAdd, changeQuestion(c, "en")]), readFileSync("components/ScopeTab.tsx", "utf8")].join("\n");
    expect(all).not.toMatch(/\b(?:breach|violat\w*|owed?|owes|fault|blame|penalty|must pay|extra charge|additional charge|overcharg\w*|scope creep)\b/i);
  });
  it("asks one question for each open change, in three languages", () => {
    for (const l of ["en", "hi", "kn"] as const) {
      const text = changeRequest(g.changes, {}, l);
      expect(text.match(/^\d+\. /gm)).toHaveLength(g.changes.length);
      expect(text).toContain("1 February 2027");
    }
    expect(changeRequest(guard("We already have a domain").changes, {}, "en")).toBe("");
  });
  it("adds the effect on time or price only if the user wrote it", () => {
    const [c] = g.changes;
    expect(changeRequest(g.changes, {}, "en")).not.toContain("What this means");
    expect(changeRequest(g.changes, { [c.id]: { effect: "Three more days" } }, "en")).toContain("What this means: Three more days");
  });
  it("the report holds the original, the changes and the notice", () => {
    const text = reportText(scopeReport({ ...NO_SCOPE, versions: [g.v1], events: [{ at: "10:00", who: "Client", text: "approved it" }] }, g.changes, "Shop", (x) => x));
    for (const part of ["ORIGINAL SCOPE, VERSION 1", "Budget: ₹15,000", "Photo gallery: new", "Client: approved it", NOTICE]) expect(text).toContain(part);
  });
});
