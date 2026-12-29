import type { DecisionId } from "./checklist";
import { sentenceCase, words, sameWord } from "./text";
import { WAY } from "./lexicon";
import type { Candidate } from "./types";

// "Order cakes and pay online" is two requirements. "Book and cancel appointments"
// can't be cut without losing what "book" is about. When in doubt, don't cut.

const LISTS = new Set<DecisionId>(["features", "integrations", "technology", "deliverables", "quality"]);
const PAIRS = /\b(terms and conditions|privacy and|drag and drop|before and after|black and white|search and filter|cut and paste|q ?and ?a|questions and answers|pick[- ]?up and|day and night|back and forth)\b/i;
const NOUNS = /^(?:an?\s+|the\s+)?(login|search|gallery|newsletter|blog|chat|maps?|cart|checkout|wishlist|reviews?|ratings?|filters?|notifications?|faq|testimonials|calendar)$/i;
const VERBS = /^(pay|book|order|buy|track|view|see|cancel|upload|download|search|contact|read|share|leave|write|sign|log|chat|call|filter|rate|review|add|check|choose|pick|send|get|find|compare|save|register|join|edit|delete|manage|browse|ask|request|reserve|print|watch|listen|subscribe|donate|apply|enter|select|message)\b/i;
const LEAD = /^(.*?\b(?:should|must|can|could|will|need to|want to)\s+(?:be able to\s+)?)/i;
const CUT = /\s*,\s*(?:and\s+)?|\s+(?:and|&)\s+/i;

/** "Pay by card and UPI" is one requirement with two ways to pay. */
const ONLY_WAYS = new RegExp(`^(?:${WAY})(?:\\s+or\\s+(?:${WAY}))*$`, "i");

const covers = (part: string, value: string) => {
  const said = words(part);
  const v = words(value);
  return v.length > 0 && v.every((w) => said.some((s) => sameWord(s, w)));
};

export function splitCompound(c: Candidate): Candidate[] {
  if (!LISTS.has(c.decision) || PAIRS.test(c.quote)) return [c];
  const lead = LEAD.exec(c.quote)?.[1] ?? "";
  const parts = c.quote.slice(lead.length).split(CUT).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2 || parts.length > 8) return [c];
  if (parts.slice(1).some((p) => ONLY_WAYS.test(p))) return [c];
  const named = c.decision === "integrations" || c.decision === "technology";
  const whole = parts.every((p) => {
    if (lead) return VERBS.test(p) && p.split(/\s+/).length >= 2;
    return named || NOUNS.test(p) || p.split(/\s+/).length >= 2;
  });
  if (!whole) return [c];
  const values = c.value.replace(LEAD, "").split(CUT).map((v) => v.trim()).filter(Boolean);
  // Each piece must match its own words in the quote, or we keep the original.
  const fits = values.length === parts.length && values.every((v, i) => covers(parts[i], v));
  if (c.value.trim() && !fits) return [c];
  return parts.map((p, i) => ({
    ...c,
    quote: i === 0 ? lead + p : p,
    field: sentenceCase(p.replace(/^(?:an?|the)\s+/i, "")),
    value: c.value.trim() ? sentenceCase(values[i]) : "",
    question: "",
    deliverables: c.deliverables.filter((d) => covers(p, d)),
  }));
}
