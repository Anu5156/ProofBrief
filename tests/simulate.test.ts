import { describe, expect, it } from "vitest";
import { NO_WORK } from "../lib/delivery";
import { NO_EDITS } from "../lib/dependencies";
import { buildAnalysis } from "../lib/engine/analyze";
import { EXAMPLES } from "../lib/example";
import type { Language } from "../lib/language";
import * as P from "../lib/points";
import { applyOps, build, longDate, newRequest, outdated, proposal, readPages, rowText, simulate, unclear, withOp, type Base, type Op } from "../lib/simulate";
import { NO_SCOPE, snapshot } from "../lib/scope";

const SHOP = "Website for my shop with a home page, a menu page and a contact form. Budget is ₹15,000. Launch by 5 March 2027. We'll send the photos.";
function make(text = SHOP, approved = true, language: Language = "en") {
  const messages = [{ id: "m1", text, source: "chat" as const, receivedAt: "2026-12-29T10:00" }];
  const points = buildAnalysis({ messages, category: "website", type: "", language }, null).points.map(P.toEditable);
  const base: Base = { points, deliverables: P.deliverablesOf(points), category: "website", language, work: NO_WORK, edits: NO_EDITS, scope: NO_SCOPE, changes: [], messages };
  if (approved) base.scope = { ...NO_SCOPE, versions: [{ ...snapshot(build(base)), number: 1, at: "", note: "Email", known: ["m1"], changes: [] }] };
  const key = (id: string) => P.keyOf(points.find((p) => p.decision === id)!.original);
  return { base, key, ops: {
    pages: { id: "1", do: "change", key: key("pages"), ...readPages("Home, Menu, Gallery", ["Home page"])! } as Op,
    earlier: { id: "2", do: "change", key: key("deadline"), value: "1 February 2027" } as Op,
    feature: { id: "3", do: "add", what: "features", value: "Photo gallery" } as Op,
    cards: { id: "4", do: "add", what: "deliverables", value: "Business cards" } as Op,
    noForm: { id: "5", do: "remove", key: key("features") } as Op,
  } };
}
const freeze = <T,>(x: T): T => { if (x && typeof x === "object" && !Object.isFrozen(x)) { Object.freeze(x); Object.values(x).forEach(freeze); } return x; };

describe("a simulation", () => {
  it("never changes the project, the scope or the deliverables", () => {
    const { base, ops } = make();
    const before = JSON.stringify(base);
    freeze(base);
    simulate(base, Object.values(ops));
    expect(JSON.stringify(base)).toBe(before);
  });
  it("gives the same answer twice, and shows nothing for no change", () => {
    const { base, ops } = make();
    expect(simulate(base, [ops.pages])).toEqual(simulate(base, [ops.pages]));
    const none = simulate(base, []);
    expect(none.rows).toEqual([]);
    expect(none.affected).toEqual([]);
    expect(none.numbers.every((n) => n.before === n.after)).toBe(true);
  });
  it("shows a page change: before, after, more work, and only the new criterion", () => {
    const { base, ops } = make();
    const s = simulate(base, [ops.pages]);
    expect(s.rows[0]).toMatchObject({ before: "Home and menu pages", after: "Home page, Menu page, Gallery page", mayAdd: "The number goes up from 2 to 3.", unclear: "" });
    expect(s.numbers.find((n) => n.name === "Deliverables")).toMatchObject({ before: expect.any(Number), after: expect.any(Number) });
    expect(s.criteria.added.map((c) => c.name)).toEqual(["Gallery page"]);
    expect(s.criteria.gone).toEqual([]);
    expect(s.affected.map((a) => a.name)).toEqual(expect.arrayContaining(["Photos", "Budget", "Deadline"]));
    expect(s.affected.every((a) => a.why.length > 5)).toBe(true);
  });
  it("shows an earlier deadline", () => {
    const { base, ops } = make();
    const s = simulate(base, [ops.earlier]);
    expect(s.rows[0].mayAdd).toBe("The new date is earlier, for the same work.");
    expect(s.affected.map((a) => a.name)).toEqual(expect.arrayContaining(["Pages", "Contact form"]));
  });
  it("adds and removes features and deliverables", () => {
    const { base, ops } = make();
    const s = simulate(base, [ops.feature, ops.cards, ops.noForm]);
    expect(s.rows.map((r) => [r.name, r.isNew, r.gone])).toEqual([["Photo gallery", true, false], ["Business cards", true, false], ["Contact form", false, true]]);
    expect(s.links.added.join()).toContain("Budget needs Photo gallery");
    expect(s.links.gone.join()).toContain("needs Contact form");
    expect(s.criteria.gone.map((c) => c.name)).toEqual(["Contact form"]);
    expect(s.numbers[0]).toMatchObject({ name: "Requirements", after: s.numbers[0].before + 1 });
  });
  it("compares with the approved scope, and says so if there is none", () => {
    const a = make();
    const s = simulate(a.base, [a.ops.pages, a.ops.feature]);
    const of = (what: string) => s.scope!.items.filter((i) => i.what === what).map((i) => i.name);
    expect(of("Would change")).toEqual(["Pages"]);
    expect(of("Not in this version yet")).toEqual(["Photo gallery"]);
    expect(of("Check again")).toContain("Budget");
    const b = make(SHOP, false);
    expect(simulate(b.base, [b.ops.pages]).scope).toBeNull();
  });
  it("puts the same checks on new wording as on the client's words", () => {
    expect(unclear("deadline", "ASAP")).not.toBe("");
    expect(unclear("deadline", "1 February 2027")).toBe("");
    expect(unclear("features", "Pay online")).not.toBe("");
    expect(unclear("features", "Photo gallery")).toBe("");
    // The words that settle a choice count, so there is always a way forward.
    for (const x of ["Order cakes", "Book a table", "Pay online with Razorpay", "Customer login".replace("Customer ", "")]) expect(unclear("features", x), x).not.toBe("");
    for (const x of ["Pay online by card and UPI", "Order cakes and pay by UPI", "Book a table, and we confirm each request", "Login for staff"]) expect(unclear("features", x), x).toBe("");
    const { base } = make();
    const s = simulate(base, [{ id: "9", do: "add", what: "features", value: "A modern gallery" }]);
    expect(s.rows[0].unclear).toContain("modern");
    expect(s.questions).toEqual(["What exactly should “A modern gallery” do?"]);
    expect(newRequest(s, [], "", "en", 1, "")).toBeNull();
  });
  it("works for every example and every open point", () => {
    for (const e of EXAMPLES) {
      const { base } = make(e.text);
      for (const p of base.points) {
        const key = P.keyOf(p.original);
        for (const op of [{ id: "a", do: "change", key, value: "Something new" }, { id: "b", do: "remove", key }] as Op[]) {
          const s = simulate(base, [op]);
          expect(s.rows).toHaveLength(1);
          expect(s.affected.some((a) => a.key === key)).toBe(false);
          expect(JSON.stringify(s)).not.toContain("undefined");
        }
      }
    }
  });
  it("keeps one change for each requirement", () => {
    const { ops } = make();
    expect(withOp(withOp([], ops.earlier), { ...ops.earlier, id: "8", value: "1 April 2027" } as Op)).toHaveLength(1);
  });
});

describe("what the user types", () => {
  it("reads page names and numbers", () => {
    expect(readPages("7")).toEqual({ value: "7 pages", items: [] });
    expect(readPages("1")!.value).toBe("1 page");
    expect(readPages("Home, menu and Home")!.items).toEqual(["Home", "Menu"]);
    expect(readPages("Home, Gallery", ["Home page"])!.items).toEqual(["Home page", "Gallery page"]);
    expect([readPages("0"), readPages(" , ")]).toEqual([null, null]);
  });
  it("writes a date in full", () => {
    expect(longDate("2027-02-01")).toBe("1 February 2027");
    expect(longDate("")).toBe("");
  });
});

describe("the message for the client", () => {
  it("asks about each change, in three languages, and promises nothing", () => {
    for (const language of ["en", "hi", "kn"] as const) {
      const { base, ops } = make(SHOP, true, language);
      const s = simulate(base, [ops.pages, ops.earlier, ops.noForm]);
      const t = proposal(s, "Two more days", language);
      expect(t).toContain("“1 February 2027”");
      expect(t).toContain("Two more days");
      expect(t).not.toMatch(/undefined|\bowe|breach|extra (?:charge|payment)/i);
    }
  });
});

describe("a change request", () => {
  it("is a record. The project changes only when it is applied, and then it rests on the client's approval", () => {
    const { base, ops } = make();
    const s = simulate(base, [ops.pages, ops.feature, ops.noForm]);
    const r = newRequest(s, [ops.pages, ops.feature, ops.noForm], "", "en", 1, "2026-12-29T12:00")!;
    expect(r).toMatchObject({ id: "CR-001", status: "draft", appliedAt: "" });
    expect(r.rows.map(rowText)).toEqual(["Pages: “Home and menu pages” to “Home page, Menu page, Gallery page”", "Photo gallery: new", "Contact form: take out “Contact form”"]);
    const after = applyOps(base.points, r.ops, "CR-001, email from Asha", base);
    const of = (name: string) => after.find((p) => p.field === name)!;
    expect(of("Pages")).toMatchObject({ status: "confirmed", origin: "reported", note: "CR-001, email from Asha", deliverables: ["Home page", "Menu page", "Gallery page"] });
    expect(of("Photo gallery")).toMatchObject({ origin: "reported", value: "Photo gallery" });
    expect(of("Contact form").removed).toBe(true);
    // The first words and the first label are still there.
    expect(of("Pages").original).toBe(base.points.find((p) => p.field === "Pages")!.original);
  });
  it("keeps its list of pages when a new message is checked", () => {
    const { base, ops } = make();
    const after = applyOps(base.points, [ops.pages], "CR-001", base);
    const again = P.mergeEdits(after, base.points.map((p) => p.original));
    expect(again.find((p) => p.decision === "pages")!.deliverables).toHaveLength(3);
  });
  it("notices when the project has moved on", () => {
    const { base, ops } = make();
    const r = newRequest(simulate(base, [ops.earlier]), [ops.earlier], "", "en", 1, "")!;
    expect(outdated(r, base.points)).toEqual([]);
    expect(outdated(r, applyOps(base.points, [{ ...ops.earlier, value: "9 April 2027" } as Op], "x", base))).toEqual(["Deadline"]);
  });
});
