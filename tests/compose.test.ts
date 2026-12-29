import { describe, expect, it } from "vitest";
import { compose, FORMATS, KIND_IDS, TONES, type Facts, type Input } from "../lib/compose";

const facts: Facts = {
  title: "Cake shop",
  confirmed: [{ field: "Budget", value: "₹15,000" }],
  questions: ["When do you need it?"],
  open: ["Deadline"],
  ideas: [{ field: "Style", value: "Dark green" }],
  changes: [{ field: "Deadline", before: "5 March", after: "1 March" }],
  request: null,
  scopeSaved: true,
  deliverables: [{ name: "Home page", done: true }, { name: "Order form", done: false }],
};
const base: Input = { kind: "summary", format: "whatsapp", tone: "friendly", language: "en", facts, clientName: "", yourName: "", meeting: { date: "", decided: "Use green", next: "" } };
const body = (patch: Partial<Input>) => {
  const d = compose({ ...base, ...patch });
  if ("empty" in d) throw new Error(d.empty);
  return d;
};

describe("messages", () => {
  for (const language of ["en", "hi", "kn"] as const) {
    it(`writes every kind, format and tone in ${language}`, () => {
      for (const kind of KIND_IDS) for (const format of Object.keys(FORMATS) as Input["format"][]) for (const tone of Object.keys(TONES) as Input["tone"][]) {
        const d = body({ kind, format, tone, language });
        expect(d.body).not.toMatch(/undefined|null|\[object/);
        expect(d.subject === "").toBe(format === "whatsapp");
      }
    });
  }
  it("never writes an idea or an open point as confirmed", () => {
    for (const kind of ["approval", "requirements", "kickoff", "reply"] as const) expect(body({ kind }).body).not.toContain("Dark green");
    expect(body({ kind: "summary" }).body).toContain("not agreed yet");
    expect(body({ kind: "requirements" }).body).not.toContain("Deadline");
  });
  it("lists only finished work as handed over", () => {
    const [handed, later] = body({ kind: "delivery" }).body.split("*Not finished yet*");
    expect(handed).toContain("Home page");
    expect(handed).not.toContain("Order form");
    expect(later).toContain("Order form");
  });
  it("is shortest when concise", () => {
    for (const kind of KIND_IDS) expect(body({ kind, tone: "concise" }).body.length).toBeLessThan(body({ kind }).body.length);
  });
  it("says why there is nothing to write", () => {
    const none: Facts = { ...facts, confirmed: [], questions: [], open: [], changes: [], scopeSaved: false, deliverables: [] };
    for (const kind of KIND_IDS) expect(compose({ ...base, kind, facts: none, meeting: { date: "", decided: " ", next: "" } })).toHaveProperty("empty");
  });
  it("writes a numbered change request, with only the user's own words about price", () => {
    const d = body({ kind: "change", facts: { ...facts, request: { id: "CR-002", rows: facts.changes, effect: "" } } });
    expect(d.body).toContain("CR-002");
    expect(d.body).not.toMatch(/Effect on time|owe|charge|breach/i);
  });
});
