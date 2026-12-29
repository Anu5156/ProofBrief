import { describe, expect, it } from "vitest";
import * as D from "../lib/delivery";
import { findVague } from "../lib/engine/ambiguity";
import { buildAnalysis } from "../lib/engine/analyze";
import { EXAMPLES } from "../lib/example";
import * as P from "../lib/points";
import { newMessage, type Category } from "../lib/project";

function start(text: string, category: Category = "website", edit = (p: P.EditablePoint) => p) {
  const points = buildAnalysis({ messages: [newMessage(text)], category, type: "", language: "auto" }, null).points.map(P.toEditable).map(edit);
  const deliverables = P.deliverablesOf(points.map((p) => p.original));
  const build = (work = D.NO_WORK, over = {}) => D.buildDelivery({ points, deliverables, category, work, ...over });
  const unit = (name: string, work = D.NO_WORK) => build(work).units.find((u) => u.name === name)!;
  return { points, deliverables, build, unit };
}
const TEXT = `Website for my shop with a home page and a contact page. Add a contact form. I don't need a blog. It must be fast, under 3 seconds, and work well on phones.
Must follow our brand rules. 50 products. Budget is ₹15,000. Launch by 5 March 2027. The site is finished when customers can send an order. You will train our staff. Modern look.`;
const t = start(TEXT);

describe("who stands behind a criterion", () => {
  it("the client's own number or end point counts as theirs", () => {
    const own = t.build().units.flatMap((u) => u.criteria).filter((c) => c.standing === "client").map((c) => c.text);
    expect(own).toEqual(expect.arrayContaining(["Fast, under 3 seconds", "50 products", "Finished when customers can send an order"]));
  });
  it("everything we wrote is only proposed", () => {
    for (const e of EXAMPLES) for (const u of start(e.text, e.category).build().units) for (const c of u.criteria) {
      const point = start(e.text, e.category).points.find((p) => p.id === u.pointId)!;
      if (c.standing !== "proposed") expect(c.text).toBe(point.value);
    }
  });
  it("our own reading is not the client's approval", () => {
    const j = start(TEXT, "website", (p) => (p.decision === "quantities" ? P.relabel(p, { to: "confirmed", origin: "judged", value: "50 products", note: "x" }) : p));
    expect(j.build().units.find((u) => u.criteria[0]?.text === "50 products")!.criteria[0].standing).toBe("proposed");
  });
  it("agreement needs a reason, and ends when the meaning changes", () => {
    const c = t.unit("Home page").criteria[0];
    expect(c.standing).toBe("proposed");
    expect(D.agree(D.NO_WORK, c, "  ")).toBe(D.NO_WORK);
    let w = D.agree(D.NO_WORK, c, "Email, Monday");
    expect(t.unit("Home page", w)).toMatchObject({ state: "agreed", criteria: [{ standing: "agreed", note: "Email, Monday" }] });
    w = D.setText(w, c.id, "The Home page shows a zebra.");
    expect(t.unit("Home page", w).criteria[0]).toMatchObject({ standing: "proposed", note: "", changed: true });
    expect(t.unit("Home page", D.undoText(w, c.id)).criteria[0].standing).toBe("agreed");
  });
  it("rewording the client's criterion makes it ours", () => {
    const u = t.build().units.find((x) => x.criteria[0]?.text === "50 products")!;
    const w = D.setText(D.NO_WORK, u.criteria[0].id, "At least 10 products");
    expect(t.build(w).units.find((x) => x.id === u.id)!.criteria[0].standing).toBe("proposed");
  });
});

describe("finding what is not ready", () => {
  it("lists requirements with no criterion", () => {
    const none = t.build().units.filter((u) => u.state === "none").map((u) => u.detail);
    expect(none).toEqual(expect.arrayContaining(["Must follow our brand rules", "Builder to train our staff"]));
  });
  it("lists open points as not checkable, and never writes a criterion for them", () => {
    const d = t.build();
    expect(d.open.map((p) => p.id)).toContain("style");
    expect(d.units.map((u) => u.pointId)).not.toContain("style");
  });
  it("a vague criterion is flagged and can't be agreed", () => {
    const c = t.unit("Home page").criteria[0];
    const w = D.setText(D.NO_WORK, c.id, "The page looks modern.");
    const u = t.unit("Home page", w);
    expect(u.state).toBe("unclear");
    expect(u.criteria[0].unclear).toContain("modern");
    expect(D.agree(w, u.criteria[0], "Call")).toBe(w);
  });
  it("our own criteria never use a vague word", () => {
    for (const e of [...EXAMPLES, { text: TEXT, category: "website" as const }]) for (const c of start(e.text, e.category).build().units.flatMap((u) => u.criteria))
      expect(findVague(c.text).filter((v) => !v.settled).map((v) => v.word)).toEqual([]);
  });
});

describe("links", () => {
  it("every criterion belongs to a confirmed point, and ids are unique", () => {
    for (const e of EXAMPLES) {
      const s = start(e.text, e.category);
      const units = s.build().units;
      for (const u of units) expect(s.points.find((p) => p.id === u.pointId)?.status).toBe("confirmed");
      const ids = units.flatMap((u) => [u.id, ...u.criteria.map((c) => c.id), ...u.tasks.map((x) => x.id)]);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
  it("a requirement that opens again takes its criteria with it", () => {
    const next = start(TEXT, "website", (p) => (p.decision === "quantities" ? P.editValue(p, "90 products") : p));
    expect(next.build().units.flatMap((u) => u.criteria).map((c) => c.text)).not.toContain("50 products");
  });
  it("what is ruled out gets a check too", () => {
    expect(t.build().units.flatMap((u) => u.criteria).map((c) => c.text)).toContain("The finished project has no blog.");
  });
});

describe("tests and progress", () => {
  it("every criterion has a test with steps", () => {
    for (const c of t.build().units.flatMap((u) => u.criteria)) expect(c.test.start && c.test.act).toBeTruthy();
  });
  it("a passed test on a proposed criterion is not done yet", () => {
    const c = t.unit("Home page").criteria[0];
    const passed = D.setResult(D.NO_WORK, c, "pass");
    expect(t.unit("Home page", passed).progress).toBe("In progress");
    expect(t.unit("Home page", D.agree(passed, c, "Call")).progress).toBe("Done");
    expect(t.unit("Home page", D.setResult(passed, c, "fail")).progress).toBe("Failed");
    expect(t.unit("Home page", D.setText(passed, c.id, "Something else")).criteria[0].result).toBeNull();
  });
  it("the project is done only when every condition is met", () => {
    expect(t.build().conditions.every((c) => !c.met)).toBe(true);
    const easy = start("I need a logo in PNG format", "design", (p) => (p.status === "confirmed" ? p : P.relabel(p, { to: "confirmed", origin: "reported", value: "Settled", note: "Call" })));
    let w = D.NO_WORK;
    for (const u of easy.build().units) if (!u.criteria.length) w = D.add(w, u.id, "criterion", "The client can see it", u.id);
    for (const c of easy.build(w).units.flatMap((u) => u.criteria)) w = D.setResult(D.agree(w, c, "Call"), c, "pass");
    const d = easy.build(w);
    for (const s of [...d.final, ...d.handover]) w = D.setDone(w, s.id, true);
    expect(easy.build(w).conditions.filter((c) => !c.met)).toEqual([]);
  });
  it("nothing is done in an empty project", () => expect(start("hello there", "other").build().conditions.some((c) => c.met)).toBe(false));
});

describe("checklists", () => {
  it("say which steps come from the brief", () => {
    const d = t.build();
    expect(d.final.filter((s) => s.fromBrief).map((s) => s.text)).toEqual(["Delivered by the agreed date: 5 March 2027"]);
    expect(d.handover.filter((s) => s.fromBrief).map((s) => s.text)).toEqual(["Done as agreed: train our staff"]);
  });
  it("can be added to, edited, ticked, removed and put back", () => {
    let w = D.add(D.NO_WORK, "final", "step", "call the client", "1");
    const mine = t.build(w).final.at(-1)!;
    expect(mine).toMatchObject({ text: "Call the client", done: false, fromBrief: false });
    w = D.setDone(D.setText(w, mine.id, "Ring the client"), mine.id, true);
    expect(t.build(w).final.at(-1)).toMatchObject({ text: "Ring the client", done: true });
    expect(t.build(D.remove(w, mine.id)).final).toHaveLength(t.build().final.length);
    const u = t.unit("Home page");
    const gone = D.remove(D.NO_WORK, u.criteria[0].id);
    expect(t.unit("Home page", gone)).toMatchObject({ state: "none", gone: [u.criteria[0].id] });
    expect(t.unit("Home page", D.putBack(gone, [u.criteria[0].id])).state).toBe("proposed");
  });
  it("asks the client only about what is proposed", () => {
    const text = D.approvalText(t.build());
    expect(text).toContain("Home page: The Home page opens on a phone");
    expect(text).not.toContain("50 products");
  });
});
