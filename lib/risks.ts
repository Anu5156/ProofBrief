import type { Delivery } from "./delivery";
import type { Dependencies } from "./dependencies";
import type { DecisionId } from "./engine/checklist";
import { mention } from "./engine/evidence";
import { NEGATION } from "./engine/lexicon";
import type { RiskPattern } from "./template";
import { IMPACT, type Level } from "./engine/impact";
import { agreed, inConflict, keyOf, ORIGINS, type Deliverable, type EditablePoint } from "./points";
import { sentence, standing, type Change, type Scope } from "./scope";

// What could go wrong, found with plain code from what the other parts already know.
// A risk says what to check. It is not a prediction, and it blames nobody.

export const CATEGORIES = {
  deadline: "Deadline", budget: "Budget", content: "Missing content", people: "Responsibilities", outside: "Outside services and accounts", integration: "Integrations",
  deliverable: "Deliverables", conflict: "Conflicts", approval: "Approval", growth: "Scope growth",
} as const;
export type Category = keyof typeof CATEGORIES;
export const SEVERITIES = { high: "High", medium: "Medium", low: "Low" } as const;
export type Severity = keyof typeof SEVERITIES;
const RANK = Object.keys(SEVERITIES) as Severity[];

export type Evidence = { text: string; /** Empty if this is not a quote. */ messageId: string };
/** What the button on a risk does. */
export type Fix = { do: "ask"; pointId: string } | { do: "review"; pointId: string } | { do: "ready"; needId: string } | { do: "go"; tab: "Delivery" | "Scope" | "Graph" | "Questions" };
export const fixLabel = (f: Fix): string => (f.do === "ask" ? "Ask the client" : f.do === "ready" ? "It's ready now" : f.do === "review" ? "Open in the review" : `Open ${f.tab}`);
export type Risk = {
  /** Stays the same while the cause is the same. */
  id: string;
  category: Category;
  severity: Severity;
  /** Why it has this severity. */
  because: string;
  title: string;
  why: string;
  evidence: Evidence[];
  actions: string[];
  fix: Fix;
  /** The requirement it is about, or empty. */
  key: string;
  pointId: string;
};

type Rule = { category: Category; title: (field: string, missing: boolean) => string; action: string };
const small = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const grows = (action: string): Rule => ({ category: "growth", title: (f, missing) => (missing ? `Nobody has described the ${small(f)}` : `“${f}” can mean more work than you expect`), action });
/** What an open decision puts at risk. */
const OPEN: Record<DecisionId, Rule> = {
  deadline: { category: "deadline", title: () => "There is no clear deadline", action: "Ask for one date. Don't promise a finish until you have it." },
  budget: { category: "budget", title: () => "There is no agreed budget", action: "Ask for an amount or a range before you give a price." },
  payment: { category: "budget", title: () => "The payment terms are not clear", action: "Agree in writing on when each part is paid." },
  images: { category: "people", title: () => "Nobody is named for the photos", action: "Agree on one person, and a date for the photos." },
  text: { category: "people", title: () => "Nobody is named for the text", action: "Agree on one person, and a date for the text." },
  clientTasks: { category: "people", title: () => "The client's own part is not clear", action: "List what the client will do, and by when." },
  builderTasks: { category: "people", title: () => "Your extra tasks are not clear", action: "Agree on what is included before you give a price." },
  hosting: { category: "outside", title: (f) => `Nobody has said who has the ${small(f)}`, action: "Ask who owns the accounts, and get access before launch week." },
  integrations: { category: "integration", title: () => "It isn't clear which service must be connected", action: "Ask for the name of the service, and who has the account." },
  pages: { category: "deliverable", title: (f) => `Not settled yet: ${small(f)}`, action: "Agree on a complete list before you start." },
  deliverables: { category: "deliverable", title: (f) => `Not settled yet: ${small(f)}`, action: "Write down every item you will hand over." },
  delivery: { category: "deliverable", title: () => "It isn't clear how the work is handed over", action: "Ask which files and formats the client needs." },
  done: { category: "approval", title: () => "Nobody has agreed on when the work is finished", action: "Agree on a short list of tests, and who approves." },
  approval: { category: "approval", title: () => "It isn't clear who approves the work", action: "Ask for one person with the final word." },
  project: grows("Settle what is being made before anything else."),
  objective: grows("Ask what result the client wants, and use it to say what is left out."),
  features: grows("Ask what people must be able to do, step by step."),
  quantities: grows("Agree on a number, and what happens above it."),
  style: { category: "growth", title: (_, missing) => (missing ? "Nobody has described the look" : "The look may need more rounds than you expect"), action: "Ask for two or three examples the client likes." },
  quality: grows("Turn it into a number or an example that anyone can check."),
  technology: grows("Agree on the tool before you build."),
  testing: grows("Agree on what is tested, and by whom."),
  constraints: grows("Ask for the rules in writing."),
  revisions: { category: "growth", title: () => "There is no limit on changes", action: "Agree on a number of rounds, such as two." },
};

export const actionFor = (id: DecisionId): string => OPEN[id].action;

const START: Record<Level, Severity> = { critical: "high", important: "medium", optional: "low" };
const SEVERAL = /\b(?:and|both|team|board|committee|partners|everyone|all of)\b|[,&]/i;

export type RiskInput = {
  dependencies: Dependencies; deliverables: Deliverable[]; delivery: Delivery;
  scope: Scope; changes: Change[]; messages: { id: string; text?: string }[];
  /** Warning signs of this project type. */
  patterns?: RiskPattern[];
};

export function findRisks({ dependencies: d, deliverables, delivery, scope, changes, messages, patterns = [] }: RiskInput): Risk[] {
  const out: Risk[] = [];
  const nodes = new Map(d.nodes.map((n) => [n.key, n]));
  const byPoint = new Map(d.nodes.map((n) => [n.point.id, n.point]));
  const nothing = `We found nothing about this in ${messages.length === 1 ? "the client's message" : `the client's ${messages.length} messages`}.`;
  const proof = (p: EditablePoint): Evidence[] => {
    const quotes = [p.quote, ...p.others, ...(inConflict(p) ? p.original.rivals.map((r) => r.quote) : [])].flatMap((q) => q ?? [])
      .filter((q, i, all) => all.findIndex((x) => x.messageId === q.messageId && x.start === q.start) === i);
    if (quotes.length) return quotes.map((q) => ({ text: q.text, messageId: q.messageId }));
    return [{ text: p.status === "confirmed" && p.note ? `${ORIGINS[p.origin]}: ${p.note}` : nothing, messageId: "" }];
  };
  const add = (id: string, p: EditablePoint | null, r: Omit<Risk, "id" | "key" | "pointId" | "evidence"> & { evidence?: Evidence[] }) =>
    out.push({ ...r, id: `${r.category}:${id}`, key: p ? keyOf(p.original) : "", pointId: p?.id ?? "", evidence: r.evidence ?? (p ? proof(p) : []) });

  for (const n of d.nodes) {
    const p = n.point;
    const impact = IMPACT[p.decision as DecisionId];
    if (p.status !== "confirmed") {
      const held = n.blocks.map((k) => nodes.get(k)!.point.field);
      const rule = OPEN[p.decision as DecisionId];
      const clash = inConflict(p);
      const level = p.extra?.level ?? impact.level;
      const start = clash ? "high" : START[level];
      // One step up if other requirements can't go on without it.
      const severity = held.length ? RANK[Math.max(0, RANK.indexOf(start) - 1)] : start;
      const kind = { critical: "This is one of the most important decisions.", important: "This decision matters, but some work can start without it.", optional: "This can be settled later." }[level];
      add(n.key, p, {
        category: clash ? "conflict" : rule.category, severity,
        because: `${clash ? "The client gave answers that can't both be true." : kind}${held.length ? ` It holds up ${held.join(", ")}.` : ""}`,
        title: clash ? `Two different answers: ${small(p.field)}` : p.extra ? p.extra.risk : rule.title(p.field, p.status === "missing" && !p.proposal),
        why: `${p.reason} ${p.extra?.why ?? impact.why}`.trim(),
        actions: clash ? ["Ask the client which answer counts. Don't pick one yourself."] : [p.extra?.action ?? rule.action],
        fix: clash ? { do: "review", pointId: p.id } : { do: "ask", pointId: p.id },
      });
    }

    // Things that must be in your hands before the work can start.
    for (const need of n.needs.filter((x) => !x.ready)) {
      const wide = n.impact === "high";
      const shared = { severity: (wide ? "high" : "medium") as Severity, because: wide ? `This part can't start without it, and ${n.allDown.size} other requirements depend on it.` : "This part can't start without it. Other work can go on.", fix: { do: "ready", needId: need.id } as Fix };
      if (need.kind === "approval") add(need.id, p, { ...shared, severity: "low", because: "It matters at the end, not at the start.", category: "approval", title: `The work waits for one approval: ${p.value}`, why: "If this person is away, nothing can be finished.", actions: ["Agree on a date for the review, and on who decides if they are away."] });
      else if (need.kind === "content") add(need.id, p, { ...shared, category: "content", title: `Not here yet: ${small(need.text)}`, why: "The client has to send this. Your work may have to wait for it.", actions: ["Agree on a date for it.", "Use placeholders until it arrives, and say so."] });
      else if (p.decision === "features") add(need.id, p, { ...shared, category: "integration", title: `“${p.field}” needs an outside service, and none is named`, why: "Each service has its own fees, rules and waiting time.", actions: ["Ask the client which service they want, or suggest one."] });
      else add(need.id, p, { ...shared, category: "outside", title: `Not ready yet: ${small(need.text)}`, why: "You depend on somebody else for this. ProofBrief can't check if the service or account works.", actions: ["Ask for access now, and test it before you build on it."] });
    }
    if (p.status === "confirmed" && p.decision === "approval" && SEVERAL.test(p.value)) {
      add(`${n.key}:several`, p, { category: "approval", severity: "medium", because: "Each extra person can add a round of changes.", title: "More than one person may have to approve", why: impact.why, actions: ["Ask for one person with the final word."], fix: { do: "review", pointId: p.id } });
    }
  }

  // Finished work that nobody can check, or that is not what the client asked for.
  for (const u of delivery.units) {
    const p = byPoint.get(u.pointId);
    if (!p || !(u.state === "none" || u.state === "unclear") || !(u.deliverable || ["pages", "features", "deliverables", "quantities"].includes(p.decision))) continue;
    add(u.id, p, { category: "deliverable", severity: "medium", because: "You can build it, but you can't show that it is finished.", title: `Nobody can check when “${u.name}” is finished`, why: u.state === "none" ? "It has no acceptance criterion." : "Its acceptance criterion can't be measured.", actions: ["Write one test that anyone can do."], fix: { do: "go", tab: "Delivery" } });
  }
  for (const x of deliverables.filter((x) => x.label.trim() && !agreed(x))) {
    add(x.id, byPoint.get(x.pointId ?? "") ?? null, { category: "deliverable", severity: "medium", because: "The client may expect something else.", title: `The client hasn't agreed to “${x.label.trim()}”`, why: "You added or reworded this deliverable.", evidence: x.pointId ? undefined : [{ text: "You added it. No message mentions it.", messageId: "" }], actions: ["Ask the client to agree, or change it back."], fix: { do: "go", tab: "Delivery" } });
  }

  if (d.nodes.some((n) => n.point.decision === "done" && n.point.status === "confirmed") && !d.nodes.some((n) => n.point.decision === "approval")) {
    const done = d.nodes.find((n) => n.point.decision === "done")!.point;
    add("nobody", done, { category: "approval", severity: "medium", because: "The work can be finished and still not be accepted.", title: "We found nobody named to approve the work", why: IMPACT.approval.why, actions: ["Ask for one person with the final word."], fix: { do: "review", pointId: done.id } });
  }

  for (const c of changes) {
    const now = standing(c, scope.answers[c.id]);
    const p = c.point && byPoint.get(c.point.id) ? c.point : null;
    const evidence: Evidence[] = [{ text: c.words || "You made this change. No message asks for it.", messageId: c.words ? c.messageId : "" }];
    if (now === "waiting" || now === "asked") add(c.id, p, { category: "approval", severity: "medium", because: "You can't start on it until both sides agree.", title: `A change waits for an answer: ${small(c.field)}`, why: `${sentence(c)}. It isn't part of the agreed scope yet.`, evidence, actions: ["Remind the client, and don't start on it before they answer."], fix: { do: "go", tab: "Scope" } });
    // An unclear request is already a risk of its own.
    else if (now === "new" && c.mayAdd && (!c.point || c.point.status === "confirmed")) add(c.id, p, { category: "growth", severity: "medium", because: "It differs from the scope you both approved.", title: `This may add work: ${small(c.field)}`, why: `${sentence(c)}. ${c.mayAdd}`, evidence, actions: ["Decide in ScopeGuard, and get the client's answer in writing."], fix: { do: "go", tab: "Scope" } });
  }

  // Words that often lead to trouble in this kind of project.
  for (const x of patterns) {
    const said = messages.flatMap((m) => { const q = mention(m.text ?? "", x.words); return q && !NEGATION.test(q.text) ? [{ text: q.text, messageId: m.id }] : []; });
    if (said.length) add(`sign:${x.title}`, null, { category: "growth", severity: x.severity, because: "The client's words match a warning sign for this project type.", title: x.title, why: x.why, evidence: said, actions: [x.action], fix: { do: "go", tab: "Questions" } });
  }

  for (const c of d.circles) {
    const names = [...c, c[0]].map((k) => nodes.get(k)!.point.field).join(" → ");
    add([...c].sort().join("+"), nodes.get(c[0])!.point, { category: "conflict", severity: "high", because: "Nobody can start on any of them.", title: "Some requirements wait for each other", why: `${names}.`, evidence: [{ text: "This comes from the links under Graph, Dependencies.", messageId: "" }], actions: ["Remove one of the links."], fix: { do: "go", tab: "Graph" } });
  }

  const first = new Map(d.order.map((s, i) => [s.key, i]));
  const place = (r: Risk) => first.get(r.key) ?? 99;
  return out.sort((a, b) => RANK.indexOf(a.severity) - RANK.indexOf(b.severity) || place(a) - place(b));
}

/** The user's choice. It holds only while the facts are the same. */
export type Choice = { to: "accepted" | "dismissed"; note: string; at: string; facts: string; severity: Severity };
export type Tracked = { risk: Risk; at: string; /** Empty while it is still there. */ resolvedAt: string; how: string };
export type RiskLog = { choices: Record<string, Choice>; found: Record<string, Tracked> };
export const NO_RISKS: RiskLog = { choices: {}, found: {} };

export type State = "open" | "accepted" | "dismissed" | "resolved";
export const STATES: Record<State, string> = { open: "Open", accepted: "Accepted", dismissed: "Dismissed", resolved: "Resolved" };
export type Listed = Tracked & { state: State; note: string; /** The user had decided, but something changed since. */ reopened: boolean };

const factsOf = (r: Risk) => JSON.stringify([r.title, r.why, r.evidence]);
export const choose = (log: RiskLog, r: Risk, to: Choice["to"], note: string, at: string): RiskLog =>
  note.trim() ? { ...log, choices: { ...log.choices, [r.id]: { to, note: note.trim(), at, facts: factsOf(r), severity: r.severity } } } : log;
export const reopen = (log: RiskLog, id: string): RiskLog => ({ ...log, choices: Object.fromEntries(Object.entries(log.choices).filter(([k]) => k !== id)) });

/** Writes down new risks, and the ones that went away. Returns the same log if nothing changed. */
export function track(log: RiskLog, risks: Risk[], points: EditablePoint[], at: string): RiskLog {
  const found = { ...log.found };
  let changed = false;
  const set = (id: string, t: Tracked) => { found[id] = t; changed = true; };
  for (const r of risks) {
    const was = log.found[r.id];
    if (!was || was.resolvedAt) set(r.id, { risk: r, at, resolvedAt: "", how: "" });
    else if (JSON.stringify(was.risk) !== JSON.stringify(r)) set(r.id, { ...was, risk: r });
  }
  for (const [id, t] of Object.entries(log.found)) {
    if (t.resolvedAt || risks.some((r) => r.id === id)) continue;
    const p = points.find((x) => keyOf(x.original) === t.risk.key);
    const how = t.risk.fix.do === "ready" && p?.status === "confirmed" && !p.removed ? "You marked it as ready."
      : p?.removed ? `${p.field} was removed from the project.`
      : p?.status === "confirmed" && (t.risk.fix.do === "ask" || t.risk.fix.do === "review") ? `${p.field}: ${p.value}. ${ORIGINS[p.origin]}${p.note && p.origin !== "client" ? `: ${p.note}` : ""}.`.replace(/\.\.$/, ".")
      : "The cause is no longer there.";
    set(id, { ...t, resolvedAt: at, how });
  }
  return changed ? { ...log, found } : log;
}

export function listRisks(log: RiskLog, risks: Risk[]): Listed[] {
  const now = risks.map((r): Listed => {
    const c = log.choices[r.id];
    const holds = !!c && c.facts === factsOf(r) && RANK.indexOf(r.severity) >= RANK.indexOf(c.severity);
    const t = log.found[r.id];
    return { risk: r, at: t?.at ?? "", resolvedAt: "", how: "", state: holds ? c.to : "open", note: holds ? c.note : "", reopened: !!c && !holds };
  });
  const gone = Object.values(log.found).filter((t) => t.resolvedAt && !risks.some((r) => r.id === t.risk.id)).map((t): Listed => ({ ...t, state: "resolved", note: "", reopened: false }));
  return [...now, ...gone.sort((a, b) => b.resolvedAt.localeCompare(a.resolvedAt))];
}

export const RISK_NOTICE = "These risks show what to check. They are not predictions. The severity comes from fixed rules, not from past projects, and a short list doesn't mean that nothing can go wrong.";

export function riskReport(list: Listed[], title: string, messages: { id: string }[], when: (at: string) => string): { title: string; sections: { title: string; lines: string[] }[] } {
  const of = (s: State) => list.filter((x) => x.state === s);
  const open = of("open");
  const line = ({ risk: r, note, resolvedAt, how, state }: Listed) => [
    `${SEVERITIES[r.severity]}, ${small(CATEGORIES[r.category])}: ${r.title}.`, r.why,
    `Why ${SEVERITIES[r.severity].toLowerCase()}: ${r.because}`,
    `Evidence: ${r.evidence.map((e) => (e.messageId ? `“${e.text}” (message ${messages.findIndex((m) => m.id === e.messageId) + 1 || "removed"})` : e.text)).join("; ")}${/[.]$/.test(r.evidence.at(-1)?.text ?? "") && !r.evidence.at(-1)?.messageId ? "" : "."}`,
    state === "resolved" ? `Resolved ${when(resolvedAt)}. ${how}` : state === "open" ? `What to do: ${r.actions.join(" ")}` : `You ${state} it: ${note.replace(/\.$/, "")}.`,
  ].join(" ");
  const section = (name: string, s: State) => ({ title: `${name} (${of(s).length})`, lines: of(s).length ? of(s).map(line) : ["None."] });
  return {
    title: `Risk report: ${title}`,
    sections: [
      { title: "Summary", lines: [
        `${open.length} open: ${RANK.map((s) => `${open.filter((x) => x.risk.severity === s).length} ${SEVERITIES[s].toLowerCase()}`).join(", ")}.`,
        `${of("accepted").length} accepted, ${of("dismissed").length} dismissed, ${of("resolved").length} resolved.`,
      ] },
      section("Open risks", "open"), section("Accepted risks", "accepted"), section("Dismissed risks", "dismissed"), section("Resolved risks", "resolved"),
      { title: "How to read this", lines: [RISK_NOTICE] },
    ],
  };
}
