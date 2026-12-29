import { askedFor, decision, type DecisionId } from "./engine/checklist";
import { LIMIT, NEGATION } from "./engine/lexicon";
import { ask } from "./engine/phrases";
import type { Language } from "./language";
import { agreed, openQuestions, relabel, sentence, toEditable, TO_BE_CONFIRMED, type Deliverable, type EditablePoint } from "./points";
import { inOrder, SOURCES, type Category, type Message } from "./project";

// The brief, section by section. The preview, the copied text, the PDF and the JSON all come from here,
// so they can never disagree. Our own ideas appear under Assumptions and nowhere else.

export const SECTIONS = {
  overview: "Overview",
  objectives: "Objectives",
  scope: "Scope",
  deliverables: "Deliverables",
  outOfScope: "Out of scope",
  functional: "Functional requirements",
  quality: "Non-functional requirements",
  design: "Design requirements",
  content: "Content responsibilities",
  technical: "Technical requirements",
  constraints: "Constraints",
  budget: "Budget",
  deadline: "Deadline",
  approval: "Approval",
  assumptions: "Assumptions",
  unresolved: "Unresolved decisions",
} as const;
export type SectionId = keyof typeof SECTIONS;
export const SECTION_IDS = Object.keys(SECTIONS) as SectionId[];

/** Which decisions belong where. Every decision has exactly one place. The first is used for requirements the user adds. */
export const HOLDS: Partial<Record<SectionId, DecisionId[]>> = {
  objectives: ["objective"],
  scope: ["pages", "project"],
  deliverables: ["deliverables"],
  functional: ["features"],
  quality: ["quality"],
  design: ["style"],
  content: ["clientTasks", "builderTasks", "images", "text"],
  technical: ["technology", "integrations", "hosting", "testing"],
  constraints: ["constraints", "quantities", "revisions"],
  budget: ["payment", "budget"],
  deadline: ["delivery", "deadline"],
  approval: ["approval", "done"],
};
/** Sections that take a new requirement. */
export const CAN_ADD = SECTION_IDS.filter((s) => s === "outOfScope" || HOLDS[s]);

const CAN_BE_LEFT_OUT = new Set(["pages", "features", "deliverables", "integrations", "builderTasks"]);
const LEFT_OUT = /^(?:no|not|without|don['’]?t|do not)\s/iu;

/** "No blog" is out of scope. "No more than 5 pages" is a limit, so it is not. */
export function isLeftOut(p: EditablePoint): boolean {
  const text = (p.value || p.proposal).trim();
  if (!CAN_BE_LEFT_OUT.has(p.decision) || !text || LIMIT.test(text)) return false;
  return LEFT_OUT.test(text) || (!/[a-z]/i.test(text) && NEGATION.test(text));
}

export function sectionOf(p: EditablePoint): SectionId {
  if (isLeftOut(p)) return "outOfScope";
  return SECTION_IDS.find((s) => HOLDS[s]?.includes(p.decision as DecisionId)) ?? "scope";
}

/** Points of one section, in the order of a normal brief. Checklist items already stand for some deliverables. */
export const pointsIn = (section: SectionId, points: EditablePoint[], deliverables: Deliverable[]): EditablePoint[] =>
  points.filter((p) => sectionOf(p) === section
    && !(p.decision === "deliverables" && p.status === "confirmed" && !p.removed && deliverables.some((d) => d.pointId === p.id)));

const bare = (s: string) => s.trim().replace(/[.;,\s]+$/, "");
const BEHIND = { client: "", answered: "", reported: "client told us", judged: "our reading" } as const;
const settled = (p: EditablePoint) => p.status === "confirmed" && p.value.trim() !== "";

/** Written only from confirmed details. */
export function writeOverview(points: EditablePoint[]): string {
  const said = (...ids: DecisionId[]) =>
    points.filter((p) => settled(p) && !isLeftOut(p) && ids.includes(p.decision as DecisionId))
      .map((p) => bare(p.value) + (p.origin === "judged" ? " (our reading)" : ""));
  const line = (label: string, list: string[]) => (list.length ? [`${label}: ${list.join("; ")}.`] : []);
  const open = points.filter((p) => !settled(p)).length;
  const [project] = said("project");
  return [
    project ? `${sentence(project)}.` : `Project: ${TO_BE_CONFIRMED.toLowerCase()}.`,
    ...line("Goal", said("objective")),
    ...line("It includes", said("pages", "features", "deliverables")),
    `Budget: ${said("budget")[0] ?? TO_BE_CONFIRMED.toLowerCase()}.`,
    `Deadline: ${said("deadline")[0] ?? TO_BE_CONFIRMED.toLowerCase()}.`,
    ...(open ? [`${open} ${open === 1 ? "decision is" : "decisions are"} still open.`] : []),
  ].join(" ");
}

export type Line = {
  name: string;
  value: string;
  /** Who stands behind it, if it isn't the client's own words. */
  by: string;
  /** Where it came from. */
  source: string;
  open: boolean;
};
export type BriefSection = { id: SectionId | "changes"; title: string; text: string; lines: Line[] };
export type Brief = { title: string; projectId: string; open: number; sections: BriefSection[] };

export type BriefInput = {
  title: string;
  projectId: string;
  category: Category;
  points: EditablePoint[];
  deliverables: Deliverable[];
  messages: Message[];
  /** null while the generated overview is used. */
  overview: string | null;
  order: SectionId[];
  /** Differences from the approved scope that nobody has approved. */
  pending?: { name: string; value: string }[];
};

export function buildBrief(b: BriefInput): Brief {
  const points = b.points.filter((p) => !p.removed);
  const messages = inOrder(b.messages);
  const words = (p: EditablePoint) => {
    if (p.status === "confirmed" && p.origin === "reported") return `The client told us: ${p.note}${p.ruling?.against.length ? `. Not: ${p.ruling.against.join(", ")}` : ""}`;
    if (!p.quote) return "";
    const n = messages.findIndex((m) => m.id === p.quote!.messageId);
    const place = n < 0 ? "" : ` (message ${n + 1}, ${SOURCES[messages[n].source].toLowerCase()})`;
    return `“${p.quote.text}”${place}${p.origin === "judged" ? `. Our reading: ${p.note}` : ""}`;
  };
  const line = (p: EditablePoint): Line =>
    settled(p)
      ? { name: p.field, value: p.value.trim(), by: BEHIND[p.origin], source: words(p), open: false }
      : { name: p.field, value: TO_BE_CONFIRMED, by: "", source: words(p), open: true };
  const items = b.deliverables.filter((d) => d.label.trim());

  const make = (id: SectionId): BriefSection[] => {
    const section = (lines: Line[], text = "") => [{ id, title: SECTIONS[id], text, lines }];
    const needed = (lines: Line[]) => section(lines, lines.length ? "" : TO_BE_CONFIRMED);
    if (id === "overview") {
      const own = b.overview?.trim();
      return section([], own ? `${own} (our wording)` : writeOverview(points));
    }
    if (id === "assumptions") {
      const ours = [
        ...points.filter((p) => !settled(p) && p.proposal).map((p) => ({ name: p.field, value: p.proposal })),
        ...items.filter((d) => !agreed(d)).map((d) => ({ name: "Deliverable", value: d.label.trim() })),
      ];
      return ours.length ? section(ours.map((x) => ({ ...x, by: "not agreed yet", source: "", open: true }))) : [];
    }
    if (id === "unresolved") {
      const list = openQuestions(points);
      return list.length ? section(list.map((p) => ({ name: p.field, value: p.question.trim() || TO_BE_CONFIRMED, by: "", source: "", open: true }))) : [];
    }
    const mine = pointsIn(id, points, b.deliverables);
    if (id === "outOfScope") {
      // Only what the client has ruled out. An idea of ours stays under Assumptions.
      const out = mine.filter(settled).map(line);
      return out.length ? section(out) : [];
    }
    if (id === "deliverables") {
      const owner = new Map(points.map((p) => [p.id, p]));
      return needed([
        ...items.filter(agreed).map((d) => {
          const p = owner.get(d.pointId!);
          return { name: "", value: d.label.trim(), by: p ? BEHIND[p.origin] : "", source: p ? words(p) : "", open: false };
        }),
        ...mine.map(line),
      ]);
    }
    if (id === "functional" && !mine.length && !askedFor(b.category).some((d) => d.id === "features")) return []; // A logo has no features.
    return needed(mine.map(line));
  };
  return { title: b.title, projectId: b.projectId, open: points.filter((p) => !settled(p)).length, sections: [
    ...b.order.flatMap(make),
    ...(b.pending?.length ? [{ id: "changes" as const, title: "Changes not approved yet", text: "", lines: b.pending.map((x) => ({ ...x, by: "", source: "", open: true })) }] : []),
  ] };
}

export const lineText = (l: Line): string => `${l.name ? `${l.name}: ` : ""}${l.value}${l.by ? ` (${l.by})` : ""}`;

export const briefText = (b: Brief): string =>
  [
    b.title,
    `Project brief, ${b.projectId}`,
    ...b.sections.flatMap((s) => [
      "",
      s.title.toUpperCase(),
      ...(s.text ? [s.text] : []),
      ...s.lines.map((l) => (s.id === "deliverables" && !l.name ? `- ${lineText(l)}` : lineText(l))),
    ]),
  ].join("\n");

/** Moves a section one place. Returns the same order at the ends. */
export function move(order: SectionId[], id: SectionId, by: 1 | -1): SectionId[] {
  const at = order.indexOf(id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= order.length) return order;
  const next = [...order];
  [next[at], next[to]] = [next[to], next[at]];
  return next;
}

export type NewRequirement = {
  section: SectionId;
  name: string;
  value: string;
  origin: "reported" | "proposal";
  /** When and how the client said it. Needed for "reported". */
  note: string;
};

/** A requirement the user adds. It has no quote, so it is either reported with a reason or only our idea. */
export function addRequirement(r: NewRequirement, id: string, language: Language, category: Category): EditablePoint | null {
  const [name, note] = [r.name.trim(), r.note.trim()];
  let value = r.value.trim();
  if (!name || !value || (r.origin === "reported" && !note)) return null;
  const what: DecisionId = r.section === "outOfScope" ? "features" : (HOLDS[r.section]?.[0] ?? "features");
  if (r.section === "outOfScope" && !LEFT_OUT.test(`${value} `) && !NEGATION.test(value)) value = `No ${value.charAt(0).toLowerCase()}${value.slice(1)}`;
  const d = decision(what, category);
  const blank = toEditable({
    id: `added-${id}`, decision: what, field: name, value: "", status: "missing", quote: null, others: [], conflict: false, rivals: [], trail: [],
    reason: "You added this. It isn't in the client's messages.", question: ask(what, language, category), priority: d.priority,
    ambiguities: [], checks: null, inferred: null, foundBy: [], deliverables: [],
  });
  return r.origin === "reported"
    ? relabel(blank, { to: "confirmed", origin: "reported", value, note }, language)
    : relabel(blank, { to: "proposal", value }, language);
}
