import { describe, expect, it } from "vitest";
import { buildAnalysis } from "../lib/engine/analyze";
import { DECISION_IDS } from "../lib/engine/checklist";
import { IMPACT, LEVEL_IDS } from "../lib/engine/impact";
import { EXAMPLES } from "../lib/example";
import type { Language } from "../lib/language";
import * as P from "../lib/points";
import { newMessage, type Category } from "../lib/project";
import { buildQuestions, MOST, pick, writeMessage, type Choice, type MessageInput } from "../lib/questions";

const points = (text: string | string[], category: Category = "website") =>
  buildAnalysis({ messages: [text].flat().map((t) => newMessage(t)), category, type: "", language: "auto" }, null).points.map(P.toEditable);
const ask = (text: string | string[], category?: Category) => buildQuestions(points(text, category), "en");
const SHOP = "Website for my shop ASAP. Customers can order cakes. Modern look. Budget is ₹15,000.";
const input = (over: Partial<MessageInput> = {}): MessageInput => ({ questions: pick(ask(SHOP), {}), channel: "whatsapp", tone: "friendly", language: "en", clientName: "", yourName: "", title: "Website for the client's shop", ...over });

describe("which questions", () => {
  it("each one belongs to open points, and every open point is covered once", () => {
    for (const e of EXAMPLES) {
      const all = points(e.text, e.category);
      const qs = buildQuestions(all, "en");
      const linked = qs.flatMap((q) => [q.point, ...q.also]);
      expect(linked.every((p) => p.status !== "confirmed")).toBe(true);
      expect(linked.map((p) => p.id).sort()).toEqual(all.filter((p) => p.status !== "confirmed").map((p) => p.id).sort());
      expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length);
      expect(new Set(qs.map((q) => q.text.toLowerCase())).size).toBe(qs.length);
    }
  });
  it("never asks about a confirmed point", () => {
    expect(ask(SHOP).map((q) => q.point.id)).not.toContain("budget");
    const settled = points(SHOP).map((p) => (p.id === "deadline" ? P.relabel(p, { to: "confirmed", origin: "reported", value: "5 May", note: "Call" }) : p));
    expect(buildQuestions(settled, "en").map((q) => q.point.id)).not.toContain("deadline");
  });
  it("joins two points that need the same answer", () => {
    const all = points(SHOP).map((p) => (p.id === "text" ? { ...p, question: "Who sends the photos?" } : p.id === "images" ? { ...p, question: "who sends  the photos?" } : p));
    const q = buildQuestions(all, "en").filter((x) => /photos/.test(x.text));
    expect(q).toHaveLength(1);
    expect(q[0].also.map((p) => p.id)).toEqual(["images"]);
  });
  it("warns if the user's own wording asks for something already answered", () => {
    const all = points(SHOP).map((p) => (p.id === "text" ? { ...p, question: "What is your budget?" } : p));
    expect(buildQuestions(all, "en").find((q) => q.point.id === "text")!.answered).toBe("Budget: ₹15,000");
    expect(ask(SHOP).every((q) => q.answered === "")).toBe(true);
  });
});

describe("order", () => {
  it("every decision has a level and a reason", () => {
    for (const d of DECISION_IDS) expect(IMPACT[d].why.length).toBeGreaterThan(10);
  });
  it("puts what blocks the work first", () => {
    const qs = ask(SHOP);
    expect(qs[0]).toMatchObject({ level: "critical", blocks: true });
    expect(qs.map((q) => q.point.id).indexOf("features")).toBeLessThan(qs.map((q) => q.point.id).indexOf("deadline"));
    expect(qs.map((q) => LEVEL_IDS.indexOf(q.level))).toEqual(qs.map((q) => LEVEL_IDS.indexOf(q.level)).sort());
  });
  it("asks for the answer that others depend on first", () => {
    const qs = buildQuestions(points("hello, can you help me", "website"), "en");
    const at = (id: string) => qs.findIndex((q) => q.point.id === id);
    expect(at("project")).toBe(0);
    expect(qs[at("features")].after).toEqual(["Project"]);
    for (const q of qs) for (const p of qs) if (IMPACT[q.point.decision as "text"].after?.includes(p.point.decision as "text")) expect(qs.indexOf(p)).toBeLessThan(qs.indexOf(q));
  });
  it("two different budgets are critical", () => {
    const q = ask([SHOP, "The budget is ₹20,000."]).find((x) => x.point.id === "budget")!;
    expect(q).toMatchObject({ level: "critical", followUp: "" });
    expect(q.why).toContain("two different answers");
  });
});

describe("at most five", () => {
  const qs = ask("hello, can you help me with a website");
  it("picks five, and never more, whatever is ticked", () => {
    expect(qs.length).toBeGreaterThan(MOST);
    expect(pick(qs, {})).toHaveLength(MOST);
    const all: Record<string, Choice> = Object.fromEntries(qs.map((q) => [q.id, "on" as const]));
    expect(pick(qs, all)).toHaveLength(MOST);
  });
  it("the user's tick wins over ours, and off means off", () => {
    const last = qs.at(-1)!;
    expect(pick(qs, { [last.id]: "on" })).toContain(last);
    expect(pick(qs, { [last.id]: "on" })).toHaveLength(MOST);
    expect(pick(qs, { [qs[0].id]: "off" })).toHaveLength(MOST - 1);
    expect(pick(qs, { [qs[0].id]: "removed" })).not.toContain(qs[0]);
  });
  it("skips an empty question", () => {
    const blank = points("Website").map((p) => ({ ...p, question: " " }));
    expect(pick(buildQuestions(blank, "en"), {})).toEqual([]);
  });
});

describe("messages", () => {
  it("contain exactly the chosen questions, in every style and language", () => {
    for (const e of EXAMPLES) for (const language of ["en", "hi", "kn"] as Language[]) for (const channel of ["whatsapp", "email"] as const) for (const tone of ["friendly", "formal"] as const) {
      const questions = pick(buildQuestions(points(e.text, e.category), language), {});
      const text = writeMessage(input({ questions, language, channel, tone, clientName: "Asha", yourName: "Anushka" }));
      for (const q of questions) expect(text.split(q.text)).toHaveLength(2);
      expect(text).toContain("Asha");
      expect(text.trimEnd().endsWith("Anushka")).toBe(true);
      expect(text).not.toMatch(/undefined|null|the client/i);
    }
  });
  it("WhatsApp is shorter than email, and only email has a subject", () => {
    const [w, e] = [writeMessage(input()), writeMessage(input({ channel: "email" }))];
    expect(w.length).toBeLessThan(e.length);
    expect(w).not.toContain("Subject");
    expect(e).toMatch(/^Subject: A few questions about your project: Website for your shop\n\nHi!\n/);
  });
  it("friendly and formal are different", () => {
    expect(writeMessage(input({ clientName: "Asha" }))).toMatch(/^Hi Asha!/);
    expect(writeMessage(input({ clientName: "Asha", tone: "formal", channel: "email" }))).toMatch(/Dear Asha,[\s\S]*Yours sincerely,$/);
  });
  it("one question has no number, and none means no message", () => {
    expect(writeMessage(input({ questions: input().questions.slice(0, 1) }))).not.toContain("1.");
    expect(writeMessage(input({ questions: [] }))).toBe("");
  });
});
