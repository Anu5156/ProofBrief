import type { DecisionId } from "./engine/checklist";
import { clash } from "./engine/clash";
import { sameMeaning } from "./engine/evidence";
import { NEGATION } from "./engine/lexicon";
import { words } from "./engine/text";
import type { Delivery } from "./delivery";
import type { Language } from "./language";
import { agreed, keyOf, type Deliverable, type EditablePoint } from "./points";

// ScopeGuard compares what the client asks for now with the scope both sides approved.
// It shows differences. It never says who should pay, or that anybody broke an agreement.

export type ScopeItem = { key: string; decision: string; field: string; value: string; proof: string; deliverables: string[]; criteria: string[] };
export type Version = {
  number: number;
  at: string;
  /** When and how the client approved it. */
  note: string;
  items: ScopeItem[];
  /** Decisions that were still open. Answering one later is not a change of scope. */
  open: string[];
  /** Messages that were already there. */
  known: string[];
  /** What this version changed, in words. Empty for the first one. */
  changes: string[];
};
export type Answer = {
  you?: "accepted" | "rejected" | "asked";
  yourNote?: string;
  client?: "approved" | "rejected";
  /** When and how the client answered. */
  clientNote?: string;
  /** What it means for time or price. Only the user writes this. */
  effect?: string;
};
export type ScopeEvent = { at: string; who: "You" | "Client" | "ScopeGuard"; text: string };
export type Scope = { versions: Version[]; answers: Record<string, Answer>; events: ScopeEvent[]; seen: string[] };
export const NO_SCOPE: Scope = { versions: [], answers: {}, events: [], seen: [] };

export const AREAS = {
  function: "Functionality", deliverable: "Deliverables", deadline: "Deadline", who: "Responsibilities", acceptance: "Acceptance criteria", money: "Budget and payment", other: "Other requirements",
} as const;
export type Area = keyof typeof AREAS;
const AREA: Partial<Record<DecisionId, Area>> = {
  features: "function", integrations: "function", pages: "deliverable", deliverables: "deliverable", quantities: "deliverable",
  deadline: "deadline", images: "who", text: "who", clientTasks: "who", builderTasks: "who", done: "acceptance", approval: "acceptance", testing: "acceptance",
  budget: "money", payment: "money",
};

export type Kind = "added" | "changed" | "removed" | "settled" | "unclear";
export const KINDS: Record<Kind, string> = { added: "New", changed: "Changed", removed: "Taken out", settled: "Was still open", unclear: "Not clear yet" };
export type Change = {
  /** The same request keeps its id, and so its answers. */
  id: string;
  kind: Kind;
  area: Area;
  field: string;
  before: string;
  after: string;
  item: ScopeItem | null;
  point: EditablePoint | null;
  key: string;
  /** The client's words for this change, if there are any. */
  words: string;
  messageId: string;
  /** Where it came from, if not from a new message. */
  by: "client" | "you";
  /** Why it may add work. Empty if we see no sign of that. */
  mayAdd: string;
  /** Agreed deliverables and requirements that this may touch. */
  deliverables: string[];
  dependents: string[];
  /** The same requirements, by key. */
  touches: string[];
};

const itemOf = (p: EditablePoint, deliverables: Deliverable[], delivery: Delivery): ScopeItem => ({
  key: keyOf(p.original), decision: p.decision, field: p.field, value: p.value,
  proof: p.origin === "reported" ? p.note : (p.quote?.text ?? p.note),
  deliverables: deliverables.filter((d) => d.pointId === p.id && agreed(d) && d.label.trim()).map((d) => d.label.trim()),
  // Only what the client has agreed to. Our own proposals are not part of a contract.
  criteria: delivery.units.filter((u) => u.pointId === p.id).flatMap((u) => u.criteria.filter((c) => c.standing !== "proposed").map((c) => c.text)),
});

export type Now = { points: EditablePoint[]; deliverables: Deliverable[]; delivery: Delivery; /** What a change to a requirement can reach, from the dependencies. */ reach?: (key: string) => string[] };
const live = (n: Now) => n.points.filter((p) => !p.removed);

export function snapshot(n: Now): Pick<Version, "items" | "open"> {
  return {
    items: live(n).filter((p) => p.status === "confirmed").map((p) => itemOf(p, n.deliverables, n.delivery)),
    open: live(n).filter((p) => p.status !== "confirmed").map((p) => (p.quote ? keyOf(p.original) : `${p.decision}?`)),
  };
}

const isNo = (s: string) => /^(?:no|without)\s/i.test(s) || (!/[a-z]/i.test(s) && NEGATION.test(s));
const numbers = (s: string) => words(s).filter((w) => /\d/.test(w)).map(Number).filter((n) => !Number.isNaN(n));
const day = (s: string) => Date.parse(/\b\d{4}\b/.test(s) ? s : `${s} 2001`);

/** Signs that a change may mean more work. Signs only: two people still have to talk about it. */
function mayAdd(kind: Kind, decision: string, before: string, after: string, wasNo: boolean, named: [number, number]): string {
  const area = AREA[decision as DecisionId];
  if (kind === "added" || kind === "unclear" && !before) {
    if (wasNo) return "The approved scope left this out.";
    if (area === "function" || area === "deliverable" || decision === "builderTasks" || decision === "quality") return "The approved scope doesn't list this.";
    return "";
  }
  if (kind !== "changed") return "";
  // "Home, menu and contact pages" has no number in it, but it does name three pages.
  const [a, b] = [numbers(before)[0], numbers(after)[0]].map((n, i) => n ?? (decision === "pages" && named[i] ? named[i] : undefined)) as [number, number];
  if (decision === "deadline") {
    const [x, y] = [day(before), day(after)];
    return x && y && y < x ? "The new date is earlier, for the same work." : "";
  }
  if (decision === "budget") return b < a ? "The budget is smaller, for the same work." : "";
  if (["pages", "quantities", "revisions"].includes(decision) && b > a) return `The number goes up from ${a} to ${b}.`;
  if (/^client\b/i.test(before) && /^builder\b/i.test(after)) return "A task moves from the client to you.";
  return "";
}

/** What else in the scope depends on a decision. */
const TOUCHES: Partial<Record<DecisionId, DecisionId[] | "all">> = {
  project: "all", technology: "all", deadline: "all",
  features: ["integrations", "quality", "testing", "done", "deadline", "budget"],
  pages: ["text", "images", "style", "deadline", "budget"],
  deliverables: ["style", "delivery", "deadline", "budget"],
  quantities: ["text", "images", "deadline", "budget"],
  integrations: ["features", "testing", "deadline", "budget"],
  style: ["pages", "images"], quality: ["testing", "done", "deadline"], images: ["pages", "deadline"], text: ["pages", "deadline"],
  budget: ["payment", "features", "pages"], builderTasks: ["deadline", "budget"], clientTasks: ["deadline"], revisions: ["deadline", "budget"], hosting: ["delivery"], done: ["testing", "approval"],
};
/** Whose deliverables a change can touch, beyond its own. */
const EVERY = new Set(["project", "technology", "deadline", "style", "quality"]);

/** "5 March" and "5 March 2027" agree, and so do "₹15,000" and "15k". */
const sameValue = (decision: string, a: string, b: string): boolean =>
  a.trim() === b.trim() || sameMeaning(b, a)
  || (["deadline", "budget"].includes(decision) && numbers(a).length > 0 && numbers(b).length > 0 && !clash(decision as DecisionId, { value: a, text: a }, { value: b, text: b }));

export function findChanges(v: Version, n: Now): Change[] {
  const out: Change[] = [];
  const now = new Map(n.points.map((p) => [keyOf(p.original), p]));
  const add = (kind: Kind, base: ScopeItem | null, p: EditablePoint | null, after: string, area?: Area) => {
    const decision = p?.decision ?? base!.decision;
    const key = base?.key ?? keyOf(p!.original);
    const step = p?.original.trail.filter((s) => !v.known.includes(s.messageId) && !p.rejected.includes(`${s.messageId}:${s.start}`)).at(-1);
    const linked = p?.origin === "answered" && p.quote && !v.known.includes(p.quote.messageId) ? p.quote : null;
    const before = base?.value ?? "";
    const touches = TOUCHES[decision as DecisionId] ?? [];
    const reached = n.reach?.(key) ?? [];
    const near = v.items.filter((i) => i.key !== key && !isNo(i.value) && (reached.includes(i.key) || (touches === "all" ? i.decision !== "project" : touches.includes(i.decision as DecisionId))));
    const item = p && p.status === "confirmed" && !p.removed ? itemOf(p, n.deliverables, n.delivery) : null;
    out.push({
      id: `${key}|${kind}|${after.toLowerCase()}`, kind, key, before, after, item, point: p, area: area ?? AREA[decision as DecisionId] ?? "other",
      field: p?.field ?? base!.field,
      words: linked?.text ?? step?.words ?? "", messageId: linked?.messageId ?? step?.messageId ?? "",
      by: linked || step ? "client" : "you",
      mayAdd: mayAdd(kind, decision, before, after, !!base && isNo(base.value), [base?.deliverables.length ?? 0, item?.deliverables.length ?? 0]),
      deliverables: [...new Set([...(base?.deliverables ?? []), ...(EVERY.has(decision) ? v.items.flatMap((i) => i.deliverables) : [])])],
      dependents: near.map((i) => i.field),
      touches: near.map((i) => i.key),
    });
  };
  for (const base of v.items) {
    const p = now.get(base.key) ?? null;
    if (!p || p.removed) add("removed", base, p, "Not in the project");
    else if (p.status !== "confirmed") add("unclear", base, p, p.proposal || p.original.trail.at(-1)?.words || "Open again");
    else if (isNo(p.value) && !isNo(base.value)) add("removed", base, p, p.value);
    else if (isNo(base.value) && !isNo(p.value)) add("added", base, p, p.value);
    else if (!sameValue(base.decision, base.value, p.value)) add("changed", base, p, p.value);
    else {
      const criteria = itemOf(p, n.deliverables, n.delivery).criteria;
      if (criteria.join("\n") !== base.criteria.join("\n")) {
        add("changed", { ...base, value: base.criteria.join("; ") || "No agreed criterion" }, p, criteria.join("; ") || "No agreed criterion", "acceptance");
      }
    }
  }
  for (const p of live(n)) {
    const key = keyOf(p.original);
    if (v.items.some((i) => i.key === key) || p.status === "missing" && !p.proposal) continue;
    const wasOpen = v.open.includes(key) || v.open.includes(`${p.decision}?`);
    if (p.status === "confirmed") add(wasOpen || isNo(p.value) ? "settled" : "added", null, p, p.value);
    else if (p.quote && !wasOpen) add("unclear", null, p, p.quote.text);
  }
  return out;
}

export type Standing = "new" | "unclear" | "asked" | "waiting" | "approved" | "declined";
export const STANDINGS: Record<Standing, string> = {
  new: "Needs your decision", unclear: "Ask the client first", asked: "You asked the client", waiting: "Waiting for the client", approved: "Approved by both", declined: "Not part of the scope",
};
export function standing(c: Change, a: Answer = {}): Standing {
  if (a.you === "rejected" || a.client === "rejected") return "declined";
  if (c.kind === "unclear") return a.you === "asked" ? "asked" : "unclear";
  if (a.you === "accepted") return a.client === "approved" ? "approved" : "waiting";
  return a.you === "asked" ? "asked" : "new";
}

export const sentence = (c: Change): string =>
  c.kind === "added" && !c.before ? `${c.field}: new, “${c.after}”`
    : c.kind === "removed" ? `${c.field}: “${c.before}” taken out`
    : c.kind === "settled" ? `${c.field}: now decided, “${c.after}”`
    : c.kind === "unclear" ? `${c.field}: “${c.after}” is not clear yet${c.before ? `, agreed was “${c.before}”` : ""}`
    : `${c.field}: “${c.before}” to “${c.after}”`;

/** The next version: the last one, with only the changes that both sides approved. */
export function nextVersion(v: Version, changes: Change[], answers: Record<string, Answer>, at: string, note: string, known: string[]): Version {
  const yes = changes.filter((c) => standing(c, answers[c.id]) === "approved");
  let items = v.items;
  for (const c of yes) {
    items = items.filter((i) => i.key !== c.key);
    if (c.item && !(c.kind === "removed" && c.after === "Not in the project")) items = [...items, c.item];
  }
  // Messages stay "new" while something in them is undecided, so nothing slips in unseen.
  const waiting = new Set(changes.filter((c) => !yes.includes(c)).map((c) => c.messageId));
  const settledKeys = new Set(yes.map((c) => c.key));
  return {
    number: v.number + 1, at, note, items, known: known.filter((id) => v.known.includes(id) || !waiting.has(id)),
    open: v.open.filter((k) => !settledKeys.has(k)), changes: yes.map(sentence),
  };
}

type Lines = Record<Language, { added: (b: string) => string; back: (b: string) => string; changed: (a: string, b: string) => string; removed: (a: string) => string; intro: string; close: string; effect: string }>;
// The Hindi and Kannada lines were drafted with AI. A fluent speaker should check them.
const ASK: Lines = {
  en: {
    added: (b) => `You asked for “${b}”. It isn't in the scope we agreed on. Should it be part of this project, or a later one?`,
    back: (b) => `You asked for “${b}”. We had agreed to leave it out. Should we add it now?`,
    changed: (a, b) => `We agreed on “${a}”. You now wrote “${b}”. Should this replace what we agreed?`,
    removed: (a) => `Should we take “${a}” out of the project?`,
    intro: "Thank you for your message. I compared it with the scope we agreed on, and found these differences. Please tell me yes or no for each one, so we both work from the same list.",
    close: "Until you confirm, I will keep working on the scope we agreed on.", effect: "What this means",
  },
  hi: {
    added: (b) => `आपने “${b}” माँगा है। यह हमारे तय किए गए काम में नहीं है। इसे इसी प्रोजेक्ट में रखें, या बाद में करें?`,
    back: (b) => `आपने “${b}” माँगा है। हमने इसे न रखने का फैसला किया था। क्या अब इसे जोड़ें?`,
    changed: (a, b) => `हमने “${a}” तय किया था। अब आपने “${b}” लिखा है। क्या पुरानी बात की जगह इसे रखें?`,
    removed: (a) => `क्या “${a}” को प्रोजेक्ट से हटा दें?`,
    intro: "आपके मैसेज के लिए धन्यवाद। मैंने इसे हमारे तय किए गए काम से मिलाया, और ये फ़र्क मिले। कृपया हर एक के लिए हाँ या नहीं बताएँ, ताकि हम दोनों की सूची एक हो।",
    close: "आपके जवाब तक मैं पहले से तय काम ही करता रहूँगा / करती रहूँगी।", effect: "इसका मतलब",
  },
  kn: {
    added: (b) => `ನೀವು “${b}” ಕೇಳಿದ್ದೀರಿ. ಇದು ನಾವು ಒಪ್ಪಿದ ಕೆಲಸದಲ್ಲಿ ಇಲ್ಲ. ಇದನ್ನು ಈ ಪ್ರಾಜೆಕ್ಟ್‌ನಲ್ಲೇ ಸೇರಿಸಬೇಕೇ, ಅಥವಾ ನಂತರ ಮಾಡಬೇಕೇ?`,
    back: (b) => `ನೀವು “${b}” ಕೇಳಿದ್ದೀರಿ. ಇದು ಬೇಡ ಎಂದು ನಾವು ಒಪ್ಪಿದ್ದೆವು. ಈಗ ಸೇರಿಸಬೇಕೇ?`,
    changed: (a, b) => `ನಾವು “${a}” ಎಂದು ಒಪ್ಪಿದ್ದೆವು. ಈಗ ನೀವು “${b}” ಎಂದು ಬರೆದಿದ್ದೀರಿ. ಮೊದಲಿನದರ ಬದಲು ಇದನ್ನು ಇಡಬೇಕೇ?`,
    removed: (a) => `“${a}” ಅನ್ನು ಪ್ರಾಜೆಕ್ಟ್‌ನಿಂದ ತೆಗೆಯಬೇಕೇ?`,
    intro: "ನಿಮ್ಮ ಸಂದೇಶಕ್ಕೆ ಧನ್ಯವಾದ. ಇದನ್ನು ನಾವು ಒಪ್ಪಿದ ಕೆಲಸದೊಂದಿಗೆ ಹೋಲಿಸಿದೆ, ಮತ್ತು ಈ ವ್ಯತ್ಯಾಸಗಳು ಕಂಡವು. ಪ್ರತಿಯೊಂದಕ್ಕೂ ಹೌದು ಅಥವಾ ಇಲ್ಲ ಎಂದು ತಿಳಿಸಿ.",
    close: "ನೀವು ಖಚಿತಪಡಿಸುವವರೆಗೆ, ಮೊದಲು ಒಪ್ಪಿದ ಕೆಲಸವನ್ನೇ ಮುಂದುವರಿಸುತ್ತೇನೆ.", effect: "ಇದರ ಅರ್ಥ",
  },
};

export function changeQuestion(c: Change, language: Language): string {
  const ask = ASK[language];
  if (c.kind === "unclear" && c.point) return c.point.question;
  if (c.kind === "removed") return ask.removed(c.before);
  if (c.kind === "added") return c.before ? ask.back(c.after) : ask.added(c.after);
  return c.before ? ask.changed(c.before, c.after) : ask.added(c.after);
}

/** A message that asks the client to approve or reject the changes. */
export function changeRequest(changes: Change[], answers: Record<string, Answer>, language: Language): string {
  const list = changes.filter((c) => c.kind !== "settled" && !["approved", "declined"].includes(standing(c, answers[c.id])));
  if (!list.length) return "";
  const effect = (c: Change) => (answers[c.id]?.effect?.trim() ? `\n   ${ASK[language].effect}: ${answers[c.id].effect!.trim()}` : "");
  return [ASK[language].intro, "", ...list.map((c, i) => `${i + 1}. ${changeQuestion(c, language)}${effect(c)}`), "", ASK[language].close].join("\n");
}

export const NOTICE = "This report shows differences between messages. It doesn't say that extra payment is owed, or that anybody broke an agreement.";

export function scopeReport(s: Scope, changes: Change[], title: string, when: (at: string) => string): { title: string; sections: { title: string; lines: string[] }[] } {
  const [first] = s.versions;
  const last = s.versions.at(-1)!;
  const items = (v: Version) => v.items.map((i) => `${i.field}: ${i.value}`);
  const line = (c: Change) => {
    const a = s.answers[c.id] ?? {};
    return [
      sentence(c) + ".", c.words && `Client's words: “${c.words}”.`, c.mayAdd && `May add work: ${c.mayAdd}`, a.effect && `Your note on time or price: ${a.effect}`,
      `Status: ${STANDINGS[standing(c, a)].toLowerCase()}.`, a.yourNote && `You: ${a.yourNote}`, a.clientNote && `Client: ${a.clientNote}`,
    ].filter(Boolean).join(" ");
  };
  return {
    title: `Scope report: ${title}`,
    sections: [
      { title: `Original scope, version 1, ${when(first.at)}`, lines: [`Approved: ${first.note}`, ...items(first)] },
      ...s.versions.slice(1).map((v) => ({ title: `Version ${v.number}, ${when(v.at)}`, lines: [`Approved: ${v.note}`, ...v.changes] })),
      ...(last !== first ? [{ title: "Scope today", lines: items(last) }] : []),
      { title: "Changes not in the scope", lines: changes.length ? changes.map(line) : ["None."] },
      { title: "History", lines: s.events.map((e) => `${when(e.at)}, ${e.who}: ${e.text}`) },
      { title: "How to read this", lines: [NOTICE] },
    ],
  };
}
export const reportText = (r: ReturnType<typeof scopeReport>): string => [r.title, ...r.sections.flatMap((s) => ["", s.title.toUpperCase(), ...s.lines.map((l) => `- ${l}`)])].join("\n");
