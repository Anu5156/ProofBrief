import { isReply, whyNot, answerValue, type Effect, type Round, type Turn } from "./conversation";
import { findVague } from "./engine/ambiguity";
import { AMOUNT, FULL_DATE, HEDGE } from "./engine/lexicon";
import { FOLLOW_UPS } from "./engine/impact";
import type { DecisionId } from "./engine/checklist";
import { ask, ASK_ABOUT } from "./engine/phrases";
import type { Language } from "./language";
import { keyOf, type EditablePoint } from "./points";
import type { Category } from "./project";
import type { Status } from "./schema";

// One round: the questions we sent, what came back, and what to ask next.

export type Outcome = "answered" | "partly" | "open";
export type Answer = {
  field: string;
  asked: string;
  /** Null if the point is no longer in the project. */
  point: EditablePoint | null;
  outcome: Outcome;
  before: Status;
  after: Status;
  value: string;
  /** The client's words, and the message they are in. */
  words: string;
  number: number;
  /** What is still missing from the answer. */
  reason: string;
  /** What to ask next. Empty if nothing is needed. */
  next: string;
  /** True if `next` must be answered before the point is settled. */
  needed: boolean;
};
export type Report = { round: Round; replies: Turn[]; answers: Answer[]; /** Things the client changed without being asked. */ others: { turn: Turn; effect: Effect }[] };

const short = (s: string) => (s.length > 60 ? `${s.slice(0, 57).trimEnd()}…` : s).replace(/[.!\s]+$/, "");

/** A question about what is still unclear in this answer, not the old question again. */
export function followUp(p: EditablePoint, words: string, language: Language): string {
  const hedge = HEDGE.test(words);
  if (hedge) return ASK_ABOUT.decided[language](short(words));
  if (p.decision === "deadline" && !FULL_DATE.test(words)) return ASK_ABOUT.date[language](short(words));
  if (p.decision === "budget" && !AMOUNT.test(words)) return ASK_ABOUT.amount[language]();
  const vague = findVague(words).find((v) => !v.settled);
  if (vague?.term.about) return ASK_ABOUT[vague.term.about][language](vague.word);
  return p.question;
}

export function reportOn(rounds: Round[], turns: Turn[], points: EditablePoint[], language: Language, category: Category): Report[] {
  return rounds.map((round, r): Report => {
    const later = rounds[r + 1];
    // A reply belongs to the last round before it.
    const replies = turns.filter((t) => isReply(t.message, round) && !(later && isReply(t.message, later)));
    const answers = round.items.map((item): Answer => {
      const point = points.find((p) => keyOf(p.original) === item.key) ?? points.find((p) => p.id === item.pointId) ?? null;
      const base = { field: item.field, asked: item.text, point, before: item.status, after: point?.status ?? item.status, value: point?.status === "confirmed" ? point.value : "" };
      const none: Answer = { ...base, outcome: "open", words: "", number: 0, reason: "", next: item.text, needed: true };
      if (!point) return { ...none, outcome: "answered", reason: "This point is no longer in the project.", next: "", needed: false };

      if (point.status === "confirmed") {
        const from = replies.find((t) => t.message.id === point.quote?.messageId);
        const words = from && (point.origin === "client" || point.origin === "answered") ? point.quote!.text : "";
        // "What must work, and who will approve it?" asks for two things.
        const approver = item.decision === "done" && item.text === ask("done", language, category) && !points.some((p) => p.decision === "approval" && p.status === "confirmed");
        const next = approver ? ask("approval", language, category) : (point.extra ? "" : (FOLLOW_UPS[point.decision as DecisionId]?.[language] ?? ""));
        return { ...base, outcome: approver ? "partly" : "answered", words, number: from?.number ?? 0, reason: approver ? "They didn't say who approves the work." : words ? "" : "Settled outside this reply.", next, needed: approver };
      }
      for (const t of replies) {
        const guess = t.guesses.find((g) => g.point === point);
        const effect = t.effects.find((e) => e.point === point && !e.rejected);
        const words = guess?.words ?? effect?.words;
        if (!words) continue;
        const problem = guess ? whyNot(point, answerValue(point, words), words, t.message.text) : point.reason;
        return { ...base, outcome: "partly", words, number: t.number, reason: problem || "Check that these words answer the question, then accept them.", next: problem ? followUp(point, words, language) : "", needed: !!problem };
      }
      return none;
    });
    const asked = new Set(answers.map((a) => a.point));
    const others = replies.flatMap((turn) => turn.effects.filter((e) => !asked.has(e.point) && e.kind !== "repeated").map((effect) => ({ turn, effect })));
    return { round, replies, answers, others };
  });
}
