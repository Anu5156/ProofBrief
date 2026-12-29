import { addRequirement, isLeftOut } from "./brief";
import { buildDelivery, type Criterion, type Delivery, type Work } from "./delivery";
import { analyseDependencies, type Dependencies, type Edits } from "./dependencies";
import type { DecisionId } from "./engine/checklist";
import { doubt } from "./engine/evidence";
import { FOLLOW_UPS } from "./engine/impact";
import { ask, ASK_ABOUT } from "./engine/phrases";
import { openChoice } from "./engine/rules";
import type { Language } from "./language";
import { keyOf, mergeDeliverables, relabel, sentence, type Deliverable, type EditablePoint } from "./points";
import type { Category } from "./project";
import { measure, type Readiness } from "./readiness";
import type { RiskPattern } from "./template";
import { findRisks, type Risk } from "./risks";
import { findChanges, snapshot, type Change, type Scope, type Version } from "./scope";

// "What if?" A simulation works on a copy of the project. Nothing here writes to the real one.
// It becomes real in one way only: as a change request that the client has approved.

export type Op =
  | { id: string; do: "change"; key: string; value: string; /** For pages: the names. Empty if only a number was given. */ items?: string[] }
  | { id: string; do: "remove"; key: string }
  | { id: string; do: "add"; what: "features" | "deliverables"; value: string };

/** Everything that is worked out from the points. */
export type World = { points: EditablePoint[]; deliverables: Deliverable[]; delivery: Delivery; dependencies: Dependencies; readiness: Readiness; risks: Risk[] };
export type Base = {
  points: EditablePoint[]; deliverables: Deliverable[]; category: Category; language: Language;
  work: Work; edits: Edits; scope: Scope; changes: Change[]; messages: { id: string; text?: string }[]; patterns?: RiskPattern[];
};

export function build(b: Base): World {
  const live = b.points.filter((p) => !p.removed);
  const sure = new Set(live.filter((p) => p.status === "confirmed").map((p) => p.id));
  const deliverables = b.deliverables.filter((d) => d.pointId === null || sure.has(d.pointId));
  const delivery = buildDelivery({ points: live, deliverables, category: b.category, work: b.work });
  const dependencies = analyseDependencies({ points: live, deliverables, delivery, category: b.category, edits: b.edits });
  return {
    points: b.points, deliverables, delivery, dependencies,
    readiness: measure({ points: b.points, dependencies, delivery, scope: b.scope, changes: b.changes }),
    risks: findRisks({ dependencies, deliverables, delivery, scope: b.scope, changes: b.changes, messages: b.messages, patterns: b.patterns }),
  };
}

/** The same checks that the client's own words go through. Empty if the wording is clear. */
export function unclear(decision: string, value: string): string {
  const id = decision as DecisionId;
  const v = value.trim();
  const problem = doubt({ message: 0, decision: id, field: "", value: v, quote: v, clear: true, reason: "", question: "", deliverables: [] }, { text: v, start: 0, end: v.length }, v);
  return problem?.reason ?? (id === "features" ? openChoice(v) : "");
}
const questionFor = (decision: string, value: string, language: Language, category: Category): string =>
  decision === "deadline" ? ASK_ABOUT.date[language](value) : decision === "features" ? ASK_ABOUT.feature[language](value) : decision === "style" ? ASK_ABOUT.style[language](value) : ask(decision as DecisionId, language, category);

/** "Home, menu and gallery" or "7". `now` are the names in use, so "Gallery" becomes "Gallery page" next to "Home page". */
export function readPages(text: string, now: string[] = []): { value: string; items: string[] } | null {
  const t = text.trim();
  if (/^\d{1,3}$/.test(t)) return Number(t) > 0 ? { value: `${Number(t)} ${Number(t) === 1 ? "page" : "pages"}`, items: [] } : null;
  const tail = /\b(page|screen)$/i.exec(now.find((x) => /\b(?:page|screen)$/i.test(x)) ?? "")?.[1].toLowerCase();
  const items = t.split(/\s*(?:[,;\n]|\s(?:and|&|और|ಮತ್ತು)\s)\s*/).map((x) => sentence(x.trim().replace(/\s+pages$/i, ""))).map((x) => (x && tail && !/\b(?:page|screen)$/i.test(x) ? `${x} ${tail}` : x)).filter((x, i, all) => x && all.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i);
  return items.length ? { value: items.join(", "), items } : null;
}
export const longDate = (iso: string): string => {
  const d = new Date(`${iso}T00:00`);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
};

export const addedKey = (op: Op): string => (op.do === "add" ? `added-${op.id}` : op.key);
/** One change for each requirement. A second one replaces the first. */
export const withOp = (ops: Op[], op: Op): Op[] => [...ops.filter((x) => addedKey(x) !== addedKey(op)), op];

/** Returns new points. The ones that go in never change. Wording that isn't clear stays open, as it would for real. */
export function applyOps(points: EditablePoint[], ops: Op[], note: string, c: { language: Language; category: Category }): EditablePoint[] {
  let out = points;
  for (const op of ops) {
    if (op.do === "add") {
      const doubtful = unclear(op.what, op.value);
      const value = sentence(op.value.trim());
      const name = op.what === "deliverables" ? value : value.length > 40 ? `${value.slice(0, 39).trimEnd()}…` : value;
      const p = addRequirement({ section: op.what === "features" ? "functional" : "deliverables", name, value, origin: doubtful ? "proposal" : "reported", note }, op.id, c.language, c.category);
      if (p) out = [...out, doubtful ? { ...p, reason: doubtful, question: questionFor(op.what, value, c.language, c.category) } : p];
      continue;
    }
    out = out.map((p) => {
      if (keyOf(p.original) !== op.key) return p;
      if (op.do === "remove") return { ...p, removed: true };
      const doubtful = unclear(p.decision, op.value);
      if (doubtful) return { ...relabel(p, { to: "proposal", value: op.value }, c.language), reason: doubtful, question: questionFor(p.decision, op.value.trim(), c.language, c.category), conflict: false };
      const deliverables = op.items ?? (p.deliverables.length ? [sentence(op.value.trim())] : []);
      return { ...relabel(p, { to: "confirmed", origin: "reported", value: op.value, note }, c.language), conflict: false, deliverables };
    });
  }
  return out;
}

export type Row = { key: string; decision: string; name: string; before: string; after: string; /** Why the new wording isn't clear. */ unclear: string; mayAdd: string; isNew: boolean; gone: boolean };
export type CriterionLine = { name: string; text: string; agreed: boolean };
export type Simulation = {
  rows: Row[];
  affected: { key: string; name: string; why: string }[];
  links: { added: string[]; gone: string[]; blocked: string[]; freed: string[]; ready: string[] };
  criteria: { added: CriterionLine[]; gone: CriterionLine[]; again: CriterionLine[] };
  scope: { version: number; items: { name: string; value: string; what: string }[] } | null;
  numbers: { name: string; before: number; after: number }[];
  risks: { added: string[]; gone: string[] };
  questions: string[];
};
const OPEN = "Still open";

export function simulate(base: Base, ops: Op[]): Simulation {
  const c = { language: base.language, category: base.category };
  // "What if the client agrees in writing?" So a clear change counts as the client's own answer.
  const touched = new Set(ops.map(addedKey));
  const points = applyOps(base.points, ops, "Simulation only", c).map((p) => (touched.has(keyOf(p.original)) && p.status === "confirmed" ? { ...p, origin: "answered" as const, note: "" } : p));
  const now = build(base);
  const then = build({ ...base, points, deliverables: mergeDeliverables(base.deliverables, base.points, points) });
  const [was, will] = [now, then].map((w) => new Map(w.points.filter((p) => !p.removed).map((p) => [keyOf(p.original), p])));
  const name = (k: string) => (will.get(k) ?? was.get(k))?.field ?? "";
  const [d1, d2] = [new Map(now.dependencies.nodes.map((n) => [n.key, n])), new Map(then.dependencies.nodes.map((n) => [n.key, n]))];

  const version: Version = { ...snapshot(now), number: 0, at: "", note: "", changes: [], known: base.messages.map((m) => m.id) };
  const reach = (k: string) => [...new Set([...(d1.get(k)?.allDown.keys() ?? []), ...(d2.get(k)?.allDown.keys() ?? [])])];
  const found = findChanges(version, { ...then, reach });

  const rows = ops.flatMap((op): Row[] => {
    const key = addedKey(op);
    const [a, b] = [was.get(key), will.get(key)];
    if (!a && !b) return [];
    return [{
      key, decision: (b ?? a)!.decision, name: name(key), before: a ? (a.status === "confirmed" ? a.value : OPEN) : "", after: b ? (b.status === "confirmed" ? b.value : b.proposal) : "",
      unclear: b && b.status !== "confirmed" ? b.reason : "", mayAdd: found.find((x) => x.key === key)?.mayAdd ?? "", isNew: !a, gone: !b,
    }];
  });

  const affected = new Map<string, string>();
  const say = (k: string, why: string) => { if (!touched.has(k) && will.has(k) && !affected.has(k)) affected.set(k, why); };
  const edges = [...now.dependencies.edges, ...then.dependencies.edges];
  for (const e of edges) if (touched.has(e.to)) say(e.from, e.why);
  for (const k of touched) for (const x of reach(k)) say(x, "It depends on this through another requirement.");
  for (const x of found) if (touched.has(x.key)) for (const k of x.touches) say(k, "It may have to change too.");

  const link = (e: { from: string; to: string }) => `${name(e.from)} needs ${name(e.to)}`;
  const [had, has] = [now, then].map((w) => new Set(w.dependencies.edges.map((e) => e.id)));
  const blocked = (w: World) => w.dependencies.nodes.filter((n) => n.blockedBy.length).map((n) => n.key);
  const needs = (w: World) => w.dependencies.nodes.flatMap((n) => n.needs.filter((x) => !x.ready).map((x) => x.text));

  type Placed = CriterionLine & { key: string };
  const lines = (w: World): Placed[] => w.delivery.units.flatMap((u) => u.criteria.map((x: Criterion) => ({ key: u.pointKey, name: u.name, text: x.text, agreed: x.standing !== "proposed" })));
  const [c1, c2] = [lines(now), lines(then)];
  const same = (a: Placed, b: Placed) => a.key === b.key && a.text === b.text;

  const last = base.scope.versions.at(-1);
  const scope = last ? {
    version: last.number,
    items: [
      ...last.items.filter((i) => touched.has(i.key)).map((i) => ({ name: i.field, value: i.value, what: will.has(i.key) ? "Would change" : "Would be taken out" })),
      ...rows.filter((r) => !last.items.some((i) => i.key === r.key)).map((r) => ({ name: r.name, value: r.after || r.before, what: "Not in this version yet" })),
      ...last.items.filter((i) => affected.has(i.key)).map((i) => ({ name: i.field, value: i.value, what: "Check again" })),
    ],
  } : null;

  const count = (w: World, f: (p: EditablePoint) => boolean) => w.points.filter((p) => !p.removed && !isLeftOut(p) && f(p)).length;
  const row = (label: string, f: (w: World) => number) => ({ name: label, before: f(now), after: f(then) });
  const ids = (w: World) => new Set(w.risks.map((r) => r.id));
  const [r1, r2] = [ids(now), ids(then)];
  const ASK = LINES[base.language];
  return {
    rows,
    affected: [...affected].map(([key, why]) => ({ key, name: name(key), why })),
    links: {
      added: then.dependencies.edges.filter((e) => !had.has(e.id)).map(link), gone: now.dependencies.edges.filter((e) => !has.has(e.id)).map(link),
      blocked: blocked(then).filter((k) => !blocked(now).includes(k)).map(name), freed: blocked(now).filter((k) => !blocked(then).includes(k) && will.has(k)).map(name),
      ready: needs(then).filter((x) => !needs(now).includes(x)),
    },
    criteria: { added: c2.filter((x) => !c1.some((y) => same(x, y))), gone: c1.filter((x) => !c2.some((y) => same(x, y))), again: c2.filter((x) => affected.has(x.key) && c1.some((y) => same(x, y))) },
    scope,
    numbers: [
      row("Requirements", (w) => count(w, () => true)), row("Confirmed requirements", (w) => count(w, (p) => p.status === "confirmed")),
      row("Deliverables", (w) => w.deliverables.filter((x) => x.label.trim()).length), row("Acceptance criteria", (w) => lines(w).length),
      row("Blocked requirements", (w) => blocked(w).length), row("Risks found", (w) => w.risks.length), row("Readiness score", (w) => w.readiness.score),
    ],
    risks: { added: then.risks.filter((r) => !r1.has(r.id)).map((r) => r.title), gone: now.risks.filter((r) => !r2.has(r.id)).map((r) => r.title) },
    questions: [...new Set(rows.flatMap((r) => {
      if (r.unclear) return [will.get(r.key)!.question];
      const first = r.gone ? ASK.remove(r.before === OPEN ? r.name : r.before) : r.isNew ? ASK.add(r.after) : r.before === OPEN ? ASK.settle(r.after) : ASK.change(r.before, r.after);
      const more = r.gone || will.get(r.key)?.extra ? undefined : FOLLOW_UPS[r.decision as DecisionId]?.[base.language];
      return [first, ...(more ? [more] : [])];
    }))],
  };
}

type Words = { add: (b: string) => string; change: (a: string, b: string) => string; settle: (b: string) => string; remove: (a: string) => string; intro: string; affects: string; effect: string; close: string };
// The Hindi and Kannada lines were drafted with AI. A fluent speaker should check them.
const LINES: Record<Language, Words> = {
  en: {
    add: (b) => `Should we add “${b}” to this project?`, change: (a, b) => `Should we change “${a}” to “${b}”?`, settle: (b) => `Can we agree on “${b}”?`, remove: (a) => `Should we leave out “${a}”?`,
    intro: "Here is a change we are thinking about. Please answer each question, so we both work from the same list.", affects: "This may also affect", effect: "What this means",
    close: "Nothing changes until we have both agreed in writing.",
  },
  hi: {
    add: (b) => `क्या “${b}” को इस प्रोजेक्ट में जोड़ें?`, change: (a, b) => `क्या “${a}” को बदलकर “${b}” कर दें?`, settle: (b) => `क्या हम “${b}” तय कर लें?`, remove: (a) => `क्या “${a}” को हटा दें?`,
    intro: "हम इस बदलाव के बारे में सोच रहे हैं। कृपया हर सवाल का जवाब दें, ताकि हम दोनों की सूची एक हो।", affects: "इसका असर इन पर भी हो सकता है", effect: "इसका मतलब",
    close: "जब तक हम दोनों लिखकर सहमत नहीं होते, कुछ नहीं बदलेगा।",
  },
  kn: {
    add: (b) => `“${b}” ಅನ್ನು ಈ ಪ್ರಾಜೆಕ್ಟ್‌ಗೆ ಸೇರಿಸಬೇಕೇ?`, change: (a, b) => `“${a}” ಅನ್ನು “${b}” ಎಂದು ಬದಲಾಯಿಸಬೇಕೇ?`, settle: (b) => `“${b}” ಎಂದು ನಿರ್ಧರಿಸೋಣವೇ?`, remove: (a) => `“${a}” ಅನ್ನು ಕೈಬಿಡಬೇಕೇ?`,
    intro: "ನಾವು ಈ ಬದಲಾವಣೆಯ ಬಗ್ಗೆ ಯೋಚಿಸುತ್ತಿದ್ದೇವೆ. ದಯವಿಟ್ಟು ಪ್ರತಿ ಪ್ರಶ್ನೆಗೂ ಉತ್ತರಿಸಿ.", affects: "ಇದು ಇವುಗಳ ಮೇಲೂ ಪರಿಣಾಮ ಬೀರಬಹುದು", effect: "ಇದರ ಅರ್ಥ",
    close: "ನಾವಿಬ್ಬರೂ ಬರವಣಿಗೆಯಲ್ಲಿ ಒಪ್ಪುವವರೆಗೆ ಏನೂ ಬದಲಾಗುವುದಿಲ್ಲ.",
  },
};

/** The message for the client. `effect` is the user's own note on time or price. */
export function proposal(s: Simulation, effect: string, language: Language): string {
  const w = LINES[language];
  return [
    w.intro, "", ...s.questions.map((q, i) => `${i + 1}. ${q}`),
    ...(s.affected.length ? ["", `${w.affects}: ${[...new Set(s.affected.map((x) => x.name))].join(", ")}.`] : []),
    ...(effect.trim() ? ["", `${w.effect}: ${effect.trim()}`] : []), "", w.close,
  ].join("\n");
}

export const rowText = (r: Pick<Row, "name" | "before" | "after" | "isNew" | "gone">): string =>
  r.gone ? `${r.name}: take out${r.before && r.before !== OPEN ? ` “${r.before}”` : ""}` : r.isNew ? `${r.name}: new` : `${r.name}: “${r.before}” to “${r.after}”`;

/** A simulation that the user turned into a formal request. The project still hasn't changed. */
export type Request = {
  id: string; at: string; ops: Op[]; rows: Row[]; affected: string[]; effect: string; message: string;
  status: "draft" | "sent" | "approved" | "rejected";
  /** When and how the client answered. */
  note: string;
  /** Set once the user puts an approved request into the project. */
  appliedAt: string;
};
export const REQUEST_STATES: Record<Request["status"], string> = { draft: "Not sent yet", sent: "Waiting for the client", approved: "Client approved", rejected: "Client rejected" };
export const newRequest = (s: Simulation, ops: Op[], effect: string, language: Language, number: number, at: string): Request | null =>
  s.rows.length && !s.rows.some((r) => r.unclear)
    ? { id: `CR-${String(number).padStart(3, "0")}`, at, ops, rows: s.rows, affected: s.affected.map((x) => x.name), effect: effect.trim(), message: proposal(s, effect, language), status: "draft", note: "", appliedAt: "" } : null;

/** Requirements that are different now from when the request was written. */
export function outdated(r: Request, points: EditablePoint[]): string[] {
  const now = new Map(points.filter((p) => !p.removed).map((p) => [keyOf(p.original), p]));
  return r.rows.filter((x) => !x.isNew).filter((x) => {
    const p = now.get(x.key);
    return !p || (p.status === "confirmed" ? p.value : OPEN) !== x.before;
  }).map((x) => x.name);
}
