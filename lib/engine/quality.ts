import { DECISION_IDS } from "./checklist";
import type { Candidate } from "./types";
import type { Point } from "../schema";

// The last checks on a result. Plain code, so the same input always gives the same answer.

const flat = (s: string) => s.toLocaleLowerCase().replace(/\s+/g, " ").trim();

/** The same suggestion twice is one suggestion. */
export function dedupe(candidates: Candidate[]): { kept: Candidate[]; duplicates: number } {
  const seen = new Set<string>();
  const kept = candidates.filter((c) => {
    const key = JSON.stringify([c.message, c.decision, flat(c.quote), flat(c.value)]);
    return !seen.has(key) && !!seen.add(key);
  });
  return { kept, duplicates: candidates.length - kept.length };
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DATES: [RegExp, (m: RegExpMatchArray) => [number, number, number]][] = [
  [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\b(?:,?\\s+(\\d{4}))?`, "gi"), (m) => [Number(m[1]), MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()), Number(m[3] ?? 0)]],
  [new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\s*(?:days?|weeks?|pages?))(?:,?\\s+(\\d{4}))?`, "gi"), (m) => [Number(m[2]), MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()), Number(m[3] ?? 0)]],
  [/(?<![\d/.-])(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?![\d/.-])/g, (m) => [Number(m[1]), Number(m[2]) - 1, Number(m[3])]],
];

/** A date that isn't in any calendar, such as 31 February. Empty if there is none. */
export function impossibleDate(text: string): string {
  for (const [pattern, read] of DATES) {
    for (const m of text.matchAll(pattern)) {
      const [day, month, year] = read(m);
      // Without a year, a leap year is assumed, so 29 February is allowed.
      if (month < 0 || month > 11 || day < 1 || day > new Date(year || 2028, month + 1, 0).getDate()) return m[0];
    }
  }
  return "";
}

/** The client ruled out paying online. "Pay at the shop" alone doesn't, because both can be offered. */
const NO_ONLINE = /\b(?:no|not|don['’]?t|do not)\b[^.,;\n]{0,25}\bonline payments?\b|\bcash (?:on delivery )?only\b|\bonly cash\b/i;
const GATEWAY = /razorpay|stripe|paypal|paytm|phonepe|google pay|payment gateway/i;

/** A confirmed point that fails here goes back to Unclear, with the reason. It is never dropped. */
export function guard(points: Point[], messages: string[] = []): { points: Point[]; held: number } {
  const cancelled = messages.map((m) => NO_ONLINE.exec(m)?.[0]).find(Boolean);
  let held = 0;
  const out = points.map((p): Point => {
    if (p.status !== "confirmed" || !p.quote) return p;
    if (cancelled && p.decision === "integrations" && GATEWAY.test(p.quote.text)) {
      held++;
      return {
        ...p, status: "unclear", value: "",
        reason: `The client also wrote “${cancelled}”, so this may be cancelled.`,
        question: `You mentioned ${p.quote.text}, and also wrote “${cancelled}”. Do you still want online payment?`.slice(0, 300),
        checks: p.checks && { ...p.checks, definite: false },
      };
    }
    const date = impossibleDate(p.quote.text);
    // Numbers are already compared with the quote by check 2.
    if (!date) return p;
    held++;
    return {
      ...p, status: "unclear", value: "",
      reason: `“${date}” is not a date in any calendar.`,
      question: p.question || `You wrote “${date}”, which isn't a real date. Which date did you mean?`,
      checks: p.checks && { ...p.checks, definite: false },
    };
  });
  return { points: out, held };
}

export type Problem = "quote" | "source" | "class" | "duplicate";
/** Looks over a finished result. An empty list means every reference and label holds. */
export function validate(messages: { id: string; text: string }[], points: Point[]): { id: string; problem: Problem }[] {
  const text = new Map(messages.map((m) => [m.id, m.text]));
  const known = new Set<string>(DECISION_IDS);
  const ids = new Set<string>();
  return points.flatMap((p) => {
    const out: { id: string; problem: Problem }[] = [];
    const add = (problem: Problem) => out.push({ id: p.id, problem });
    if (ids.has(p.id)) add("duplicate");
    ids.add(p.id);
    if (!known.has(p.decision)) add("class");
    for (const q of [p.quote, ...p.others]) {
      if (!q) continue;
      if (!text.has(q.messageId)) add("source");
      else if (text.get(q.messageId)!.slice(q.start, q.end) !== q.text) add("quote");
    }
    return out;
  });
}
