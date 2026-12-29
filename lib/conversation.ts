import { askedFor, type DecisionId } from "./engine/checklist";
import { doubt, LEAD_IN } from "./engine/evidence";
import { HEDGE } from "./engine/lexicon";
import { sentenceCase } from "./engine/text";
import { keyOf, relabel, stepId, type EditablePoint } from "./points";
import { inOrder, type Category, type Message } from "./project";
import type { Quote, Status, TrailStep } from "./schema";

// Reads the messages as one conversation: what each message did, which question it answers,
// and how the project stood after it. The engine writes the trail. Nothing here changes a label.

/** Questions the user says they sent. */
/** `known` holds the messages that were already there. Times alone are too rough, because they have no seconds. */
export type Round = { at: string; known: string[]; items: { key: string; pointId: string; decision: string; field: string; text: string; status: Status }[] };

export type Effect = TrailStep & { point: EditablePoint; before: string; rejected: boolean };
export type Guess = { point: EditablePoint; words: string; start: number; end: number;
  /** "2. Pay online" names its question. A short reply to one question doesn't. */
  numbered: boolean;
};
export type Turn = {
  message: Message;
  number: number;
  effects: Effect[];
  /** Points whose question was sent before this message, and which it settled. */
  answers: EditablePoint[];
  /** Linked by the user. */
  linked: EditablePoint[];
  /** Looks like an answer, but the user must say so. */
  guesses: Guess[];
  /** "talk" for greetings and thanks, "nothing" if we found no project detail. */
  empty: "" | "talk" | "nothing";
};

const LINE = /^[ \t]*(?:q(?:uestion)?[ \t]*)?([1-9])[ \t]*[.):-][ \t]*(\S[^\n]*)$/gim;
const TALK = /^(?:(?:hi|hello|hey|hii+|good (?:morning|afternoon|evening|night)|thanks?(?: you)?(?: so much| a lot)?|thank you|ok(?:ay)?|sure|great|cool|noted|got it|fine|bye|see you|talk (?:to you )?(?:soon|later)|will reply (?:soon|later)|happy (?:new year|birthday|diwali)|how are you|namaste|dhanyavaad|dhanyavada|नमस्ते|धन्यवाद|शुक्रिया|ಧನ್ಯವಾದ(?:ಗಳು)?|ನಮಸ್ಕಾರ|\p{Extended_Pictographic}|\p{Emoji_Component})[\s,.!?🙏]*)+$/iu;
export const YES = /^\s*(?:yes|yeah|yep|yup|ok(?:ay)?|sure|correct|right|perfect|haan|haanji|ji|houdu|sari|हाँ|हां|जी|ठीक है|ಹೌದು|ಸರಿ)(?![\p{L}\p{M}\p{N}])/iu;

/** Whether this message came after the questions were sent. */
export const isReply = (m: Message, r: Round): boolean => !r.known.includes(m.id) && m.receivedAt >= r.at;

/** The point a sent question was about. Its key can change once the client has answered. */
const pointOf = (item: Round["items"][number], points: EditablePoint[]) =>
  points.find((p) => keyOf(p.original) === item.key) ?? points.find((p) => p.id === item.pointId);

/** `wrong` holds guesses the user has rejected, as "key|message". */
export const guessId = (p: EditablePoint, messageId: string): string => `${keyOf(p.original)}|${messageId}`;

export function readTurns(messages: Message[], points: EditablePoint[], rounds: Round[], wrong: string[] = []): Turn[] {
  const ordered = inOrder(messages);
  return ordered.map((message, i): Turn => {
    const effects = points.flatMap((point): Effect[] => {
      const at = point.original.trail.findIndex((s) => s.messageId === message.id);
      if (at < 0) return [];
      const step = point.original.trail[at];
      const earlier = point.original.trail.slice(0, at).filter((s) => !point.rejected.includes(stepId(s)));
      return [{ ...step, point, before: earlier.at(-1)?.value ?? "", rejected: point.rejected.includes(stepId(step)) }];
    });
    const linked = points.filter((p) => p.origin === "answered" && p.quote?.messageId === message.id);
    const sent = rounds.filter((r) => isReply(message, r)).reverse();
    const asked = new Set(sent.flatMap((r) => r.items.flatMap((x) => pointOf(x, points) ?? [])));
    const answers = effects
      .filter((e) => asked.has(e.point) && !e.rejected && e.point.status === "confirmed" && e.status === "confirmed" && (e.kind !== "repeated"))
      .map((e) => e.point);

    // The last round before this message, if no other message has come in between.
    const round = sent[0];
    const first = round && !ordered.slice(0, i).some((m) => isReply(m, round));
    const guesses: Guess[] = [];
    const guess = (item: Round["items"][number] | undefined, start: number, end: number, numbered: boolean) => {
      const point = item && pointOf(item, points);
      const words = message.text.slice(start, end).trim();
      if (!point || point.status === "confirmed" || !words || wrong.includes(guessId(point, message.id)) || answers.includes(point) || guesses.some((g) => g.point === point)) return;
      const from = message.text.indexOf(words, start);
      guesses.push({ point, words, start: from, end: from + words.length, numbered });
    };
    if (round) {
      // "2. They should pay online" answers our second question.
      for (const m of message.text.matchAll(LINE)) guess(round.items[Number(m[1]) - 1], m.index + m[0].length - m[2].length, m.index + m[0].length, true);
      const talk = TALK.test(message.text.trim()) && !YES.test(message.text);
      if (!guesses.length && first && round.items.length === 1 && message.text.length <= 300 && !talk) guess(round.items[0], 0, message.text.length, false);
    }
    const found = effects.length + linked.length + guesses.length;
    return { message, number: i + 1, effects, answers, linked, guesses, empty: found ? "" : TALK.test(message.text.trim()) ? "talk" : "nothing" };
  });
}

/** The parts of a message a user can pick as an answer: each line or sentence, then the whole message. */
export function pieces(text: string): Quote["text"][] {
  const out: string[] = [];
  for (const line of text.split("\n")) {
    const plain = line.replace(/^\s*(?:q(?:uestion)?\s*)?\d[.):-]\s*/i, "");
    for (const part of plain.split(/(?<=[.!?।])\s+/)) if (/[\p{L}\p{N}]/u.test(part)) out.push(part.trim());
  }
  const all = text.trim();
  return [...new Set(all.length <= 300 ? [...out, all] : out)].filter((x) => x.length <= 300);
}

/**
 * Why these words can't settle the point, or "" if they can.
 * A linked answer goes through the same checks as everything else. "Yes" only agrees to our own suggestion.
 */
export function whyNot(p: EditablePoint, value: string, words: string, message: string): string {
  const v = value.trim();
  if (!v) return "Write what the client decided.";
  const start = message.indexOf(words);
  if (!words || start < 0) return "Those words aren't in the message.";
  const unsure = HEDGE.exec(words);
  if (unsure) return `“${unsure[0].trim()}” shows this isn't decided yet.`;
  if (p.proposal && YES.test(words) && v === p.proposal) return "";
  const problem = doubt(
    { message: 0, decision: p.decision as DecisionId, field: p.field, value: v, quote: words, clear: true, reason: "", question: "", deliverables: [] },
    { text: words, start, end: start + words.length }, message);
  return problem?.reason ?? "";
}

/** How an answer is written in the brief: "They should pay online" becomes "Pay online". */
export const answerValue = (p: EditablePoint, words: string): string =>
  p.proposal && YES.test(words) ? p.proposal : sentenceCase(words.trim().replace(/[.!\s]+$/, "").replace(LEAD_IN, ""));

export const link = (p: EditablePoint, value: string, answer: Quote, number: number): EditablePoint =>
  relabel(p, { to: "answered", value, answer, note: `“${answer.text}” in message ${number}` });

/**
 * Fills in the replies that name their question by number and pass every evidence check.
 * All other matches wait for the user.
 */
export function linkNumbered(messages: Message[], points: EditablePoint[], rounds: Round[], wrong: string[]) {
  const done: { point: EditablePoint; number: number; words: string }[] = [];
  let now = points;
  for (const t of readTurns(messages, points, rounds, wrong)) for (const g of t.guesses) {
    const value = answerValue(g.point, g.words);
    if (!g.numbered || done.some((d) => d.point.id === g.point.id) || whyNot(g.point, value, g.words, t.message.text)) continue;
    const next = link(g.point, value, { messageId: t.message.id, text: g.words, start: g.start, end: g.end }, t.number);
    now = now.map((p) => (p.id === next.id ? next : p));
    done.push({ point: next, number: t.number, words: g.words });
  }
  return { points: now, done };
}

export type Snapshot = Map<string, { field: string; status: Status; value: string }>;

/** How the project stood after this many messages, as ProofBrief read it. */
export function stateAfter(count: number, messages: Message[], points: EditablePoint[], category: Category): Snapshot {
  const seen = new Set(inOrder(messages).slice(0, count).map((m) => m.id));
  const out: Snapshot = new Map();
  const spoken = new Set<string>();
  for (const p of points) {
    const step = p.original.trail.filter((s) => seen.has(s.messageId) && !p.rejected.includes(stepId(s))).at(-1);
    if (!step) continue;
    spoken.add(p.decision);
    out.set(keyOf(p.original), { field: p.field, status: step.status, value: step.value });
  }
  // Nobody had mentioned these yet.
  for (const d of askedFor(category)) if (!spoken.has(d.id)) out.set(`${d.id}?`, { field: d.field, status: "missing", value: "" });
  return out;
}

/** How it stands now, with everything the user changed. */
export const stateNow = (points: EditablePoint[]): Snapshot =>
  new Map(points.map((p) => [!p.quote && !p.original.quote && p.status === "missing" ? `${p.id}?` : keyOf(p.original), { field: p.field, status: p.status, value: p.status === "confirmed" ? p.value : "" }]));

export type Difference = { field: string; kind: "added" | "settled" | "changed" | "reopened" | "gone"; before: string; after: string };
const say = (x: { status: Status; value: string } | undefined) => (!x || x.status === "missing" ? "Not mentioned" : x.status === "unclear" ? "Unclear" : x.value);

export function difference(a: Snapshot, b: Snapshot): Difference[] {
  const out: Difference[] = [];
  const used = new Set<string>();
  for (const [key, now] of b) {
    // A decision that nobody had mentioned has a "?" key. It is the same line once somebody does.
    const id = key.split(":")[0];
    const old = a.has(key) ? key : a.has(`${id}?`) && !used.has(`${id}?`) ? `${id}?` : a.has(id) ? id : "";
    if (old) used.add(old);
    const was = a.get(old);
    if (was && was.status === now.status && was.value === now.value) continue;
    if (!was && now.status === "missing") continue;
    out.push({
      field: now.field, before: say(was), after: say(now),
      kind: !was || was.status === "missing" ? "added" : now.status === "missing" ? "gone" : was.status !== "confirmed" && now.status === "confirmed" ? "settled" : was.status === "confirmed" && now.status !== "confirmed" ? "reopened" : "changed",
    });
  }
  for (const [key, was] of a) if (!b.has(key) && !used.has(key) && was.status !== "missing") out.push({ field: was.field, kind: "gone", before: say(was), after: "Not in the brief" });
  return out;
}

export const tally = (s: Snapshot) => {
  const n = (x: Status) => [...s.values()].filter((v) => v.status === x).length;
  return { confirmed: n("confirmed"), unclear: n("unclear"), missing: n("missing") };
};
