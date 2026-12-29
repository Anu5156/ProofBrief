import { describe, expect, it } from "vitest";
import { arrange, count, guesses, isEdited, matches, select } from "../lib/view";
import type { EditablePoint } from "../lib/points";
import type { Message } from "../lib/project";

const q = (text: string, start: number, messageId = "m1") => ({ messageId, text, start, end: start + text.length });
function point(over: Partial<EditablePoint> & { id: string }): EditablePoint {
  const base = { field: over.id, value: "", status: "missing", quote: null, others: [], deliverables: [], resolved: {}, rejected: [], question: "?", reason: "", proposal: "", note: "", priority: 5, origin: "client", inferred: null, ambiguities: [], ...over };
  return { ...base, original: { ...base } } as unknown as EditablePoint;
}
const budget = point({ id: "budget", field: "Budget", status: "confirmed", value: "₹15,000", quote: q("Budget is ₹15,000", 40), priority: 1 });
const style = point({ id: "style", field: "Style", status: "unclear", quote: q("modern", 5), priority: 8 });
const date = point({ id: "deadline", field: "Deadline", quote: null, priority: 2 });
const all = [budget, style, date];
const names = { confirmed: "Confirmed", unclear: "Unclear", missing: "Missing" };
const messages = [{ id: "m1", text: "", source: "email", at: "" }] as unknown as Message[];

describe("filters", () => {
  it("shows one label at a time", () => {
    expect(select(all, "confirmed", "")).toEqual([budget]);
    expect(select(all, "unclear", "")).toEqual([style]);
    expect(select(all, "missing", "")).toEqual([date]);
    expect(select(all, "open", "")).toEqual([style, date]);
    expect(count(all, "open")).toBe(2);
  });
  it("finds points the user changed, including only the question", () => {
    expect(isEdited(style)).toBe(false);
    expect(isEdited({ ...style, question: "New?" })).toBe(true);
  });
  it("keeps the AI's guesses apart", () => {
    const g = point({ id: "features", inferred: "Online payment" } as never);
    expect(guesses([...all, g])).toEqual([g]);
    expect(select(all, "ai", "")).toEqual([]);
  });
});

describe("search", () => {
  it.each([["budget"], ["15000"], ["15,000"], ["BUDGET 15"], ["  "]])("%s finds the budget", (s) => expect(matches(budget, s)).toBe(true));
  it("needs every word", () => expect(matches(budget, "budget modern")).toBe(false));
  it("works with a filter", () => expect(select(all, "missing", "budget")).toEqual([]));
});

describe("sorting", () => {
  const ids = (by: "importance" | "message" | "label") => arrange(all, by, messages, names).map((g) => g.list.map((p) => p.id));
  it("importance puts open decisions first", () => expect(ids("importance")).toEqual([["deadline", "style", "budget"]]));
  it("message follows the client's words, then the unsaid ones", () => expect(ids("message")).toEqual([["style", "budget"], ["deadline"]]));
  it("label keeps the old order", () => expect(ids("label")).toEqual([["budget"], ["style"], ["deadline"]]));
  it("never loses a point", () => {
    for (const by of ["label", "topic", "importance", "message"] as const) {
      const pts = by === "topic" ? [] : all;
      expect(arrange(pts, by, messages, names).flatMap((g) => g.list)).toHaveLength(pts.length);
    }
  });
});
