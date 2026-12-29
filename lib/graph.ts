import type { Round } from "./conversation";
import type { Delivery } from "./delivery";
import { findCircles, findEdges, type Edge } from "./dependencies";
import { forPoint, type Entry } from "./history";
import { agreed, inConflict, keyOf, ORIGINS, type Deliverable, type EditablePoint } from "./points";
import { inOrder, SOURCES, type Message } from "./project";
import type { Status } from "./schema";
import { sentence, standing, STANDINGS, type Change, type Scope } from "./scope";

// ProofGraph: every requirement, and everything that hangs on it.
// It reads what the other parts recorded and checks that each link still leads somewhere.

/** Requirement numbers by key. A number is never used twice, even if its requirement goes away. */
export type Ids = Record<string, number>;
export const giveIds = (ids: Ids, points: EditablePoint[]): Ids => {
  let last = Math.max(0, ...Object.values(ids));
  const fresh = points.map((p) => keyOf(p.original)).filter((k, i, all) => !(k in ids) && all.indexOf(k) === i);
  return fresh.length ? { ...ids, ...Object.fromEntries(fresh.map((k) => [k, ++last])) } : ids;
};
export const reqId = (n: number | undefined): string => (n ? `REQ-${String(n).padStart(3, "0")}` : "REQ-???");

export type LinkKind = "evidence" | "question" | "decision" | "deliverable" | "criterion" | "change" | "approval";
export const LINKS: Record<LinkKind, string> = {
  evidence: "Evidence", question: "Question", decision: "Decision", deliverable: "Deliverable", criterion: "Acceptance criterion", change: "Change request", approval: "Approval",
};
export type Link = { id: string; kind: LinkKind; text: string; /** Extra detail, such as where it came from. */ note: string; messageId: string; broken: boolean };

export type Trace = {
  key: string;
  id: string;
  pointId: string;
  name: string;
  value: string;
  status: Status;
  why: string;
  conflict: boolean;
  links: Link[];
  /** Requirements this one depends on, and those that depend on it, by key. */
  needs: string[];
  neededBy: string[];
  history: Entry[];
  /** Confirmed, but not by the client's own words. */
  orphan: string;
  /** "changed" if a change is about it, "touched" if a change may affect it. */
  affected: "" | "changed" | "touched";
};
export type Problem = { key: string; level: "broken" | "gap"; text: string; fix: string; where: "review" | "delivery" | "scope" | "questions" };
export type Graph = { messages: { id: string; number: number; label: string; text: string }[]; traces: Trace[]; problems: Problem[] };

export type GraphInput = {
  points: EditablePoint[]; messages: Message[]; rounds: Round[]; deliverables: Deliverable[]; delivery: Delivery;
  scope: Scope; changes: Change[]; history: Entry[]; ids: Ids;
  /** With the user's own changes. Without them, the usual ones count. */
  edges?: Edge[];
};

export function buildGraph(g: GraphInput): Graph {
  const ordered = inOrder(g.messages);
  const live = g.points.filter((p) => !p.removed);
  const problems: Problem[] = [];
  const edges = g.edges ?? findEdges(g.points);
  const where = (id: string) => ordered.findIndex((m) => m.id === id) + 1;
  const place = (id: string) => (where(id) ? `message ${where(id)}, ${SOURCES[ordered[where(id) - 1].source].toLowerCase()}` : "a message that is gone");
  const version = g.scope.versions.at(-1);

  const traces = live.map((p): Trace => {
    const key = keyOf(p.original);
    const id = reqId(g.ids[key]);
    const links: Link[] = [];
    const add = (kind: LinkKind, text: string, note = "", messageId = "", broken = false) => links.push({ id: `${id}-${kind[0].toUpperCase()}${links.filter((l) => l.kind === kind).length + 1}`, kind, text, note, messageId, broken });
    const problem = (level: Problem["level"], text: string, fix: string, at: Problem["where"]) => problems.push({ key, level, text, fix, where: at });

    // The client's words. Each one is looked up again, so an old link can't pretend to work.
    const quotes = [...p.original.trail.filter((s) => !p.rejected.includes(`${s.messageId}:${s.start}`)).map((s) => ({ messageId: s.messageId, start: s.start, text: s.words })),
      ...[p.quote, ...p.others].flatMap((q) => q ?? [])]
      .filter((q, i, all) => all.findIndex((x) => x.messageId === q.messageId && x.start === q.start) === i);
    for (const q of quotes) {
      const real = g.messages.find((m) => m.id === q.messageId)?.text.slice(q.start, q.start + q.text.length) === q.text;
      add("evidence", q.text, place(q.messageId), q.messageId, !real);
      if (!real) problem("broken", `The quote “${q.text}” is not in ${place(q.messageId)}.`, "Check the messages again, or remove this quote's requirement.", "review");
    }

    for (const [n, r] of g.rounds.entries()) for (const x of r.items) if (x.key === key || x.pointId === p.id) add("question", x.text, `sent in round ${n + 1}`);
    if (p.status !== "confirmed") {
      const text = p.question.trim();
      if (!text) problem("broken", "This is still open, but no question asks about it.", "Write a question for it.", "questions");
      else if (!links.some((l) => l.kind === "question" && l.text === text)) add("question", text, "not sent yet");
    }

    if (p.ruling) add("decision", `Conflict settled: ${p.ruling.value}`, `${ORIGINS[p.origin]}: ${p.ruling.note}`);
    else if (p.status === "confirmed" && p.origin !== "client") add("decision", `Confirmed as ${p.value}`, `${ORIGINS[p.origin]}: ${p.note}`);
    if (p.proposal) add("decision", `We suggest ${p.proposal}`, "the client hasn't agreed");
    for (const [word, r] of Object.entries(p.resolved)) add("decision", `“${word}” means ${r.meaning}`, `${ORIGINS[r.origin]}: ${r.note}`);

    for (const d of g.deliverables.filter((x) => x.pointId === p.id && x.label.trim())) {
      const ok = agreed(d);
      add("deliverable", d.label.trim(), !ok ? "our change, not agreed" : d.done ? "done" : "not done yet", "", !ok);
      if (!ok) problem("broken", `The deliverable “${d.label.trim()}” no longer says what the client asked for.`, "Change it back, or ask the client.", "delivery");
    }
    const units = g.delivery.units.filter((u) => u.pointId === p.id);
    for (const u of units) {
      for (const c of u.criteria) add("criterion", c.text, `${c.standing === "proposed" ? "proposed" : "agreed"}${c.result ? `, test ${c.result === "pass" ? "passed" : "failed"}` : ""}`);
      if (u.state === "none") problem("gap", `Nobody can check when “${u.name}” is finished.`, "Add an acceptance criterion.", "delivery");
      if (u.state === "unclear") problem("gap", `The criterion for “${u.name}” can't be measured.`, "Use a number, or something anyone can see.", "delivery");
    }

    const mine = g.changes.filter((c) => c.key === key);
    for (const c of mine) add("change", sentence(c), STANDINGS[standing(c, g.scope.answers[c.id])].toLowerCase(), c.messageId);
    for (const v of g.scope.versions) if (v.items.some((i) => i.key === key)) add("approval", `Scope version ${v.number}`, v.note);
    for (const c of units.flatMap((u) => u.criteria)) if (c.standing === "agreed") add("approval", `Criterion: ${c.text}`, c.note);
    for (const c of mine) if (g.scope.answers[c.id]?.client) add("approval", `Change ${g.scope.answers[c.id].client} by the client`, g.scope.answers[c.id].clientNote ?? "");

    const parents = new Set(edges.filter((e) => e.blocks && e.from === key).map((e) => e.to));
    const needs = live.filter((x) => x !== p && parents.has(keyOf(x.original)));
    const openNeeds = needs.filter((x) => x.status !== "confirmed");
    if (p.status === "confirmed" && openNeeds.length) {
      problem("gap", `This is confirmed, but it depends on ${openNeeds.map((x) => `${x.field} (${reqId(g.ids[keyOf(x.original)])})`).join(", ")}, which ${openNeeds.length === 1 ? "is" : "are"} still open.`, "Settle that first. The answer may change this one.", "questions");
    }
    const orphan = p.status !== "confirmed" ? ""
      : !quotes.length ? "The client never wrote this. It rests on your report alone."
      : p.origin === "reported" && !p.ruling ? "The client's words don't prove this. It rests on your report." : "";
    if (orphan) problem("gap", orphan, "Ask the client to write it, so you have proof.", "questions");
    return {
      key, id, pointId: p.id, name: p.field, value: p.status === "confirmed" ? p.value : "", status: p.status, why: p.status === "confirmed" && p.origin !== "client" ? `${ORIGINS[p.origin]}: ${p.note}` : p.reason,
      conflict: inConflict(p), links, needs: needs.map((x) => keyOf(x.original)), neededBy: [], history: forPoint(g.history, p.original), orphan,
      affected: mine.length ? "changed" : g.changes.some((c) => c.touches.includes(key) && standing(c, g.scope.answers[c.id]) !== "declined") ? "touched" : "",
    };
  });
  for (const t of traces) t.neededBy = traces.filter((x) => x.needs.includes(t.key)).map((x) => x.key);

  for (const c of findCircles(edges)) {
    const names = [...c, c[0]].map((k) => traces.find((t) => t.key === k)?.name ?? "").join(" → ");
    problems.push({ key: c[0], level: "broken", text: `These wait for each other: ${names}.`, fix: "Remove one of the links under Dependencies.", where: "review" });
  }

  // Links that start somewhere else and lead to nothing.
  const known = new Set(traces.map((t) => t.key));
  for (const i of version?.items ?? []) if (!known.has(i.key)) {
    problems.push({ key: i.key, level: "broken", text: `Version ${version!.number} of the scope includes “${i.field}: ${i.value}”, but the project no longer has it.`, fix: "Decide about this change in ScopeGuard.", where: "scope" });
  }
  for (const d of g.deliverables) if (d.label.trim() && !live.some((p) => p.id === d.pointId)) {
    problems.push({ key: "", level: "broken", text: `The deliverable “${d.label.trim()}” has no requirement.`, fix: "Link it to a requirement, or remove it.", where: "delivery" });
  }
  const seen = new Map<string, string>();
  for (const t of traces) {
    if (seen.has(t.id) || t.id === "REQ-???") problems.push({ key: t.key, level: "broken", text: `${t.name} has no number of its own.`, fix: "Reload the project.", where: "review" });
    seen.set(t.id, t.key);
  }
  return {
    messages: ordered.map((m, i) => ({ id: m.id, number: i + 1, label: `Message ${i + 1}, ${SOURCES[m.source].toLowerCase()}`, text: m.text })),
    traces, problems: [...problems].sort((a, b) => a.level.localeCompare(b.level)),
  };
}

export type Subset = "all" | "open" | "orphan" | "affected" | "broken";
export const PICKS: Record<Subset, string> = { all: "All", open: "Unresolved", orphan: "Without the client's words", affected: "Affected by changes", broken: "With problems" };
export const pickTraces = (g: Graph, pick: Subset): Trace[] =>
  g.traces.filter((t) => pick === "all" || (pick === "open" && t.status !== "confirmed") || (pick === "orphan" && !!t.orphan) || (pick === "affected" && !!t.affected) || (pick === "broken" && g.problems.some((p) => p.key === t.key)));

const LABEL: Record<Status, string> = { confirmed: "Confirmed", unclear: "Unclear", missing: "Missing" };
export const COLUMNS = ["ID", "Requirement", "Label", "Value", "Evidence", "Questions", "Decisions", "Depends on", "Deliverables", "Acceptance criteria", "Changes", "Approvals", "Problems"] as const;

/** One row for each requirement. The table, the text and the CSV all use it. */
export function traceRows(g: Graph): string[][] {
  const by = new Map(g.traces.map((t) => [t.key, t.id]));
  const list = (t: Trace, kind: LinkKind, note = true) => t.links.filter((l) => l.kind === kind).map((l) => (kind === "evidence" ? `“${l.text}” (${l.note})` : note && l.note ? `${l.text} (${l.note})` : l.text)).join("\n");
  return g.traces.map((t) => [
    t.id, t.name, LABEL[t.status], t.value, list(t, "evidence") || t.orphan, list(t, "question"), list(t, "decision"), t.needs.map((k) => by.get(k)).join(", "),
    list(t, "deliverable"), list(t, "criterion"), list(t, "change"), list(t, "approval"), g.problems.filter((p) => p.key === t.key).map((p) => p.text).join("\n"),
  ]);
}

export const summary = (g: Graph) => ({
  total: g.traces.length,
  proven: g.traces.filter((t) => t.status === "confirmed" && !t.orphan).length,
  open: g.traces.filter((t) => t.status !== "confirmed").length,
  orphans: g.traces.filter((t) => t.orphan).length,
  broken: g.problems.filter((p) => p.level === "broken").length,
});

export function graphText(g: Graph, title: string): string {
  const s = summary(g);
  return [
    `Traceability report: ${title}`,
    `${s.total} requirements. ${s.proven} proven by the client's words, ${s.orphans} without them, ${s.open} still open. ${s.broken} broken links.`,
    ...traceRows(g).flatMap((r) => ["", `${r[0]}  ${r[1]}: ${r[2]}`, ...COLUMNS.slice(3).flatMap((c, i) => (r[i + 3] ? [`  ${c}: ${r[i + 3].replace(/\n/g, "; ")}`] : []))]),
    ...(g.problems.some((p) => !g.traces.some((t) => t.key === p.key)) ? ["", "OTHER BROKEN LINKS", ...g.problems.filter((p) => !g.traces.some((t) => t.key === p.key)).map((p) => `- ${p.text}`)] : []),
  ].join("\n");
}

/** For Excel or Sheets. The client's text must never run as a formula. */
export function graphCsv(g: Graph): string {
  const cell = (s: string) => `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  return "\ufeff" + [[...COLUMNS], ...traceRows(g)].map((r) => r.map(cell).join(",")).join("\r\n");
}
