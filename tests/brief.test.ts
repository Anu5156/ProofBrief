import { describe, expect, it } from "vitest";
import { addRequirement, briefText, buildBrief, CAN_ADD, move, sectionOf, SECTION_IDS, writeOverview, type BriefInput, type SectionId } from "../lib/brief";
import { buildAnalysis } from "../lib/engine/analyze";
import { DECISION_IDS } from "../lib/engine/checklist";
import { EXAMPLES } from "../lib/example";
import * as P from "../lib/points";
import { newMessage, type Category } from "../lib/project";

function start(text: string, category: Category = "website") {
  const messages = [newMessage(text)];
  const analysis = buildAnalysis({ messages, category, type: "", language: "auto" }, null);
  const points = analysis.points.map(P.toEditable);
  const input: BriefInput = { title: "T", projectId: "PB-1", category, points, deliverables: P.deliverablesOf(analysis.points), messages, overview: null, order: SECTION_IDS };
  return { input, get: (id: string) => points.find((p) => p.id === id)!, analysis };
}
const swap = (i: BriefInput, id: string, f: (p: P.EditablePoint) => P.EditablePoint): BriefInput => ({ ...i, points: i.points.map((p) => (p.id === id ? f(p) : p)) });
const section = (i: BriefInput, id: SectionId) => buildBrief(i).sections.find((s) => s.id === id);
const TEXT = "Website for my cafe with a home page and a contact form. I don't need a blog. Budget is ₹15,000. Must follow our brand rules. Need it ASAP.";

describe("sections", () => {
  const { input } = start(TEXT);
  it("gives every decision one place", () => {
    const base = input.points[0];
    for (const d of DECISION_IDS) expect(CAN_ADD).toContain(sectionOf({ ...base, decision: d, value: "x", proposal: "" }));
  });
  it("shows every point exactly once, for every example", () => {
    for (const e of EXAMPLES) {
      const { input: i } = start(e.text, e.category);
      const names = buildBrief(i).sections.filter((s) => s.id !== "unresolved").flatMap((s) => s.lines).filter((l) => l.name);
      const shown = i.points.filter((p) => !(p.decision === "deliverables" && p.status === "confirmed"));
      expect(names).toHaveLength(shown.length);
    }
  });
  it("writes To be confirmed for what is open or empty", () => {
    expect(section(input, "deadline")!.lines).toContainEqual(expect.objectContaining({ name: "Deadline", value: "To be confirmed", open: true }));
    expect(section(input, "objectives")!.text).toBe("To be confirmed");
  });
  it("keeps the client's rules under Constraints", () => {
    expect(section(input, "constraints")!.lines[0]).toMatchObject({ value: "Must follow our brand rules", open: false });
  });
  it("names the message each detail came from", () => {
    expect(section(input, "budget")!.lines[0].source).toBe("“Budget is ₹15,000” (message 1, chat)");
  });
  it("leaves functional requirements out of a logo brief", () => {
    expect(section(start("I need a logo for my cafe", "design").input, "functional")).toBeUndefined();
  });
});

describe("out of scope", () => {
  it("holds only what the client ruled out", () => {
    const { input } = start(TEXT);
    expect(section(input, "outOfScope")!.lines.map((l) => l.value)).toEqual(["No blog"]);
    expect(section(input, "functional")!.lines.map((l) => l.value)).not.toContain("No blog");
  });
  it("doesn't exist if the client ruled nothing out", () => expect(section(start("Website for my cafe").input, "outOfScope")).toBeUndefined());
  it("a limit is not an exclusion", () => {
    const p = { ...start(TEXT).input.points[0], decision: "pages", value: "No more than 5 pages" };
    expect(sectionOf(p)).toBe("scope");
  });
  it("our idea to leave something out is only an assumption", () => {
    const { input } = start("Website for my cafe");
    const p = addRequirement({ section: "outOfScope", name: "App", value: "Mobile app", origin: "proposal", note: "" }, "1", "en", "website")!;
    const with1 = { ...input, points: [...input.points, p] };
    expect(section(with1, "outOfScope")).toBeUndefined();
    expect(section(with1, "assumptions")!.lines).toEqual([expect.objectContaining({ name: "App", value: "No mobile app" })]);
  });
});

describe("our ideas never look agreed", () => {
  const { input, get } = start(TEXT);
  const outside = (i: BriefInput) => briefText({ ...buildBrief(i), sections: buildBrief(i).sections.filter((s) => s.id !== "assumptions" && s.id !== "unresolved") });
  it("whatever is typed over a point", () => {
    for (const p of input.points) {
      const next = swap(input, p.id, (x) => P.editValue(x, "Zebra dashboard"));
      expect(outside(next)).not.toContain("Zebra");
      expect(section(next, "assumptions")!.lines).toContainEqual(expect.objectContaining({ value: "Zebra dashboard", open: true }));
    }
  });
  it("whatever is added as a suggestion, in every section", () => {
    for (const s of CAN_ADD) {
      const p = addRequirement({ section: s, name: "Extra", value: "Zebra", origin: "proposal", note: "" }, "1", "en", "website")!;
      expect(outside({ ...input, points: [...input.points, p] })).not.toMatch(/zebra/i);
    }
  });
  it("a reworded deliverable must mean the same", () => {
    const reword = (label: string) => ({ ...input, deliverables: input.deliverables.map((d) => ({ ...d, label })) });
    expect(outside(reword("Home"))).toContain("- Home");
    expect(outside(reword("Admin panel"))).not.toContain("Admin panel");
    expect(section(reword("Admin panel"), "assumptions")!.lines[0]).toMatchObject({ name: "Deliverable", value: "Admin panel" });
  });
  it("the overview uses confirmed details only", () => {
    const o = writeOverview(input.points);
    expect(o).toMatch(/^Website for the client's cafe\. It includes: Home page; Contact form\. Budget: ₹15,000\. Deadline: to be confirmed\./);
    expect(o).not.toMatch(/ASAP|blog/i);
    expect(section({ ...input, overview: "My words" }, "overview")!.text).toBe("My words (our wording)");
  });
  it("a changed budget leaves the overview too", () => {
    const next = swap(input, "budget", () => P.editValue(get("budget"), "₹50,000"));
    expect(writeOverview(next.points)).toContain("Budget: to be confirmed.");
  });
});

describe("adding and removing", () => {
  const { input, analysis } = start(TEXT);
  const add = (over = {}) => addRequirement({ section: "functional", name: "Live chat", value: "Live chat", origin: "reported", note: "Call, Monday", ...over }, "9", "en", "website");
  it("needs a name, a value, and a reason if the client said it", () => {
    expect(add({ note: " " })).toBeNull();
    expect(add({ name: "" })).toBeNull();
    expect(add({ value: "" })).toBeNull();
    expect(add()).toMatchObject({ status: "confirmed", origin: "reported", quote: null });
  });
  it("lands in the section the user chose", () => {
    for (const s of CAN_ADD) expect(sectionOf(add({ section: s })!)).toBe(s);
  });
  it("says who stands behind it", () => {
    expect(briefText(buildBrief({ ...input, points: [...input.points, add()!] }))).toContain("Live chat: Live chat (client told us)");
  });
  it("a removed point is gone, and a new check doesn't bring it back", () => {
    const next = swap(input, "budget", (p) => ({ ...p, removed: true }));
    expect(briefText(buildBrief(next))).not.toContain("15,000");
    const merged = P.mergeEdits([...next.points, add()!], analysis.points);
    expect(merged.find((p) => p.id === "budget")!.removed).toBe(true);
    expect(merged.filter(P.isAdded)).toHaveLength(1);
  });
});

describe("order", () => {
  it("moves one place, stops at the ends and loses nothing", () => {
    expect(move(SECTION_IDS, "scope", -1).slice(0, 3)).toEqual(["overview", "scope", "objectives"]);
    expect(move(SECTION_IDS, "overview", -1)).toBe(SECTION_IDS);
    expect(move(SECTION_IDS, "unresolved", 1)).toBe(SECTION_IDS);
    expect(new Set(move(SECTION_IDS, "budget", 1)).size).toBe(SECTION_IDS.length);
  });
  it("is used in the brief", () => {
    const { input } = start(TEXT);
    expect(buildBrief({ ...input, order: move(SECTION_IDS, "scope", -1) }).sections[1].id).toBe("scope");
  });
});
