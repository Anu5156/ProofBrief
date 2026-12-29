import { z } from "zod";
import { topicOf, TOPICS } from "./engine/checklist";
import type { Brief } from "./brief";
import type { Delivery } from "./delivery";
import { NOTICE, standing, type Change, type Scope } from "./scope";
import type { Dependencies } from "./dependencies";
import { PARTS, READINESS_NOTICE, type Readiness } from "./readiness";
import type { Request } from "./simulate";
import type { Listed } from "./risks";
import { reqId, type Ids } from "./graph";
import type { Entry } from "./history";
import { agreed, isAdded, keyOf, levelOf, TO_BE_CONFIRMED, type Deliverable, type EditablePoint } from "./points";
import { inOrder, type Message } from "./project";

// The brief as structured JSON, for other tools. Checked against its own schema before download.

const sourceSchema = z.object({
  message: z.number().int().min(1),
  words: z.string().min(1),
  start: z.number().int().min(0),
  end: z.number().int().min(1),
});
export const briefSchema = z.object({
  format: z.literal("proofbrief/13"),
  project: z.object({ id: z.string(), title: z.string(), category: z.string(), type: z.string() }),
  requirements: z.array(
    z.object({
      /** Stays the same while the project is open. */
      id: z.string(),
      topic: z.string(),
      name: z.string(),
      status: z.enum(["confirmed", "unclear", "missing"]),
      value: z.string().nullable(),
      /** "client" and "answered" are backed by the client's own words. */
      confirmedBy: z.enum(["client", "answered", "reported", "judged"]).nullable(),
      note: z.string().nullable(),
      ourSuggestion: z.string().nullable(),
      vagueWords: z.array(z.object({ word: z.string(), why: z.string(), clarify: z.array(z.string()), meaning: z.string().nullable() })),
      rejectedGuess: z.string().nullable(),
      /** The original evidence. It stays here even if the label was changed. */
      proof: z.array(sourceSchema),
      /** What each message did to it, oldest first. */
      conversation: z.array(z.object({ message: z.number().int().min(1), did: z.string(), words: z.string(), status: z.string(), value: z.string().nullable() })),
      /** Statements that can't all be true, and the final decision if there is one. */
      conflict: z.object({
        why: z.string(),
        statements: z.array(z.object({ message: z.number().int().min(1), words: z.string(), value: z.string() })),
        decision: z.object({ value: z.string(), decidedBy: z.enum(["reported", "judged"]), note: z.string(), rejected: z.array(z.string()) }).nullable(),
      }).nullable(),
      firstLabel: z.enum(["confirmed", "unclear", "missing"]),
      question: z.string().nullable(),
      importance: z.enum(["critical", "important", "optional"]).nullable(),
      /** The user added it. There is no quote from the client. */
      addedByTeam: z.boolean(),
      /** The user took it out of the brief. */
      removed: z.boolean(),
    }),
  ),
  history: z.array(z.object({ at: z.string(), who: z.string(), text: z.string() })),
  deliverables: z.array(z.object({ name: z.string(), done: z.boolean(), agreed: z.boolean() })),
  /** The brief as people read it, in the order the user chose. */
  brief: z.array(z.object({ section: z.string(), text: z.string().nullable(), lines: z.array(z.object({ name: z.string(), value: z.string(), open: z.boolean() })) })),
  /** `from` needs `to`. "usual" links come from our table, not from this client. */
  dependencies: z.object({
    links: z.array(z.object({ from: z.string(), to: z.string(), kind: z.string(), why: z.string(), blocks: z.boolean(), source: z.enum(["usual", "words", "you"]) })),
    settleFirst: z.array(z.string()),
    circles: z.array(z.array(z.string())),
  }),
  /** What to check, from fixed rules. Not a prediction. `requirement` is null if it is about no single one. */
  risks: z.array(z.object({
    category: z.string(), severity: z.enum(["high", "medium", "low"]), why: z.string(), title: z.string(), reason: z.string(), requirement: z.string().nullable(),
    evidence: z.array(z.object({ text: z.string(), message: z.number().int().min(1).nullable() })), actions: z.array(z.string()),
    status: z.enum(["open", "accepted", "dismissed", "resolved"]), note: z.string().nullable(),
  })),
  /** How clear the requirements are, by a fixed formula. Read `notice` before you use the number. */
  readiness: z.object({
    notice: z.string(), score: z.number().int().min(0).max(100), average: z.number().int(), limitedBecause: z.string().nullable(), meaning: z.string(),
    parts: z.array(z.object({ name: z.string(), score: z.number().nullable(), sharePercent: z.number() })),
    lowers: z.array(z.object({ name: z.string(), part: z.string(), takesOff: z.number(), why: z.string(), action: z.string() })),
  }).nullable(),
  /** Formal requests only. A simulation that is still open is never exported. */
  changeRequests: z.array(z.object({
    id: z.string(), at: z.string(), changes: z.array(z.object({ name: z.string(), before: z.string().nullable(), after: z.string().nullable() })), mayAffect: z.array(z.string()),
    yourNote: z.string().nullable(), status: z.enum(["draft", "sent", "approved", "rejected"]), clientNote: z.string().nullable(), inTheProject: z.boolean(),
  })),
  /** Null until the user saves an approved scope. */
  scope: z.object({
    notice: z.string(),
    versions: z.array(z.object({ number: z.number(), at: z.string(), approved: z.string(), changes: z.array(z.string()), items: z.array(z.object({ name: z.string(), value: z.string(), proof: z.string(), deliverables: z.array(z.string()), criteria: z.array(z.string()) })) })),
    differences: z.array(z.object({ name: z.string(), kind: z.string(), area: z.string(), before: z.string().nullable(), after: z.string(), words: z.string().nullable(), mayAddWork: z.string().nullable(), status: z.string(), yourNote: z.string().nullable(), clientNote: z.string().nullable(), effect: z.string().nullable() })),
    history: z.array(z.object({ at: z.string(), who: z.string(), text: z.string() })),
  }).nullable(),
  delivery: z.object({
    conditions: z.array(z.object({ text: z.string(), have: z.number(), of: z.number(), met: z.boolean() })),
    items: z.array(z.object({
      /** The name in `requirements` that this belongs to. */
      requirement: z.string(),
      name: z.string(),
      progress: z.string(),
      criteria: z.array(z.object({ text: z.string(), approvedBy: z.enum(["client", "reported", "agreed"]).nullable(), note: z.string().nullable(), test: z.object({ start: z.string(), act: z.string() }), result: z.enum(["pass", "fail"]).nullable() })),
      tasks: z.array(z.object({ text: z.string(), done: z.boolean() })),
    })),
    final: z.array(z.object({ text: z.string(), done: z.boolean() })),
    handover: z.array(z.object({ text: z.string(), done: z.boolean() })),
  }),
});
export type BriefJson = z.infer<typeof briefSchema>;

export function briefJson(
  project: BriefJson["project"],
  messages: Message[],
  points: EditablePoint[],
  deliverables: Deliverable[],
  history: Entry[],
  brief: Brief,
  delivery: Delivery,
  scope?: Scope & { changes: Change[] },
  ids: Ids = {},
  dependencies?: Dependencies,
  risks: Listed[] = [],
  readiness?: Readiness,
  requests: Request[] = [],
): BriefJson {
  const number = new Map(inOrder(messages).map((m, i) => [m.id, i + 1]));
  return briefSchema.parse({
    format: "proofbrief/13",
    project,
    requirements: points.map((p) => {
      const settled = p.status === "confirmed";
      return {
        id: reqId(ids[keyOf(p.original)]),
        topic: TOPICS[topicOf(p.decision)],
        name: p.field,
        status: p.status,
        value: settled ? p.value : null,
        confirmedBy: settled ? p.origin : null,
        note: p.note || null,
        ourSuggestion: p.proposal || null,
        vagueWords: p.original.ambiguities.map((a) => ({ ...a, meaning: p.resolved[a.word]?.meaning ?? null })),
        rejectedGuess: p.original.inferred,
        proof: p.origin === "answered" || p.original.quote
          ? (p.origin === "answered" ? [p.quote!, ...p.others] : [p.original.quote!, ...p.original.others]).map((q) => ({ message: number.get(q.messageId), words: q.text, start: q.start, end: q.end }))
          : [],
        conversation: p.original.trail.map((s) => ({ message: number.get(s.messageId)!, did: s.kind, words: s.words, status: s.status, value: s.value || null })),
        conflict: p.original.rivals.length
          ? {
              why: p.original.reason,
              statements: p.original.rivals.map((x) => ({ message: number.get(x.quote.messageId)!, words: x.quote.text, value: x.value })),
              decision: p.ruling && { value: p.ruling.value, decidedBy: p.ruling.origin, note: p.ruling.note, rejected: p.ruling.against },
            }
          : null,
        firstLabel: p.original.status,
        question: settled ? null : p.question || TO_BE_CONFIRMED,
        importance: settled ? null : levelOf(p),
        addedByTeam: isAdded(p),
        removed: p.removed,
      };
    }),
    history: history.map(({ at, who, text }) => ({ at, who, text })),
    deliverables: deliverables
      .filter((d) => d.label.trim())
      .map((d) => ({ name: d.label.trim(), done: d.done, agreed: agreed(d) })),
    brief: brief.sections.map((x) => ({ section: x.title, text: x.text || null, lines: x.lines.map(({ name, value, open }) => ({ name, value, open })) })),
    dependencies: {
      links: (dependencies?.edges ?? []).map((e) => ({ from: reqId(ids[e.from]), to: reqId(ids[e.to]), kind: e.kind, why: e.why, blocks: e.blocks, source: e.by })),
      settleFirst: (dependencies?.order ?? []).map((s) => reqId(ids[s.key])),
      circles: (dependencies?.circles ?? []).map((c) => c.map((k) => reqId(ids[k]))),
    },
    risks: risks.map((x) => ({
      category: x.risk.category, severity: x.risk.severity, why: x.risk.because, title: x.risk.title, reason: x.risk.why, requirement: x.risk.key ? reqId(ids[x.risk.key]) : null,
      evidence: x.risk.evidence.map((e) => ({ text: e.text, message: inOrder(messages).findIndex((m) => m.id === e.messageId) + 1 || null })), actions: x.risk.actions,
      status: x.state, note: x.note || x.how || null,
    })),
    readiness: readiness ? {
      notice: READINESS_NOTICE, score: readiness.score, average: readiness.average, limitedBecause: readiness.limit?.why ?? null, meaning: readiness.band,
      parts: readiness.parts.map((p) => ({ name: PARTS[p.id].name, score: p.score, sharePercent: p.share })),
      lowers: readiness.factors.map((f) => ({ name: f.name, part: PARTS[f.part].name, takesOff: f.costs, why: f.why, action: f.action })),
    } : null,
    changeRequests: requests.map((r) => ({
      id: r.id, at: r.at, changes: r.rows.map((x) => ({ name: x.name, before: x.isNew ? null : x.before, after: x.gone ? null : x.after })), mayAffect: r.affected,
      yourNote: r.effect || null, status: r.status, clientNote: r.note || null, inTheProject: r.appliedAt !== "",
    })),
    scope: scope?.versions.length
      ? {
          notice: NOTICE,
          versions: scope.versions.map((v) => ({ number: v.number, at: v.at, approved: v.note, changes: v.changes, items: v.items.map((i) => ({ name: i.field, value: i.value, proof: i.proof, deliverables: i.deliverables, criteria: i.criteria })) })),
          differences: scope.changes.map((c) => {
            const a = scope.answers[c.id] ?? {};
            return { name: c.field, kind: c.kind, area: c.area, before: c.before || null, after: c.after, words: c.words || null, mayAddWork: c.mayAdd || null, status: standing(c, a), yourNote: a.yourNote || null, clientNote: a.clientNote || null, effect: a.effect || null };
          }),
          history: scope.events,
        }
      : null,
    delivery: {
      conditions: delivery.conditions,
      items: delivery.units.map((u) => ({
        requirement: points.find((p) => p.id === u.pointId)!.field,
        name: u.name,
        progress: u.progress,
        criteria: u.criteria.map((c) => ({ text: c.text, approvedBy: c.standing === "proposed" ? null : c.standing, note: c.note || null, test: { start: c.test.start, act: c.test.act }, result: c.result })),
        tasks: u.tasks.map(({ text, done }) => ({ text, done })),
      })),
      final: delivery.final.map(({ text, done }) => ({ text, done })),
      handover: delivery.handover.map(({ text, done }) => ({ text, done })),
    },
  });
}

export function download(name: string, content: string | Uint8Array, type: string) {
  const url = URL.createObjectURL(new Blob([content as BlobPart], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
