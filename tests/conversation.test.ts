import { describe, expect, it } from "vitest";
import { difference, pieces, readTurns, stateAfter, stateNow, tally, whyNot, type Round } from "../lib/conversation";
import { buildAnalysis } from "../lib/engine/analyze";
import { EXAMPLES } from "../lib/example";
import * as P from "../lib/points";
import { newMessage, type Message } from "../lib/project";
import { quotesMatch } from "../lib/schema";

const at = (i: number) => `2026-12-29T1${i}:00`;
const chat = (...texts: string[]): Message[] => texts.map((t, i) => newMessage(t, "chat", at(i)));
const run = (messages: Message[]) => buildAnalysis({ messages, category: "website", type: "", language: "en" }, null).points;
const read = (...texts: string[]) => {
  const messages = chat(...texts);
  const points = run(messages).map(P.toEditable);
  return { messages, points, get: (id: string) => points.find((p) => p.id === id)!, turns: (r: Round[] = []) => readTurns(messages, points, r) };
};
const trail = (id: string, ...texts: string[]) => read(...texts).get(id).trail.map((s) => s.kind);

describe("what each message does", () => {
  it.each<[string, string, string[], string[], string, string]>([
    ["repeats", "features", ["Website with a contact form", "Don't forget the contact form!"], ["new", "repeated"], "confirmed", "Contact form"],
    ["clarifies a date", "deadline", ["Website, need it ASAP", "15 January 2027"], ["new", "clarified"], "confirmed", "15 January 2027"],
    ["clarifies a word", "quality", ["Site must be fast", "fast, under 3 seconds"], ["new", "clarified"], "confirmed", "Fast, under 3 seconds"],
    ["updates money", "budget", ["Website. Budget is ₹15,000", "Actually the budget is ₹20,000"], ["new", "updated"], "confirmed", "₹20,000"],
    ["updates a number", "quantities", ["Website for a shop, 50 products", "Sorry, 80 products"], ["new", "updated"], "confirmed", "80 products"],
    ["removes", "features", ["Website with a photo gallery", "We don't need the photo gallery anymore"], ["new", "removed"], "confirmed", "No photo gallery"],
    ["removes with a verb", "features", ["Website with a newsletter", "Drop the newsletter"], ["new", "removed"], "confirmed", "No newsletter"],
    ["keeps what must not be dropped", "features", ["Website with a newsletter", "Don't drop the newsletter"], ["new", "repeated"], "confirmed", "Newsletter"],
    ["adds back", "features", ["Website. No blog.", "Please add a blog"], ["new", "updated"], "confirmed", "Blog"],
    ["contradicts", "budget", ["Website. Budget is ₹15,000", "The budget is ₹20,000"], ["new", "contradicted"], "unclear", ""],
    ["a late reply is not a change", "budget", ["Website. Budget is ₹15,000", "Sorry for the late reply. The budget is ₹20,000"], ["new", "contradicted"], "unclear", ""],
    ["settles a contradiction", "budget", ["Website. Budget is ₹15,000", "The budget is ₹20,000", "Final budget is ₹18,000"], ["new", "contradicted", "updated"], "confirmed", "₹18,000"],
    ["puts a date in doubt", "deadline", ["Website by 15 January 2027", "Actually we need it sooner, ASAP"], ["new", "contradicted"], "unclear", ""],
    ["stays unclear", "deadline", ["Website ASAP", "Really, as soon as possible"], ["new", "unclear"], "unclear", ""],
  ])("%s", (_name, id, texts, kinds, status, value) => {
    const p = read(...texts).get(id);
    expect(p.trail.map((s) => s.kind)).toEqual(kinds);
    expect(p).toMatchObject({ status, value });
  });
  it("takes one page out of a list and keeps the rest", () => {
    const { points } = read("Website with a home page and a contact page", "Please remove the contact page");
    const pages = points.filter((p) => p.decision === "pages").map((p) => p.value);
    expect(pages).toEqual(["Home page", "No contact page"]);
    expect(P.deliverablesOf(points).map((d) => d.label)).toEqual(["Home page"]);
  });
  it("follows the order of messages, not the order of findings", () => expect(trail("budget", "Budget is ₹20,000 for a site", "Changed: budget is ₹10,000")).toEqual(["new", "updated"]));
  it("the last step always matches the label, and every quote is real", () => {
    const texts = EXAMPLES.slice(0, 5).map((e) => e.text);
    const { messages, points } = read(...texts, "Actually the budget is ₹9,000", "Drop the blog", "Thanks!");
    expect(quotesMatch(messages, points.map((p) => p.original))).toBe(true);
    for (const p of points) if (p.quote) {
      expect(p.trail.at(-1)).toMatchObject({ status: p.status, value: p.value });
      for (const s of p.trail) expect(messages.find((m) => m.id === s.messageId)!.text.slice(s.start, s.start + s.words.length)).toBe(s.words);
    }
  });
});

describe("answers", () => {
  const texts = ["Website for my shop ASAP. Customers can order cakes.", "1. They should pay online\n2. 15 January 2027\n3. soon"];
  const round = (r: ReturnType<typeof read>, ...ids: string[]): Round => ({ at: "2026-12-29T10:00", known: [r.messages[0].id], items: ids.map((id) => ({ key: P.keyOf(r.get(id).original), pointId: id, decision: r.get(id).decision, status: r.get(id).status, field: r.get(id).field, text: "?" })) });

  it("matches numbered replies to the questions that were sent", () => {
    const r = read(...texts);
    const [, reply] = r.turns([round(r, "features", "deadline", "text")]);
    expect(reply.answers.map((p) => p.id)).toEqual(["deadline"]);
    expect(reply.guesses.map((g) => [g.point.id, g.words])).toEqual([["features", "They should pay online"], ["text", "soon"]]);
  });
  it("a short reply to one question is a guess, and never more than that", () => {
    const r = read(texts[0], "Pay online");
    expect(r.turns([round(r, "features")])[1].guesses).toHaveLength(1);
    expect(r.get("features").status).toBe("unclear");
    expect(r.turns()[1].guesses).toHaveLength(0);
  });
  it("tells small talk from messages it can't place", () => {
    const r = read(texts[0], "Thanks! Good morning 🙏", "My cousin got married yesterday");
    expect(r.turns().map((t) => t.empty)).toEqual(["", "talk", "nothing"]);
    expect(r.turns([round(r, "features")])[1].guesses).toEqual([]);
  });
  it("a linked answer goes through the same checks", () => {
    const r = read(...texts);
    const m = r.messages[1].text;
    expect(whyNot(r.get("features"), "They should pay online", "They should pay online", m)).toBe("");
    expect(whyNot(r.get("features"), "Pay by UPI", "They should pay online", m)).toContain("upi");
    expect(whyNot(r.get("deadline"), "soon", "soon", m)).not.toBe("");
    expect(whyNot(r.get("features"), "x", "not in there", m)).toContain("aren't in the message");
    expect(whyNot(r.get("features"), "Pay online", "maybe pay online", "maybe pay online")).toContain("maybe");
  });
  it("yes only agrees to our own suggestion", () => {
    const p = P.relabel(read(...texts).get("text"), { to: "proposal", value: "Client writes the text" });
    expect(whyNot(p, "Client writes the text", "Yes, fine", "Yes, fine")).toBe("");
    expect(whyNot({ ...p, proposal: "" }, "Client writes the text", "Yes, fine", "Yes, fine")).not.toBe("");
    expect(whyNot(p, "Client writes the text", "Yes maybe", "Yes maybe")).not.toBe("");
  });
  it("stays when messages are added, and goes when its message goes", () => {
    const r = read(...texts);
    const answer = { messageId: r.messages[1].id, text: "They should pay online", start: 3, end: 25 };
    const linked = r.points.map((p) => (p.id === "features" ? P.relabel(p, { to: "answered", value: "They should pay online", note: "x", answer }) : p));
    const find = (list: P.EditablePoint[]) => list.find((p) => p.id === "features")!;
    expect(find(linked)).toMatchObject({ status: "confirmed", origin: "answered", quote: answer });
    expect(find(P.mergeEdits(linked, run([...r.messages, newMessage("Thanks", "chat", at(5))]), [...r.messages, { id: "x" }]))).toMatchObject({ origin: "answered", quote: answer });
    expect(find(P.mergeEdits(linked, run([r.messages[0]]), [r.messages[0]]))).toMatchObject({ status: "unclear", origin: "client" });
    expect(P.provenBy(linked, answer.messageId).map((p) => p.id)).toContain("features");
    expect(P.relabel(find(linked), { to: "original" }).quote).toEqual(r.get("features").quote);
    expect(P.editValue(find(linked), "They should pay by cheque")).toMatchObject({ status: "unclear", quote: r.get("features").quote });
  });
  it("offers only real parts of the message", () => {
    const text = "1. Pay online. By UPI!\n\nसब ठीक है। धन्यवाद";
    for (const x of pieces(text)) expect(text).toContain(x);
    expect(pieces(text).slice(0, 2)).toEqual(["Pay online.", "By UPI!"]);
  });
});

describe("comparing states", () => {
  const r = read("Website with a newsletter ASAP. Budget is ₹15,000", "Actually the budget is ₹20,000. 15 January 2027", "Drop the newsletter. Add a contact form");
  const after = (n: number) => stateAfter(n, r.messages, r.points, "website");
  const show = (a: number, b: number) => difference(after(a), after(b)).map((d) => `${d.field}: ${d.kind}, ${d.before} > ${d.after}`);
  it("says what each message changed", () => {
    expect(show(1, 2).sort()).toEqual(["Budget: changed, ₹15,000 > ₹20,000", "Deadline: settled, Unclear > 15 January 2027"]);
    expect(show(2, 3)).toEqual(expect.arrayContaining(["Newsletter: changed, Newsletter > No newsletter", "Contact form: added, Not mentioned > Contact form"]));
    expect(show(2, 2)).toEqual([]);
  });
  it("an earlier state is what we would have read back then", () => {
    for (const n of [1, 2, 3]) {
      const then = run(r.messages.slice(0, n));
      const count = (s: string) => then.filter((p) => p.status === s).length;
      expect(tally(after(n))).toEqual({ confirmed: count("confirmed"), unclear: count("unclear"), missing: count("missing") });
    }
  });
  it("the last state and now are the same until the user changes something", () => {
    expect(difference(after(3), stateNow(r.points))).toEqual([]);
    const mine = r.points.map((p) => (p.id === "text" ? P.relabel(p, { to: "confirmed", origin: "reported", value: "Client writes it", note: "Call" }) : p));
    expect(difference(after(3), stateNow(mine))).toEqual([{ field: "Text and content", kind: "added", before: "Not mentioned", after: "Client writes it" }]);
  });
});
