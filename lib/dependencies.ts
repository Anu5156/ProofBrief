import { isLeftOut } from "./brief";
import type { Delivery } from "./delivery";
import type { DecisionId } from "./engine/checklist";
import { IMPACT } from "./engine/impact";
import { keyOf, openQuestions, type Deliverable, type EditablePoint } from "./points";
import type { Category } from "./project";
import { isAbout, type TemplateLink } from "./template";

// What depends on what, what is blocked, and what a change can reach.
// The links come from a fixed table of what is usual, from the words of a requirement, and from the user.
// The table is general knowledge about projects. It is not a finding about this client.

export const KINDS = {
  basis: "Basis", technical: "Technical", content: "Content", service: "Outside service", approval: "Approval", delivery: "Delivery",
} as const;
export type Kind = keyof typeof KINDS;

type Rule = { kind: Kind; why: string };
/** `needs[a][b]`: a can't be settled or built before b. Every pair in IMPACT.after has a line here. */
const NEEDS: Partial<Record<DecisionId, Partial<Record<DecisionId, Rule>>>> = {
  features: { project: { kind: "basis", why: "You need to know what is being made." } },
  pages: { project: { kind: "basis", why: "You need to know what is being made." } },
  technology: { project: { kind: "technical", why: "The tool must suit what is being made." } },
  integrations: { features: { kind: "service", why: "The features decide which services are needed." } },
  text: { pages: { kind: "content", why: "The pages decide what must be written." } },
  images: { pages: { kind: "content", why: "The pages decide which photos are needed." } },
  objective: { project: { kind: "basis", why: "The goal belongs to the project." } },
  deliverables: { project: { kind: "delivery", why: "The project decides what is handed over." } },
  quantities: { features: { kind: "basis", why: "You count what the features need." }, pages: { kind: "basis", why: "You count what the pages hold." } },
  payment: { budget: { kind: "approval", why: "You can't split an amount nobody has agreed." } },
  done: { features: { kind: "approval", why: "You check the features at the end." } },
  delivery: { project: { kind: "delivery", why: "The project decides the file types." } },
  quality: { features: { kind: "technical", why: "You measure how well the features work." } },
  testing: { features: { kind: "technical", why: "You test the features." } },
  hosting: { project: { kind: "technical", why: "It decides if hosting is needed at all." } },
};
/** `touches[a][b]`: a can go ahead without b, but if b changes, a may change too. */
const TOUCHES: Partial<Record<DecisionId, Partial<Record<DecisionId, Rule>>>> = {
  features: { technology: { kind: "technical", why: "The tool limits how it is built." } },
  pages: { style: { kind: "content", why: "The look changes every page." } },
  hosting: { technology: { kind: "technical", why: "Some tools bring their own hosting." } },
  testing: { quality: { kind: "technical", why: "The quality goals are what you test." } },
  delivery: { hosting: { kind: "delivery", why: "Going live needs the hosting." }, deliverables: { kind: "delivery", why: "These items are handed over." } },
  approval: { done: { kind: "approval", why: "Someone approves against this." } },
  payment: { done: { kind: "approval", why: "The last payment often follows the end of the work." } },
  revisions: { style: { kind: "approval", why: "Changes are often about the look." } },
  deadline: {
    features: { kind: "delivery", why: "More to build takes longer." }, pages: { kind: "delivery", why: "More pages take longer." },
    quantities: { kind: "delivery", why: "A bigger number takes longer." }, integrations: { kind: "delivery", why: "Opening accounts takes time." },
    text: { kind: "content", why: "The work waits for the text." }, images: { kind: "content", why: "The work waits for the photos." },
    revisions: { kind: "delivery", why: "Each round takes time." },
  },
  budget: {
    features: { kind: "basis", why: "More to build costs more." }, pages: { kind: "basis", why: "More pages cost more." },
    quantities: { kind: "basis", why: "A bigger number costs more." }, integrations: { kind: "service", why: "Some services charge a fee." },
    revisions: { kind: "basis", why: "Extra rounds cost time." }, builderTasks: { kind: "basis", why: "Extra work costs time." },
  },
};

/** Features that can't work without a named service. */
const PAIRS: [RegExp, RegExp, string][] = [
  [/\bpay(?:ment|ments|ing)?\b|\border\b|\bbuy\b|checkout/i, /razorpay|stripe|paypal|paytm|phonepe|google pay/i, "It takes the payments."],
  [/\bmaps?\b|location/i, /google maps?/i, "It shows the map."],
  [/whatsapp/i, /whatsapp (?:business|api)/i, "It sends the messages."],
  [/\bbook(?:ing|ings)?\b|appointment/i, /google calendar/i, "It holds the bookings."],
  [/newsletter|\bemails?\b/i, /mailchimp|zoho|hubspot/i, "It keeps the email list."],
];

/** `from` depends on `to`. */
export type Edge = { id: string; from: string; to: string; kind: Kind; why: string; /** False if a change only touches it. */ blocks: boolean; by: "usual" | "words" | "you" };
/** What the user changed. */
export type Edits = { added: Omit<Edge, "id" | "by" | "blocks">[]; removed: string[]; ready: string[]; /** From the project type, not from the user. */ template?: TemplateLink[] };
export const NO_EDITS: Edits = { added: [], removed: [], ready: [] };
export const edgeId = (from: string, to: string): string => `${from}>${to}`;

const words = (p: EditablePoint) => `${p.field} ${p.value} ${p.quote?.text ?? ""}`;
const active = (points: EditablePoint[]) => points.filter((p) => !p.removed && !isLeftOut(p));

export function findEdges(points: EditablePoint[], edits: Edits = NO_EDITS): Edge[] {
  const list = active(points);
  const out = new Map<string, Edge>();
  const add = (a: EditablePoint, b: EditablePoint, r: Rule, blocks: boolean, by: Edge["by"]) => {
    const [from, to] = [keyOf(a.original), keyOf(b.original)];
    const id = edgeId(from, to);
    if (from !== to && !out.has(id)) out.set(id, { id, from, to, ...r, blocks, by });
  };
  // A named service carries the feature, so the arrow turns round.
  const carried = new Set<string>();
  for (const f of list.filter((p) => p.decision === "features")) for (const s of list.filter((p) => p.decision === "integrations")) {
    const pair = PAIRS.find(([a, b]) => a.test(words(f)) && b.test(words(s)));
    if (!pair) continue;
    carried.add(keyOf(s.original));
    add(f, s, { kind: "service", why: pair[2] }, true, "words");
  }
  for (const [table, blocks] of [[NEEDS, true], [TOUCHES, false]] as const) for (const a of list) {
    const row = table[a.decision as DecisionId] ?? {};
    if (a.decision === "integrations" && carried.has(keyOf(a.original))) continue;
    for (const b of list) {
      const rule = row[b.decision as DecisionId];
      if (rule) add(a, b, rule, blocks, "usual");
    }
  }
  for (const l of edits.template ?? []) for (const a of list) for (const b of list) if (isAbout(l.from, a) && isAbout(l.to, b)) add(a, b, { kind: l.kind, why: l.why }, true, "usual");
  const known = new Set(list.map((p) => keyOf(p.original)));
  for (const e of edits.added) {
    const id = edgeId(e.from, e.to);
    // The user's own link counts more than the usual one.
    if (known.has(e.from) && known.has(e.to) && e.from !== e.to) out.set(id, { ...e, id, blocks: true, by: "you" });
  }
  return [...out.values()].filter((e) => !edits.removed.includes(e.id));
}

/** Everything that can be reached from a requirement, with the number of steps. */
function reach(start: string, step: (key: string) => string[]): Map<string, number> {
  const seen = new Map<string, number>();
  let now = [start];
  for (let depth = 1; now.length; depth++) {
    now = [...new Set(now.flatMap(step))].filter((k) => k !== start && !seen.has(k));
    for (const k of now) seen.set(k, depth);
  }
  return seen;
}

/** Requirements that wait for each other, each circle once. */
export function findCircles(edges: Edge[]): string[][] {
  const next = new Map<string, string[]>();
  for (const e of edges) if (e.blocks) next.set(e.from, [...(next.get(e.from) ?? []), e.to]);
  const out: string[][] = [];
  const done = new Set<string>();
  const walk = (key: string, path: string[]) => {
    const at = path.indexOf(key);
    if (at >= 0) {
      const circle = path.slice(at);
      const first = circle.indexOf([...circle].sort()[0]);
      const turned = [...circle.slice(first), ...circle.slice(0, first)];
      if (!out.some((c) => c.join() === turned.join())) out.push(turned);
      return;
    }
    if (done.has(key)) return;
    for (const k of next.get(key) ?? []) walk(k, [...path, key]);
    done.add(key);
  };
  for (const k of next.keys()) walk(k, []);
  return out;
}

export type Need = { id: string; text: string; kind: Kind; ready: boolean };
export type Impact = "high" | "medium" | "low" | "none";
export const IMPACTS: Record<Impact, string> = { high: "High impact", medium: "Medium impact", low: "Low impact", none: "Nothing depends on it" };
export type Node = {
  key: string;
  point: EditablePoint;
  /** Direct links, then everything they lead to, with the number of steps. */
  up: Edge[];
  down: Edge[];
  allUp: Map<string, number>;
  allDown: Map<string, number>;
  impact: Impact;
  /** Deliverables and criteria of everything that a change can reach, its own included. */
  deliverables: string[];
  criteria: number;
  /** Open requirements that must be settled before this one. */
  blockedBy: string[];
  /** Requirements that can't go on until this one is settled. Empty if it is settled. */
  blocks: string[];
  /** Things you need in your hands, not decisions. */
  needs: Need[];
  /** Position in the picture, from the left. */
  column: number;
};
export type Step = { key: string; why: string; unblocks: string[] };
export type Dependencies = { nodes: Node[]; edges: Edge[]; circles: string[][]; order: Step[] };

/** What must be in place before the work on a requirement can start. */
function prerequisites(p: EditablePoint, category: Category, edges: Edge[], all: EditablePoint[]): { text: string; kind: Kind }[] {
  if (p.status !== "confirmed") return [];
  const v = p.value.trim();
  switch (p.decision as DecisionId) {
    case "integrations": return [{ text: `Access to the client's ${v} account`, kind: "service" }];
    case "images": return /^client/i.test(v) ? [{ text: "The photos from the client", kind: "content" }] : [];
    case "text": return /^client/i.test(v) ? [{ text: "The text from the client", kind: "content" }] : [];
    case "clientTasks": return [{ text: v, kind: "content" }];
    case "hosting": return [{ text: category === "app" ? "The login of the store account" : category === "software" ? "Access to the place where it will run" : "The login for the domain and hosting", kind: "delivery" }];
    case "approval": return [{ text: `Time set aside by the person who approves: ${v}`, kind: "approval" }];
    case "quality": return /^(?:available )?in \p{L}+/iu.test(v) ? [{ text: `The text in every language: ${v}`, kind: "content" }] : [];
    case "features": {
      const pays = /\bpay(?:ment|ments|ing)?\b/i.test(words(p)) && !/cash/i.test(words(p));
      const has = edges.some((e) => e.from === keyOf(p.original) && e.kind === "service") || all.some((x) => x.decision === "integrations" && PAIRS[0][1].test(words(x)));
      return pays && !has ? [{ text: "A payment service, chosen by the client", kind: "service" }] : [];
    }
    default: return [];
  }
}

const level = (reached: number, others: number): Impact => (!reached || !others ? "none" : reached / others >= 0.4 ? "high" : reached / others >= 0.15 ? "medium" : "low");

export function analyseDependencies({ points, deliverables, delivery, category, edits = NO_EDITS }: {
  points: EditablePoint[]; deliverables: Deliverable[]; delivery: Delivery; category: Category; edits?: Edits;
}): Dependencies {
  const list = active(points);
  const edges = findEdges(points, edits);
  const at = new Map(list.map((p) => [keyOf(p.original), p]));
  const open = (k: string) => at.get(k)!.status !== "confirmed";
  const upOf = (only: boolean) => (k: string) => edges.filter((e) => e.from === k && (!only || e.blocks)).map((e) => e.to);
  const downOf = (only: boolean) => (k: string) => edges.filter((e) => e.to === k && (!only || e.blocks)).map((e) => e.from);

  // The longest way from a requirement that depends on nothing. A circle stops the count.
  const columns = new Map<string, number>();
  const column = (k: string, path: string[] = []): number => {
    if (columns.has(k)) return columns.get(k)!;
    if (path.includes(k)) return 0;
    const n = Math.max(-1, ...upOf(false)(k).map((x) => column(x, [...path, k]))) + 1;
    if (!path.length) columns.set(k, n);
    return n;
  };

  const nodes = list.map((point): Node => {
    const key = keyOf(point.original);
    const allDown = reach(key, downOf(false));
    const touched = [key, ...allDown.keys()].map((k) => at.get(k)!.id);
    return {
      key, point, allDown,
      up: edges.filter((e) => e.from === key), down: edges.filter((e) => e.to === key), allUp: reach(key, upOf(false)),
      impact: level(allDown.size, list.length - 1),
      deliverables: deliverables.filter((d) => touched.includes(d.pointId ?? "") && d.label.trim()).map((d) => d.label.trim()),
      criteria: delivery.units.filter((u) => touched.includes(u.pointId)).reduce((n, u) => n + u.criteria.length, 0),
      blockedBy: [...reach(key, upOf(true)).keys()].filter(open),
      blocks: point.status === "confirmed" ? [] : [...reach(key, downOf(true)).keys()],
      needs: prerequisites(point, category, edges, list).map((n) => ({ ...n, id: `${key}|${n.text}`, ready: edits.ready.includes(`${key}|${n.text}`) })),
      column: column(key),
    };
  });

  // Settle what holds up the most first, and never something before what it depends on.
  const byKey = new Map(nodes.map((n) => [n.key, n]));
  const rank = openQuestions(list).map((p) => keyOf(p.original));
  const waiting = [...rank].sort((a, b) => byKey.get(b)!.blocks.length - byKey.get(a)!.blocks.length || rank.indexOf(a) - rank.indexOf(b));
  const order: Step[] = [];
  const placed = new Set<string>();
  const place = (k: string, path: string[]) => {
    if (placed.has(k) || path.includes(k)) return;
    for (const x of waiting) if (upOf(true)(k).includes(x)) place(x, [...path, k]);
    placed.add(k);
    const n = byKey.get(k)!;
    order.push({ key: k, unblocks: n.blocks, why: n.point.extra?.why ?? IMPACT[n.point.decision as DecisionId]?.why ?? "" });
  };
  for (const k of waiting) place(k, []);
  return { nodes, edges, circles: findCircles(edges), order };
}

export const addEdge = (e: Edits, link: Edits["added"][number]): Edits => {
  const id = edgeId(link.from, link.to);
  if (link.from === link.to) return e;
  return { ...e, added: [...e.added.filter((x) => edgeId(x.from, x.to) !== id), link], removed: e.removed.filter((x) => x !== id) };
};
/** A link of the user's own disappears. A usual one is remembered, so it can be put back. */
export const removeEdge = (e: Edits, link: Edge): Edits => ({
  ...e, added: e.added.filter((x) => edgeId(x.from, x.to) !== link.id), removed: [...new Set([...e.removed, link.id])],
});
export const putBackEdge = (e: Edits, id: string): Edits => ({ ...e, removed: e.removed.filter((x) => x !== id) });
export const setReady = (e: Edits, id: string, on: boolean): Edits => ({ ...e, ready: on ? [...new Set([...e.ready, id])] : e.ready.filter((x) => x !== id) });
