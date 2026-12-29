import { keyOf, ORIGINS, type EditablePoint } from "./points";
import type { Point } from "./schema";

// What happened to each point, and why. Entries are only ever added, never changed.

export type Entry = {
  at: string;
  who: "ProofBrief" | "You" | "Client";
  /** The point it is about, or null for the whole project. */
  point: string | null;
  text: string;
  /** First labels. Shown on the point, but not in the project's history. */
  quiet?: boolean;
};

const LABEL = { confirmed: "Confirmed", unclear: "Unclear", missing: "Missing" } as const;
const quoteOf = (p: Point) => (p.quote ? ` Proof: “${p.quote.text}”.` : "");

export const firstLabels = (points: Point[], at: string): Entry[] =>
  points.map((p) => ({ at, who: "ProofBrief", point: keyOf(p), quiet: true, text: `Labelled ${LABEL[p.status]}. ${p.reason}${quoteOf(p)}` }));

/** Describes one change by the user, or returns null if nothing changed. */
export function describeChange(before: EditablePoint, after: EditablePoint): string | null {
  const name = after.field;
  if (after === before) return null;
  const settled = Object.keys(after.resolved).find((w) => after.resolved[w] !== before.resolved[w]);
  if (settled) {
    const r = after.resolved[settled];
    const left = after.original.ambiguities.length - Object.keys(after.resolved).length;
    return `${name}: “${settled}” settled as “${r.meaning}”. ${ORIGINS[r.origin]}. Reason: ${r.note}.${left ? ` ${left} vague ${left === 1 ? "word" : "words"} left.` : " The point is now Confirmed."}`;
  }
  if (after.ruling && after.ruling !== before.ruling) {
    const over = after.ruling.against.length ? ` It replaces ${after.ruling.against.map((x) => `“${x}”`).join(" and ")}.` : " Both statements are right.";
    return `${name}: conflict settled. Final decision: “${after.value}”. ${ORIGINS[after.origin]}. Reason: ${after.note}.${over}`;
  }
  if (after.proposal !== before.proposal && after.proposal) {
    const replaced = before.status === "confirmed" ? ` It replaces “${before.value}”, so the point is open again.` : "";
    return `${name}: you suggested “${after.proposal}”. The client hasn't agreed yet.${replaced}`;
  }
  if (after.status === "confirmed" && (before.status !== "confirmed" || after.origin !== before.origin)) {
    return after.origin === "client"
      ? `${name}: you went back to ProofBrief's label, Confirmed.`
      : `${name}: ${LABEL[before.status]} to Confirmed as “${after.value}”. ${ORIGINS[after.origin]}. Reason: ${after.note}`;
  }
  if (after.status !== before.status) {
    return after.note && after.note !== before.note
      ? `${name}: ${LABEL[before.status]} to ${LABEL[after.status]}. Reason: ${after.note}`
      : `${name}: ${LABEL[before.status]} to ${LABEL[after.status]}.`;
  }
  if (after.value !== before.value) return `${name}: reworded from “${before.value}” to “${after.value}”.`;
  if (before.proposal && !after.proposal) return `${name}: you removed the suggestion “${before.proposal}”.`;
  return null;
}

/** What a new check changed, compared with the last one. Quotes that were lost are written down. */
export function compare(before: Point[], fresh: Point[], cause: string, at: string): Entry[] {
  const old = new Map(before.map((p) => [keyOf(p), p]));
  const now = new Map(fresh.map((p) => [keyOf(p), p]));
  const out: Entry[] = [];
  const add = (p: Point, text: string) => out.push({ at, who: "ProofBrief", point: keyOf(p), text: `${p.field}: ${text}` });
  for (const p of fresh) {
    const was = old.get(keyOf(p));
    if (!was) add(p, `new point, ${LABEL[p.status]}.${quoteOf(p)}`);
    else if (was.status !== p.status) add(p, `${LABEL[was.status]} to ${LABEL[p.status]}. ${p.reason}${quoteOf(p)}${was.quote && was.quote.text !== p.quote?.text ? ` Earlier proof: “${was.quote.text}”.` : ""}`);
    else if (was.quote?.text !== p.quote?.text) add(p, `the proof is now “${p.quote?.text ?? ""}”, not “${was.quote?.text ?? ""}”.`);
    else if (was.others.length !== p.others.length) add(p, `now mentioned ${p.others.length + 1} ${p.others.length ? "times" : "time"}.`);
  }
  for (const p of before) if (!now.has(keyOf(p)) && p.quote) add(p, `no longer in the messages.${quoteOf(p).replace("Proof", "Earlier proof")}`);
  return [{ at, who: "You", point: null, text: cause }, ...out];
}

export const forPoint = (entries: Entry[], p: Point): Entry[] => entries.filter((e) => e.point === keyOf(p));
