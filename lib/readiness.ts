import type { Delivery } from "./delivery";
import type { Dependencies } from "./dependencies";
import type { DecisionId } from "./engine/checklist";
import type { Level } from "./engine/impact";
import { inConflict, levelOf, type EditablePoint } from "./points";
import { sentence, standing, type Change, type Scope } from "./scope";
import { actionFor, type Fix } from "./risks";

// How clear the project is, as a number from 0 to 100. Plain arithmetic, no AI.
// The tables below are the whole formula. The app shows these same tables to the user.
// The numbers in them are our own judgement. They were not measured on real projects.

export type PartId = "deliverables" | "functions" | "deadline" | "people" | "acceptance" | "dependencies" | "conflicts" | "terms";
/** Each part's share of the score. They add up to 100. */
export const PARTS: Record<PartId, { name: string; share: number; how: string; holds?: DecisionId[] }> = {
  deliverables: { name: "Deliverables", share: 15, how: "Points about pages, items to hand over, numbers and handover.", holds: ["pages", "deliverables", "quantities", "delivery"] },
  functions: { name: "Functional requirements", share: 15, how: "Points about the project, its features, services, quality and technology.", holds: ["project", "features", "integrations", "quality", "technology"] },
  deadline: { name: "Deadline", share: 15, how: "The point about the deadline.", holds: ["deadline"] },
  people: { name: "Responsibilities", share: 10, how: "Points about who provides text, photos and accounts, who does what, and who approves.", holds: ["text", "images", "clientTasks", "builderTasks", "hosting", "approval"] },
  acceptance: { name: "Acceptance criteria", share: 15, how: "Each thing to build: 100 if the client agreed on how to check it, 50 if we only proposed it, 0 if there is nothing to check. The definition of done counts as one more thing, scored like any other point." },
  dependencies: { name: "Dependencies", share: 10, how: "Each requirement that needs something first: 100 if nothing holds it up, 50 if it waits for material or access, 0 if it waits for an open decision." },
  conflicts: { name: "Contradictions", share: 10, how: "Starts at 100. Each unsettled contradiction takes off 50, and each scope change nobody has settled takes off 25." },
  terms: { name: "Budget and other terms", share: 10, how: "Points about budget, payment, changes, look, limits, goals and testing.", holds: ["budget", "payment", "revisions", "style", "constraints", "objective", "testing"] },
};
export const PART_IDS = Object.keys(PARTS) as PartId[];
/** What one point is worth. */
export const POINT_SCORES = [
  ["Confirmed by the client's own words", 100], ["Confirmed by your report or your reading", 80], ["Unclear", 40], ["Missing, or contradicting", 0],
] as const;
const [WRITTEN, REPORTED, UNCLEAR, NOTHING] = POINT_SCORES.map(([, n]) => n);
/** Important decisions count more inside their part. */
export const WEIGHTS: Record<Level, number> = { critical: 3, important: 2, optional: 1 };
/** A good average must not hide something that stops the project. */
export const LIMITS = { conflict: 59, critical: 79 } as const;
const PENALTY = { conflict: 50, change: 25 };

export const BANDS = [
  { from: 90, name: "Clear enough to go through with the client" }, { from: 70, name: "Nearly clear" }, { from: 40, name: "Some big questions are open" }, { from: 0, name: "Too much is open" },
] as const;

/** Shown wherever the score is shown. */
export const READINESS_NOTICE = "This score only measures how clear the requirements are. It is not legal advice, and even 100 doesn't mean that a contract is complete, fair or binding.";
export const NOT_CHECKED = ["who owns the finished work", "what happens if somebody cancels or is late", "taxes and legal terms", "whether the price and the date are realistic", "whether both sides have signed anything"];

export type Item = {
  id: string; part: PartId; name: string;
  /** 0 to 100. For contradictions, what is taken off. */
  score: number;
  why: string;
  /** Points that it takes off the average. All of them together with the average make 100. */
  costs: number;
  action: string; fix: Fix | null;
};
export type Part = { id: PartId; /** Null if this project has nothing of this kind. */ score: number | null; /** Its share after parts that don't apply are left out. */ share: number; items: Item[] };
export type Readiness = {
  score: number; average: number; limit: { max: number; why: string } | null; band: string;
  parts: Part[];
  /** What lowers the score, the biggest first. */
  factors: Item[];
  /** Taken out by the user, so not counted. */
  removed: string[];
};

type Draft = Omit<Item, "id" | "part" | "costs"> & { weight: number };
const BUILT: string[] = ["pages", "features", "deliverables", "quantities"];

export function measure({ points, dependencies: d, delivery, scope, changes }: {
  points: EditablePoint[]; dependencies: Dependencies; delivery: Delivery; scope: Scope; changes: Change[];
}): Readiness {
  const active = d.nodes.map((n) => n.point);
  const byKey = new Map(d.nodes.map((n) => [n.key, n]));

  const ofPoint = (p: EditablePoint): Draft => {
    const weight = WEIGHTS[levelOf(p)];
    if (p.status === "confirmed") {
      const written = p.origin === "client" || p.origin === "answered";
      return { name: p.field, weight, score: written ? WRITTEN : REPORTED, why: written ? "The client wrote it." : "It rests on your word, not on the client's.", action: written ? "" : "Ask the client to write it, so you have proof.", fix: { do: "review", pointId: p.id } };
    }
    const clash = inConflict(p);
    return { name: p.field, weight, score: p.status === "unclear" && !clash ? UNCLEAR : NOTHING, why: p.reason, action: clash ? "Ask the client which answer counts." : (p.extra?.action ?? actionFor(p.decision as DecisionId)), fix: clash ? { do: "review", pointId: p.id } : { do: "ask", pointId: p.id } };
  };

  const acceptance: Draft[] = [];
  for (const p of active) {
    if (p.decision === "done") acceptance.push({ ...ofPoint(p), weight: 1 });
    else if (p.status !== "confirmed" && BUILT.includes(p.decision)) acceptance.push({ name: p.field, weight: 1, score: 0, why: "It is still open, so nobody can say how to check it.", action: "Settle it first. Then write how to check it.", fix: { do: "ask", pointId: p.id } });
  }
  for (const u of delivery.units) {
    const p = active.find((x) => x.id === u.pointId);
    if (!p || p.decision === "done" || (u.state === "none" && !u.deliverable && !BUILT.includes(p.decision))) continue;
    const score = u.state === "agreed" ? 100 : u.state === "proposed" ? 50 : 0;
    acceptance.push({
      name: u.name, weight: 1, score, fix: { do: "go", tab: "Delivery" },
      why: { agreed: "The client agreed on how to check it.", proposed: "We proposed how to check it. The client hasn't agreed.", unclear: "Its criterion can't be measured.", none: "It has no acceptance criterion." }[u.state],
      action: { agreed: "", proposed: "Send the client the criteria, and record the answer.", unclear: "Use a number, or something anyone can see.", none: "Write one test that anyone can do." }[u.state],
    });
  }

  const waiting: Draft[] = d.nodes.flatMap((n): Draft[] => {
    const circle = d.circles.some((c) => c.includes(n.key));
    const unready = n.needs.filter((x) => !x.ready);
    if (!circle && !n.needs.length && !n.up.some((e) => e.blocks)) return [];
    const name = n.point.field;
    if (circle) return [{ name, weight: 1, score: 0, why: "It waits for something that waits for it.", action: "Remove one of the links.", fix: { do: "go", tab: "Graph" } }];
    if (n.blockedBy.length) {
      const first = byKey.get(n.blockedBy[0])!.point;
      return [{ name, weight: 1, score: 0, why: `It waits for ${n.blockedBy.map((k) => byKey.get(k)!.point.field).join(", ")}.`, action: `Settle ${first.field} first.`, fix: inConflict(first) ? { do: "review", pointId: first.id } : { do: "ask", pointId: first.id } }];
    }
    if (unready.length) return [{ name, weight: 1, score: 50, why: `Not ready yet: ${unready.map((x) => x.text.charAt(0).toLowerCase() + x.text.slice(1)).join(", ")}.`, action: "Agree on a date for it. Mark it when you have it.", fix: { do: "ready", needId: unready[0].id } }];
    return [{ name, weight: 1, score: 100, why: "Nothing holds it up.", action: "", fix: null }];
  });

  const against: Draft[] = [
    ...active.filter(inConflict).map((p): Draft => ({ name: p.field, weight: 0, score: PENALTY.conflict, why: "The client gave answers that can't both be true.", action: "Ask the client which answer counts.", fix: { do: "review", pointId: p.id } })),
    ...changes.filter((c) => !["approved", "declined"].includes(standing(c, scope.answers[c.id]))).map((c): Draft => ({ name: c.field, weight: 0, score: PENALTY.change, why: `${sentence(c)}. You and the client haven't settled this change.`, action: "Decide in ScopeGuard, and get the client's answer.", fix: { do: "go", tab: "Scope" } })),
  ];

  const drafts = (id: PartId): Draft[] => (id === "acceptance" ? acceptance : id === "dependencies" ? waiting : id === "conflicts" ? against : active.filter((p) => PARTS[id].holds!.includes(p.decision as DecisionId)).map(ofPoint));
  const all = PART_IDS.map((id) => ({ id, list: drafts(id) }));
  // A part with nothing in it is left out, and the others share its weight. No contradiction is good news, so that part always counts.
  const applies = (x: (typeof all)[number]) => x.id === "conflicts" || x.list.length > 0;
  const shares = all.filter(applies).reduce((n, x) => n + PARTS[x.id].share, 0);

  const exact = new Map<PartId, number>();
  const parts = all.map((x): Part => {
    if (!applies(x)) return { id: x.id, score: null, share: 0, items: [] };
    const share = (PARTS[x.id].share / shares) * 100;
    const weights = x.list.reduce((n, i) => n + i.weight, 0);
    const taken = x.list.reduce((n, i) => n + i.score, 0);
    const lost = (i: Draft) => (x.id === "conflicts" ? i.score * Math.min(1, 100 / taken) : ((100 - i.score) * i.weight) / weights);
    const items = x.list.map(({ weight: _, ...i }, n): Item => ({ ...i, id: `${x.id}:${n}`, part: x.id, costs: (lost(x.list[n]) * share) / 100 }));
    const value = 100 - x.list.reduce((n, i) => n + lost(i), 0);
    exact.set(x.id, value);
    return { id: x.id, score: down(value), share, items };
  });
  const average = down(parts.reduce((n, p) => n + ((exact.get(p.id) ?? 0) * p.share) / 100, 0));

  const clash = active.filter(inConflict);
  const stopping = active.filter((p) => p.status !== "confirmed" && !inConflict(p) && levelOf(p) === "critical");
  const limit = clash.length ? { max: LIMITS.conflict, why: `The client contradicted themselves about: ${clash.map((p) => p.field).join(", ")}.` }
    : d.circles.length ? { max: LIMITS.conflict, why: "Some requirements wait for each other." }
    : stopping.length ? { max: LIMITS.critical, why: `${stopping.length === 1 ? "A critical decision is" : "Critical decisions are"} open: ${stopping.map((p) => p.field).join(", ")}.` } : null;
  const score = Math.min(average, limit?.max ?? 100);
  return {
    score, average, limit: limit && average > limit.max ? limit : null, band: BANDS.find((b) => score >= b.from)!.name, parts,
    factors: parts.flatMap((p) => p.items).filter((i) => i.costs > 0.0001).sort((a, b) => b.costs - a.costs),
    removed: points.filter((p) => p.removed).map((p) => p.field),
  };
}

/** Always rounded down, so 99.9 never looks finished. The small amount is for computer arithmetic. */
const down = (n: number) => Math.max(0, Math.floor(n + 1e-6));

export type Move = { at: string; score: number; cause: string; /** Parts that changed, with the score before and after. */ parts: string[] };
export type Moves = { list: Move[]; last: { messages: string; versions: number; parts: Record<string, number | null> } | null };
export const NO_MOVES: Moves = { list: [], last: null };

/** Writes down each time the score moves, and why. Returns the same log if nothing changed. */
export function record(log: Moves, r: Readiness, now: { messages: string[]; versions: number; at: string }): Moves {
  const parts = Object.fromEntries(r.parts.map((p) => [p.id, p.score]));
  const messages = now.messages.join();
  const { last } = log;
  const next = { messages, versions: now.versions, parts };
  if (!last) return { list: [{ at: now.at, score: r.score, cause: "First check", parts: [] }], last: next };
  const before = last.messages.split(",").length;
  const cause = messages !== last.messages ? (now.messages.length > before ? "New message from the client" : "A message was removed")
    : now.versions > last.versions ? (now.versions === 1 ? "You saved the approved scope" : `Scope version ${now.versions}, with the approved changes`) : "Your edits";
  const moved = PART_IDS.filter((id) => parts[id] !== last.parts[id]);
  if (cause === "Your edits" && !moved.length && log.list.at(-1)!.score === r.score) return log;
  const say = (n: number | null) => n ?? "not counted";
  return { list: [...log.list, { at: now.at, score: r.score, cause, parts: moved.map((id) => `${PARTS[id].name}: ${say(last.parts[id])} to ${say(parts[id])}`) }], last: next };
}

export const costText = (n: number): string => (n < 0.1 ? "less than 0.1" : (Math.round(n * 10) / 10).toString());
export const sum = (r: Readiness): string => r.parts.filter((p) => p.score !== null).map((p) => `${PARTS[p.id].name} ${p.score} × ${Math.round(p.share * 10) / 10}%`).join(" + ");

export function readinessReport(r: Readiness, moves: Move[], title: string, when: (at: string) => string): { title: string; sections: { title: string; lines: string[] }[] } {
  return {
    title: `Readiness report: ${title}`,
    sections: [
      { title: `Score: ${r.score} of 100`, lines: [`${r.band}.`, READINESS_NOTICE, ...(r.limit ? [`The average is ${r.average}, but the score is limited to ${r.limit.max}. ${r.limit.why}`] : [])] },
      { title: "Each part", lines: r.parts.map((p) => `${PARTS[p.id].name}: ${p.score === null ? "not part of this project" : `${p.score} of 100, counts for ${Math.round(p.share * 10) / 10}%`}`) },
      { title: "What lowers the score", lines: r.factors.length ? r.factors.map((f) => `${f.name} (${PARTS[f.part].name.toLowerCase()}): takes off ${costText(f.costs)}. ${f.why} ${f.action}`.trim()) : ["Nothing that this score measures."] },
      { title: "How it is calculated", lines: [
        `Average: ${sum(r)}. Rounded down, this is ${r.average}.`, ...PART_IDS.map((id) => `${PARTS[id].name}, ${PARTS[id].share}%: ${PARTS[id].how}`),
        `One point: ${POINT_SCORES.map(([n, v]) => `${n.charAt(0).toLowerCase() + n.slice(1)}, ${v}`).join("; ")}.`,
        `Critical decisions count ${WEIGHTS.critical} times, important ones ${WEIGHTS.important} times, optional ones once.`,
        `Limits: ${LIMITS.conflict} with an open contradiction or circle, ${LIMITS.critical} with an open critical decision.`,
        "We chose these numbers ourselves. They were not measured on real projects.",
      ] },
      { title: "How the score moved", lines: moves.map((m) => `${when(m.at)}: ${m.score}. ${m.cause}.${m.parts.length ? ` ${m.parts.join("; ")}.` : ""}`) },
      { title: "What this score doesn't check", lines: NOT_CHECKED.map((x) => `${x.charAt(0).toUpperCase() + x.slice(1)}.`) },
      ...(r.removed.length ? [{ title: "Not counted, because you removed it", lines: r.removed }] : []),
    ],
  };
}
