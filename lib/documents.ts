import { buildBrief, type BriefInput } from "./brief";
import { affected, checklist, decisionSections, type Decision } from "./decisions";
import { STANDING, type Delivery } from "./delivery";
import type { Entry } from "./history";
import { keyOf, openQuestions, type EditablePoint } from "./points";
import { inOrder, SOURCES, type Message } from "./project";
import { fromLines, type Report, type Section } from "./report";
import { reqId, type Ids } from "./graph";
import { NOTICE, scopeReport, sentence, type Change, type Scope } from "./scope";
import { riskReport, type Listed } from "./risks";
import { compareVersions, PARTS, trackRequirement, type Content, type Version } from "./versions";

// Every document the app can export, built from what is on screen.

export type Sources = {
  input: BriefInput;
  delivery: Delivery;
  scope: Scope;
  changes: Change[];
  risks: Listed[];
  decisions: Decision[];
  versions: Version[];
  history: Entry[];
  ids: Ids;
  /** Today, already written out. */
  date: string;
  when: (at: string) => string;
};

export const DOCUMENTS = {
  all: "Consolidated project report",
  brief: "Project brief",
  checklist: "Deliverables checklist",
  questions: "Clarification questions",
  trace: "Requirements traceability matrix",
  scope: "Scope-change report",
  risks: "Risk report",
  criteria: "Acceptance criteria",
  decisions: "Decision history",
  history: "Project history",
  srs: "Software requirements specification",
} as const;
export type DocumentId = keyof typeof DOCUMENTS;

const live = (s: Sources) => s.input.points.filter((p) => !p.removed);
const numbers = (messages: Message[]) => new Map(inOrder(messages).map((m, i) => [m.id, i + 1]));
const table = (head: string[], rows: string[][], none = "None."): Section["blocks"] => (rows.length ? [{ table: { head, rows } }] : [{ p: none }]);

/** "Message 2, chat: “five pages”", or what the user reported. */
export function reference(p: EditablePoint, messages: Message[]): string {
  if (p.status === "confirmed" && p.origin === "reported") return `Reported by you: ${p.note}`;
  if (!p.quote) return "No source";
  const at = inOrder(messages).findIndex((m) => m.id === p.quote!.messageId);
  return at < 0 ? `“${p.quote.text}”` : `Message ${at + 1}, ${SOURCES[inOrder(messages)[at].source].toLowerCase()}: “${p.quote.text}”`;
}

function briefSections(s: Sources): Section[] {
  return buildBrief(s.input).sections.map((x) => ({
    title: x.title,
    blocks: [
      ...(x.text ? [{ p: x.text }] : []),
      ...(x.lines.length ? [{ list: x.lines.map((l) => `${l.name ? `${l.name}: ` : ""}${l.value}${l.by ? ` (${l.by})` : ""}${l.source ? `\nSource: ${l.source}` : ""}`) }] : []),
    ],
  }));
}

const checklistSections = (s: Sources): Section[] => [
  ...s.delivery.units.map((u) => ({
    title: u.name,
    blocks: [
      { p: `Progress: ${u.progress}${u.detail ? `. ${u.detail}` : ""}` },
      ...(u.tasks.length ? [{ checks: u.tasks.map((t) => ({ text: t.text, done: t.done })) }] : [{ p: "No tasks listed." }]),
    ],
  })),
  { title: "Before delivery", blocks: s.delivery.final.length ? [{ checks: s.delivery.final }] : [{ p: "Nothing listed yet." }] },
  { title: "Handover", blocks: s.delivery.handover.length ? [{ checks: s.delivery.handover }] : [{ p: "Nothing listed yet." }] },
];

const questionSections = (s: Sources): Section[] => [{
  title: "Questions to settle",
  blocks: table(["No.", "Question", "About", "Source"], openQuestions(live(s)).map((p, i) => [String(i + 1), p.question.trim() || "To be written", p.field, reference(p, s.input.messages)]), "There are no open questions."),
}];

function traceSections(s: Sources): Section[] {
  const rows = live(s).map((p) => {
    const units = s.delivery.units.filter((u) => u.pointId === p.id);
    const key = keyOf(p.original);
    return [
      `${reqId(s.ids[key])} ${p.field}`,
      `${p.status === "confirmed" ? p.value : p.proposal || "Not settled"}\n(${p.status})`,
      reference(p, s.input.messages),
      s.input.deliverables.filter((d) => d.pointId === p.id && d.label.trim()).map((d) => d.label.trim()).join("\n") || "None",
      units.flatMap((u) => u.criteria.map((c) => c.text)).join("\n") || "None",
      s.decisions.filter((d) => d.keys.includes(key)).map((d) => `${d.id} (${d.status})`).join("\n") || "None",
    ];
  });
  return [{ title: "Matrix", blocks: table(["Requirement", "Value", "Source", "Deliverables", "Acceptance criteria", "Decisions"], rows) }];
}

function scopeSections(s: Sources): Section[] {
  if (s.scope.versions.length) return fromLines(scopeReport(s.scope, s.changes, s.input.title, s.when).sections);
  return [
    { title: "No approved scope yet", blocks: [{ p: "Save the approved scope first. After that, this report lists what changed." }] },
    ...(s.changes.length ? [{ title: "Differences", blocks: [{ list: s.changes.map((c) => sentence(c)) }] }] : []),
    { title: "How to read this", blocks: [{ p: NOTICE }] },
  ];
}

const riskSections = (s: Sources): Section[] => fromLines(riskReport(s.risks, s.input.title, s.input.messages, s.when).sections);

const criteriaSections = (s: Sources): Section[] =>
  s.delivery.units.length
    ? s.delivery.units.map((u) => ({
      title: u.name,
      blocks: table(["Criterion", "Who it comes from", "How to test", "Result"], u.criteria.map((c) => [
        c.text, `${STANDING[c.standing]}${c.note ? `: ${c.note}` : ""}`, `${c.test.start} ${c.test.act}`.trim(), c.result === "pass" ? "Passed" : c.result === "fail" ? "Failed" : "Not tested",
      ]), "No criteria yet."),
    }))
    : [{ title: "Acceptance criteria", blocks: [{ p: "None yet. They appear when requirements are confirmed." }] }];

function decisionReport(s: Sources): Section[] {
  const nums = numbers(s.input.messages);
  const points = s.input.points;
  const name = (key: string) => points.find((p) => keyOf(p.original) === key)?.field ?? "a removed requirement";
  const values = Object.fromEntries(live(s).map((p) => [keyOf(p.original), p.value || p.proposal]));
  const changed = new Set(s.changes.filter((c) => c.kind !== "settled").map((c) => c.key));
  const hit = s.decisions.map((d) => [d, affected(d, values, changed, name)] as const).filter(([, why]) => why.length);
  return [
    ...decisionSections(s.decisions, name, s.when, (id) => nums.get(id) ?? 0),
    ...(hit.length ? [{ title: "Affected by scope changes", blocks: [{ list: hit.map(([d, why]) => `${d.id} ${d.title}: ${why.join(" ")}`) }] }] : []),
    { title: "Approval checklist", blocks: [{ checks: checklist(s.decisions, live(s).filter((p) => p.status === "confirmed").map((p) => ({ key: keyOf(p.original), name: p.field, value: p.value })), s.scope.versions.length > 0) }] },
  ];
}

function historySections(s: Sources): Section[] {
  return [
    { title: "Saved versions", blocks: table(["Version", "Saved", "By", "Why"], s.versions.map((v) => [String(v.n), s.when(v.at), v.by, v.note])) },
    ...s.versions.slice(1).map((v, i) => {
      const parts = compareVersions(s.versions[i].content as Content, v.content);
      return {
        title: `What changed from version ${s.versions[i].n} to ${v.n}`,
        blocks: parts.length ? parts.flatMap(({ part, diff }) => [
          { p: PARTS[part] },
          { list: [...diff.added.map((x) => `Added: ${x}`), ...diff.removed.map((x) => `Removed: ${x}`), ...diff.changed.map((x) => `Modified${x.name ? ` ${x.name}` : ""}: “${x.before}” is now “${x.after}”`)] },
        ]) : [{ p: "Nothing differs." }],
      };
    }),
    { title: "Each requirement over time", blocks: live(s).flatMap((p) => {
      const steps = trackRequirement(s.versions, keyOf(p.original));
      return steps.length > 1 ? [{ p: `${reqId(s.ids[keyOf(p.original)])} ${p.field}` }, { list: steps.map((x) => `Version ${x.n}, ${s.when(x.at)}, ${x.by}: ${x.text}`) }] : [];
    }) },
    { title: "Every change", blocks: table(["When", "Who", "What"], s.history.filter((e) => !e.quiet).map((e) => [s.when(e.at), e.who, e.text])) },
  ].map((x) => (x.blocks.length ? x : { ...x, blocks: [{ p: "Nothing has changed between versions yet." }] }));
}

const SRS: [string, string[]][] = [
  ["1. Introduction", ["project", "objective"]],
  ["2. Functional requirements", ["pages", "features", "integrations", "deliverables", "quantities"]],
  ["3. Non-functional requirements", ["quality", "testing"]],
  ["4. Design requirements", ["style", "images", "text"]],
  ["5. Technical requirements", ["technology", "hosting"]],
  ["6. Constraints and terms", ["deadline", "budget", "payment", "constraints", "revisions", "approval", "delivery", "done", "clientTasks", "builderTasks"]],
];

/** Only what is confirmed is written as a requirement. Everything open is listed apart. */
function srsSections(s: Sources): Section[] {
  const row = (p: EditablePoint) => [reqId(s.ids[keyOf(p.original)]), p.field, p.value || "To be confirmed", reference(p, s.input.messages)];
  const confirmed = live(s).filter((p) => p.status === "confirmed");
  return [
    ...SRS.map(([title, ids]) => ({ title, blocks: table(["ID", "Requirement", "Detail", "Source"], confirmed.filter((p) => ids.includes(p.decision)).map(row), "Nothing confirmed yet.") })),
    { title: "7. To be confirmed", blocks: table(["ID", "Item", "Question"], live(s).filter((p) => p.status !== "confirmed").map((p) => [reqId(s.ids[keyOf(p.original)]), p.field, p.question || "Not asked"])) },
    ...criteriaSections(s).map((x, i) => (i ? x : { ...x, title: `8. Acceptance criteria: ${x.title}` })),
  ];
}

const BUILD: Record<Exclude<DocumentId, "all">, (s: Sources) => Section[]> = {
  brief: briefSections, checklist: checklistSections, questions: questionSections, trace: traceSections, scope: scopeSections,
  risks: riskSections, criteria: criteriaSections, decisions: decisionReport, history: historySections, srs: srsSections,
};

export function documentFor(id: DocumentId, s: Sources): Report {
  const saved = s.versions.at(-1);
  const approved = s.scope.versions.at(-1);
  const sections = id === "all"
    ? (["brief", "questions", "trace", "criteria", "checklist", "decisions", "scope", "risks"] as const).flatMap((part) =>
      BUILD[part](s).map((x, i) => (i ? x : { ...x, title: `${DOCUMENTS[part]}: ${x.title}` })))
    : BUILD[id](s);
  return {
    title: `${DOCUMENTS[id]}: ${s.input.title}`,
    project: s.input.title,
    projectId: s.input.projectId,
    date: s.date,
    version: `${saved ? `saved version ${saved.n}` : "not saved as a version"}, ${approved ? `approved scope version ${approved.number}` : "scope not approved yet"}`,
    sections,
  };
}
