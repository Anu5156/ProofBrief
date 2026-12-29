import { isExtra } from "./template";
import { sameMeaning } from "./engine/evidence";
import { ASK_ABOUT } from "./engine/phrases";
import { words } from "./engine/text";
import type { Language } from "./language";
import { IMPACT, LEVEL_IDS, type Level } from "./engine/impact";
import { isMany, topicOf, TOPICS, type DecisionId, type Topic } from "./engine/checklist";
import type { Point, Quote, Status } from "./schema";

export const TO_BE_CONFIRMED = "To be confirmed";

/**
 * Who stands behind a confirmed detail.
 *   client:   the client wrote it, and the quote proves it
 *   reported: the user says the client told them another way
 *   answered: the client wrote it in a later message, and the user linked it to our question
 *   judged:   the user says the quote already settles it
 * The team's own ideas are never confirmed. They are kept as a suggestion.
 */
export type Origin = "client" | "answered" | "reported" | "judged";
export const ORIGINS: Record<Origin, string> = {
  client: "Client wrote it",
  answered: "Client's answer",
  reported: "Reported by you",
  judged: "Your reading",
};

/** A point plus what the user changed. `original` never changes, so the evidence is always kept. */
export type EditablePoint = Point & {
  original: Point;
  origin: Origin;
  /** Why the user changed the label. */
  note: string;
  /** The team's own idea for an open point. The client still has to agree. */
  proposal: string;
  /** Vague words the user has settled, with what they mean here. */
  resolved: Record<string, Resolution>;
  /** Taken out of the brief by the user. Kept, so it can be put back. */
  removed: boolean;
  /** Trail steps that the user says we read wrongly. See `stepId`. */
  rejected: string[];
  /** The decision that ended a conflict. The original statements stay in `original.rivals`. */
  ruling: Ruling | null;
};
export type Ruling = { value: string; note: string; origin: "reported" | "judged"; /** What was not chosen. Empty if both are right. */ against: string[] };

/** Two statements that can't both be true, and nobody has decided yet. */
export const inConflict = (p: EditablePoint): boolean => p.conflict && p.status !== "confirmed";
export type Resolution = { meaning: string; origin: "reported" | "judged"; note: string };

export const unresolved = (p: EditablePoint) => p.original.ambiguities.filter((a) => !p.resolved[a.word]);

export type Deliverable = {
  id: string;
  label: string;
  done: boolean;
  /** The point it came from, or null if the user added it. */
  pointId: string | null;
};

export const toEditable = (p: Point): EditablePoint => ({ ...p, original: p, origin: "client", note: "", proposal: "", resolved: {}, removed: false, rejected: [], ruling: null });

export const stepId = (s: { messageId: string; start: number }): string => `${s.messageId}:${s.start}`;

/** Added by the user, so there is no quote and nothing to go back to. */
export const isAdded = (p: EditablePoint): boolean => p.id.startsWith("added-");

export const sentence = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export const isChanged = (p: EditablePoint): boolean =>
  isAdded(p) || p.rejected.length > 0 || p.status !== p.original.status || p.origin !== "client" || p.proposal !== "" || Object.keys(p.resolved).length > 0 || p.value !== p.original.value;

/** Labels the user may pick. Without a quote, a point can't be Unclear. */
export const allowedStatuses = (p: EditablePoint): Status[] =>
  p.original.quote ? ["confirmed", "unclear", "missing"] : ["confirmed", "missing"];

export type Relabel =
  | { to: "confirmed"; origin: "reported" | "judged"; value: string; note: string }
  /** `answer` is the client's exact words. The caller has checked them. */
  | { to: "answered"; value: string; note: string; answer: Quote }
  /** Ends a conflict. `quote` is the statement that was chosen, if it was one of them. */
  | { to: "ruled"; ruling: Ruling; quote: Quote | null }
  | { to: "unclear" | "missing"; note: string }
  | { to: "proposal"; value: string }
  | { to: "original" };

/** The only way to change a label. Returns the same point if something required is missing. */
export function relabel(p: EditablePoint, change: Relabel, language: Language = "en"): EditablePoint {
  if (change.to === "original") return { ...toEditable(p.original), question: isOurQuestion(p) ? p.original.question : p.question };
  if (change.to === "answered") {
    const value = change.value.trim();
    if (!value) return p;
    return { ...p, status: "confirmed", value, origin: "answered", note: change.note, proposal: "", resolved: {}, conflict: false, quote: change.answer, others: p.original.quote ? [p.original.quote] : [] };
  }
  if (change.to === "ruled") {
    const [value, note] = [change.ruling.value.trim(), change.ruling.note.trim()];
    if (!value || !note || p.original.rivals.length < 2) return p;
    const quote = change.quote ?? p.original.quote;
    const others = p.original.rivals.map((x) => x.quote).filter((q) => q.messageId !== quote?.messageId || q.start !== quote.start);
    return { ...p, status: "confirmed", value, note, origin: change.ruling.origin, ruling: { ...change.ruling, value, note }, proposal: "", resolved: {}, quote, others };
  }
  // Any other change lets go of a linked answer or an earlier decision.
  if (p.origin === "answered" || p.ruling) p = { ...p, ruling: null, quote: p.original.quote, others: p.original.others, conflict: p.original.conflict };
  if (change.to === "proposal") {
    const proposal = change.value.trim();
    // A suggestion keeps the point open. If the client had confirmed something else, it is open again.
    const status = p.status === "confirmed" ? (p.original.quote ? "unclear" : "missing") : p.status;
    const question = !isOurQuestion(p) ? p.question : proposal ? ASK_ABOUT.proposal[language](proposal) : p.original.question;
    return { ...p, status, proposal, value: "", origin: "client", question };
  }
  const note = change.note.trim();
  if (!note) return p;
  if (change.to === "confirmed") {
    const value = change.value.trim();
    // Without the client's words there is nothing to read differently.
    if (!value || (change.origin === "judged" && !p.original.quote)) return p;
    return { ...p, status: "confirmed", value, origin: change.origin, note, proposal: "", resolved: {} };
  }
  if (!allowedStatuses(p).includes(change.to)) return p;
  return { ...p, status: change.to, value: "", origin: "client", note, resolved: {} };
}

/**
 * Goes back to the last step that the user still accepts. The wrong reading stays in `original`,
 * so nothing is hidden, and it can be accepted again.
 */
export function withoutSteps(p: EditablePoint, rejected: string[]): EditablePoint {
  const base: EditablePoint = { ...toEditable(p.original), question: p.question, rejected };
  const left = p.original.trail.filter((s) => !rejected.includes(stepId(s)));
  const last = left.at(-1);
  if (last && last === p.original.trail.at(-1)) return base;
  const note = "You said that we read a message wrongly.";
  // If a feature or a page came only from the wrong reading, it goes. A decision such as the date becomes missing.
  if (!last) return isMany(p.decision) ? { ...base, removed: true, note } : { ...base, status: "missing", value: "", quote: null, others: [], conflict: false, deliverables: [], note };
  return {
    ...base, note, status: last.status, value: last.value, others: [], conflict: false, deliverables: last.deliverables,
    quote: { messageId: last.messageId, text: last.words, start: last.start, end: last.start + last.words.length },
  };
}

/** Settles one vague word. When the last one is settled, the point is confirmed. */
export function resolveWord(p: EditablePoint, word: string, r: Resolution): EditablePoint {
  const [meaning, note] = [r.meaning.trim(), r.note.trim()];
  if (!meaning || !note || !p.original.ambiguities.some((a) => a.word === word)) return p;
  return settle({ ...p, resolved: { ...p.resolved, [word]: { ...r, meaning, note } } });
}

function settle(p: EditablePoint): EditablePoint {
  const done = p.original.ambiguities.map((a) => [a.word, p.resolved[a.word]] as const);
  if (!done.length || done.some(([, r]) => !r)) return p;
  return {
    ...p,
    status: "confirmed",
    value: done.map(([w, r]) => `${w.charAt(0).toUpperCase()}${w.slice(1)}: ${r.meaning}`).join("; "),
    // One word that only we have read our own way makes the whole point our reading.
    origin: done.some(([, r]) => r.origin === "judged") ? "judged" : "reported",
    note: [...new Set(done.map(([, r]) => r.note))].join("; "),
    proposal: "",
  };
}

/** True while the question is still one that we wrote, so we may replace it. */
const isOurQuestion = (p: EditablePoint) =>
  p.question === p.original.question || Object.values(ASK_ABOUT.proposal).some((f) => f(p.proposal) === p.question);

/**
 * Editing a value in the brief.
 * New words for the same fact are fine. A different fact is our idea, not the client's,
 * so it becomes a suggestion and the point opens again.
 */
export function editValue(p: EditablePoint, text: string, language: Language = "en"): EditablePoint {
  const next = text.trim();
  if (p.status !== "confirmed") return next === p.proposal ? p : relabel(p, { to: "proposal", value: next }, language);
  if (next === p.value) return p;
  if (!next) return relabel(p, { to: "proposal", value: "" }, language);
  const said = p.origin === "client" ? (p.rejected.length ? p.value : p.original.value) : p.origin === "answered" ? p.value : null;
  if (said !== null && !sameMeaning(next, said)) return relabel(p, { to: "proposal", value: next }, language);
  return { ...p, value: next };
}

/** Related requirements together, in the order of a normal brief. */
export const byTopic = (points: EditablePoint[]): [Topic, EditablePoint[]][] =>
  (Object.keys(TOPICS) as Topic[])
    .map((t): [Topic, EditablePoint[]] => [t, points.filter((p) => topicOf(p.decision) === t)])
    .filter(([, group]) => group.length > 0);

/** Two different answers about time or money can sink a project, so they are always critical. */
export const levelOf = (p: EditablePoint): Level => (p.conflict ? "critical" : (p.extra?.level ?? IMPACT[p.decision as DecisionId]?.level ?? "important"));

/** Open points, the ones that matter most first. */
export const openQuestions = (points: EditablePoint[]): EditablePoint[] =>
  points
    .filter((p) => p.status !== "confirmed")
    .sort((a, b) => LEVEL_IDS.indexOf(levelOf(a)) - LEVEL_IDS.indexOf(levelOf(b)) || a.priority - b.priority);

/** What a point is about, even after its id changes when messages are added or removed. */
export const keyOf = (p: Point): string =>
  isMany(p.decision) && p.quote && !isExtra(p.id)
    // The first words about it. The main quote can change when a later message settles the point.
    ? `${p.decision}:${p.trail[0]?.messageId ?? p.quote.messageId}:${p.trail[0]?.start ?? p.quote.start}`
    : p.id;

/** The same wording, apart from capitals, spaces and a full stop. */
export const sameText = (a: string, b: string): boolean => {
  const plain = (s: string) => s.trim().replace(/\s+/g, " ").replace(/\.$/, "").toLowerCase();
  return plain(a) === plain(b);
};

/** False once the user has changed what an item means. It then leaves the list of agreed deliverables. */
export const agreed = (d: Deliverable): boolean => {
  const first = d.id.slice(d.id.indexOf("|") + 1);
  return d.pointId !== null && (d.label.trim() === first || sameMeaning(d.label, first));
};

export const deliverablesOf = (points: Point[]): Deliverable[] =>
  points.flatMap((p) => p.deliverables.map((label) => ({ id: `${keyOf(p)}|${label}`, label, done: false, pointId: p.id })));

/** Brings the user's own changes over to a fresh result. */
/** `messages` are the ones that are left. An answer linked to a removed message goes with it. */
export function mergeEdits(before: EditablePoint[], fresh: Point[], messages?: { id: string }[]): EditablePoint[] {
  const old = new Map(before.map((p) => [keyOf(p.original), p]));
  const merge = (p: Point, was: EditablePoint): EditablePoint => {
    const next = was.rejected.length ? withoutSteps(toEditable(p), was.rejected) : { ...toEditable(p), removed: was.removed };
    if (was.question !== was.original.question && !isOurQuestion(was)) next.question = was.question;
    // A rejected reading stays rejected. Newer messages still count.
    if (was.rejected.length && was.origin === "client" && !was.proposal && !Object.keys(was.resolved).length) return next;
    // The client has written something definite since then, and it says something else. Their newest words count.
    const later = p.trail.filter((x) => !was.original.trail.some((y) => y.messageId === x.messageId));
    const told = words(was.value);
    const news = later.some((x) => (x.kind === "contradicted" || x.status === "confirmed") && x.kind !== "repeated" && !told.every((w) => words(x.words).includes(w)));
    if (was.origin !== "client" && news) return { ...next, note: p.status === "confirmed" ? "" : `This was settled as “${was.value}” before the client wrote again.` };
    if (was.origin === "answered") {
      const there = !messages || messages.some((m) => m.id === was.quote!.messageId);
      return there && p.status !== "confirmed" ? { ...next, status: "confirmed", value: was.value, origin: "answered", note: was.note, conflict: false, quote: was.quote, others: p.quote ? [p.quote] : [] } : next;
    }
    if (Object.keys(was.resolved).length) {
      // Keep what was settled. A new vague word from a later message opens the point again.
      const resolved = Object.fromEntries(Object.entries(was.resolved).filter(([w]) => p.ambiguities.some((a) => a.word === w)));
      return p.status === "confirmed" ? next : settle({ ...next, resolved });
    }
    if (was.status === "confirmed" && was.origin !== "client") {
      return { ...next, status: "confirmed", value: was.value, origin: was.origin, note: was.note, ruling: was.ruling,
        // A change request can bring its own list of pages.
        ...(was.deliverables.join("\n") !== was.original.deliverables.join("\n") ? { deliverables: was.deliverables } : {}), ...(was.ruling ? { quote: was.quote, others: was.others } : {}) };
    }
    // The client settled it in the meantime, so our suggestion is no longer needed.
    if (was.proposal && p.status === "confirmed" && was.original.status !== "confirmed") return next;
    if (was.proposal) return { ...next, status: was.status === "missing" && p.quote ? p.status : was.status, value: "", proposal: was.proposal, question: was.question };
    if (was.note && was.status !== was.original.status && allowedStatuses(next).includes(was.status)) {
      return { ...next, status: was.status, value: "", note: was.note };
    }
    if (p.status === "confirmed" && was.status === "confirmed" && sameMeaning(was.value, p.value)) next.value = was.value;
    return next;
  };
  const kept = fresh.map((p) => {
    const was = old.get(keyOf(p));
    return was ? merge(p, was) : toEditable(p);
  });
  return [...kept, ...before.filter(isAdded)];
}

export function mergeDeliverables(current: Deliverable[], before: Point[], fresh: Point[]): Deliverable[] {
  const mine = new Map(current.map((d) => [d.id, d]));
  const seen = new Set(deliverablesOf(before).map((d) => d.id));
  const kept = deliverablesOf(fresh).flatMap((d) => {
    const was = mine.get(d.id);
    if (was) return [{ ...was, pointId: d.pointId }];
    return seen.has(d.id) ? [] : [d]; // The user removed it before, so keep it removed.
  });
  return [...kept, ...current.filter((d) => d.pointId === null)];
}

/** Points whose only proof is in this message. */
export const provenBy = (points: EditablePoint[], messageId: string): EditablePoint[] =>
  points.filter(
    ({ original: o, origin, quote }) => (origin === "answered" && quote?.messageId === messageId) || o.quote !== null && [o.quote, ...(o.conflict ? [] : o.others)].every((q) => q.messageId === messageId),
  );

export type Segment = { text: string; pointId: string | null };

/** Splits one message into plain and quoted parts. If quotes overlap, the selected point wins, then the first. */
export function segments(message: { id: string; text: string }, points: EditablePoint[], selectedId = ""): Segment[] {
  const { text } = message;
  const quoted = points
    .flatMap((p) => (p.quote ? [p.quote, ...p.others].map((q) => ({ ...q, pointId: p.id })) : []))
    .filter((q) => q.messageId === message.id)
    .sort((a, b) => Number(b.pointId === selectedId) - Number(a.pointId === selectedId) || a.start - b.start || b.end - a.end)
    .reduce<(Quote & { pointId: string })[]>(
      (kept, q) => (kept.some((o) => q.start < o.end && o.start < q.end) ? kept : [...kept, q]), [])
    .sort((a, b) => a.start - b.start);
  const out: Segment[] = [];
  let at = 0;
  for (const { start, end, pointId } of quoted) {
    if (start > at) out.push({ text: text.slice(at, start), pointId: null });
    out.push({ text: text.slice(start, end), pointId });
    at = end;
  }
  if (at < text.length) out.push({ text: text.slice(at), pointId: null });
  return out;
}
