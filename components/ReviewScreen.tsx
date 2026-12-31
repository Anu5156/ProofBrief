import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { analyze, prepare } from "@/lib/api";
import { detectTemplate } from "@/lib/template-data";
import { addRequirement, buildBrief, SECTION_IDS, type BriefInput, type NewRequirement, type SectionId } from "@/lib/brief";
import { buildDelivery, NO_WORK, type Work } from "@/lib/delivery";
import { guessId, link, linkNumbered, readTurns, type Effect, type Round } from "@/lib/conversation";
import { reportOn } from "@/lib/reply";
import { addEdge, analyseDependencies, findEdges, NO_EDITS, putBackEdge, removeEdge, setReady, type Edits } from "@/lib/dependencies";
import { buildGraph, giveIds, type Ids } from "@/lib/graph";
import { measure, NO_MOVES, record, type Moves } from "@/lib/readiness";
import { applyOps, newRequest, rowText, simulate, type Base, type Op, type Request } from "@/lib/simulate";
import { choose, findRisks, SEVERITIES, listRisks, NO_RISKS, reopen, track, type Fix, type RiskLog } from "@/lib/risks";
import { findChanges, NO_SCOPE, nextVersion, sentence, snapshot, standing, type Scope } from "@/lib/scope";
import { briefJson, download } from "@/lib/export";
import { detectLanguage, LANGUAGES } from "@/lib/language";
import { compare, describeChange, firstLabels, type Entry } from "@/lib/history";
import { deliverablesOf, editValue, inConflict, levelOf, keyOf, relabel, resolveWord, stepId, withoutSteps, mergeDeliverables, mergeEdits, openQuestions, toEditable, type Deliverable, type EditablePoint } from "@/lib/points";
import { buildQuestions, listText, MOST, pick, type Choice } from "@/lib/questions";
import { CATEGORIES, inOrder, localNow, MAX_MESSAGES, MAX_TOTAL, newMessage, resolveCategory, SOURCES, type Message, type Project } from "@/lib/project";
import type { Analysis, Quote } from "@/lib/schema";
import { NextStep } from "./NextStep";
import { BriefTab } from "./BriefTab";
import { GraphTab } from "./GraphTab";
import { ReadinessTab } from "./ReadinessTab";
import { RisksTab } from "./RisksTab";
import { ScopeTab } from "./ScopeTab";
import { DeliveryTab } from "./DeliveryTab";
import { CopyButton } from "./CopyButton";
import { Dialog } from "./Dialog";
import { DetailsFields, type Details, type TypeList } from "./Fields";
import { Gem } from "./Gem";
import { Logo } from "./Logo";
import { NAMES } from "./names";
import { HistoryTab } from "./HistoryTab";
import { NEW_LETTER, QuestionsTab, type Letter } from "./QuestionsTab";
import { ComposeTab, NEW_WRITER, type Writer } from "./ComposeTab";
import type { Facts } from "@/lib/compose";
import { aiAllowed } from "@/lib/consent";
import { findInjection } from "@/lib/privacy";
import { statusOf, type Summary } from "@/lib/workspace";
import { create, move as moveDecision, refusal, STATUS, type Decision } from "@/lib/decisions";
import { STANDING } from "@/lib/delivery";
import { addVersion, type Content, type Version } from "@/lib/versions";
import { itemKey, itemsOf } from "@/lib/review";
import { checkShare, closeShare, createShare, outdated, outdatedDecision, refreshed, snapshotOf, type Share } from "@/lib/share";
import type { Sources } from "@/lib/documents";
import { reqId } from "@/lib/graph";
import { when } from "@/lib/project";
import { DecisionsTab, type Requirement } from "./DecisionsTab";
import { ExportTab } from "./ExportTab";
import { LanguageTab } from "./LanguageTab";
import { TeamTab } from "./TeamTab";
import { finishTask } from "@/lib/usage";
import { scores } from "@/lib/scores";
import { ClientTab } from "./ClientTab";
import { ReviewTab } from "./ReviewTab";

const TAB_HELP: Record<(typeof TABS)[number], string> = {
  Review: "Every point, with the client's words",
  Brief: "The written brief",
  Questions: "What to ask next",
  Scope: "What changed since you agreed",
  Delivery: "Deliverables and acceptance criteria",
  Decisions: "What was decided, and who approved it",
  Client: "Review links and replies",
  Risks: "What could go wrong",
  Readiness: "How ready this is to agree",
  Write: "Draft a message",
  Graph: "Where each detail came from",
  History: "Versions and changes",
  Export: "Documents to download",
  Language: "Languages, quote check and translation",
  Team: "Share with your team",
};
const WHY_NO_AI = {
  quota: "The AI's usage limit is reached for now, so only our own rules ran.",
  timeout: "The AI took too long, so only our own rules ran.",
  key: "The server's AI key or model was refused, so only our own rules ran.",
  server: "The AI service had a problem, so only our own rules ran.",
  unreadable: "The AI's answer couldn't be read, so only our own rules ran.",
} as const;
const TABS = ["Review", "Brief", "Questions", "Scope", "Delivery", "Decisions", "Client", "Risks", "Readiness", "Write", "Graph", "History", "Export", "Language", "Team"] as const;
type Tab = (typeof TABS)[number];
/** Shown at first. The rest are one press away, and the choice is remembered. */
const MAIN: Tab[] = ["Review", "Brief", "Questions", "Scope", "Client", "Readiness", "Export"];
const ALL_TABS = "proofbrief.tabs";

/** A saved project, as it was on this screen. */
export type Kept = Partial<{
  points: EditablePoint[]; deliverables: Deliverable[]; history: Entry[]; overview: string | null; order: SectionId[]; myWork: Work;
  choices: Record<string, Choice>; rounds: Round[]; given: Ids; myEdits: Edits; riskLog: RiskLog; ops: Op[]; effect: string;
  requests: Request[]; moves: Moves; scope: Scope; wrong: string[]; letter: Letter; writer: Writer;
  decisions: Decision[]; versions: Version<Restorable>[]; links: Share[];
  teamNotes: string[];
}>;

/** What restoring a version puts back. */
type Restorable = { messages: Message[]; analysis: Analysis; points: EditablePoint[]; deliverables: Deliverable[]; overview: string | null; order: SectionId[]; myWork: Work };

type Props = {
  project: Project; analysis: Analysis; kept?: Kept; types: TypeList; onTypes: (id: string) => void;
  /** Returns why it couldn't be saved, or an empty string. */
  onSave: (state: Kept & { project: Project; analysis: Analysis }, summary: Summary) => string;
  /** Back to the list. */
  onClose: () => void;
  onDelete: () => void;
};

export function ReviewScreen(props: Props) {
  const { onClose, kept = {} } = props;
  const [project, setProject] = useState(props.project);
  const [analysis, setAnalysis] = useState(props.analysis);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [points, setPoints] = useState<EditablePoint[]>(() => kept.points ?? analysis.points.map(toEditable));
  const [deliverables, setDeliverables] = useState<Deliverable[]>(() => kept.deliverables ?? deliverablesOf(analysis.points));
  const [history, setHistory] = useState<Entry[]>(() => {
    if (kept.history) return kept.history;
    const at = localNow();
    const n = analysis.points.filter((p) => p.status === "confirmed").length;
    return [
      { at, who: "ProofBrief", point: null, text: `First check: ${n} of ${analysis.points.length} points confirmed.` },
      ...firstLabels(analysis.points, at),
    ];
  });
  /** null while the generated overview is used. */
  const [overview, setOverview] = useState<string | null>(kept.overview ?? null);
  const [order, setOrder] = useState<SectionId[]>(kept.order ?? SECTION_IDS);
  /** Criteria, tests and checklists: only what the user did. The rest is written from the points. */
  const [myWork, setWork] = useState<Work>(kept.myWork ?? NO_WORK);
  /** Questions the user ticked, unticked or removed. */
  const [choices, setChoices] = useState<Record<string, Choice>>(kept.choices ?? {});
  const [rounds, setRounds] = useState<Round[]>(kept.rounds ?? []);
  /** Matches between a reply and a question that the user rejected. */
  /** Requirement numbers. They only ever grow, so REQ-004 always means the same thing. */
  const [given, setGiven] = useState<Ids>(() => kept.given ?? giveIds({}, points));
  /** Dependencies the user added or removed, and what is ready. */
  const [myEdits, setEdits] = useState<Edits>(kept.myEdits ?? NO_EDITS);
  // What the project type adds. It is laid under the user's own changes, and never mixed with them.
  const edits: Edits = { ...myEdits, template: project.used?.links };
  const work: Work = { ...myWork, template: project.used?.criteria };
  const patterns = project.used?.patterns;
  /** What the user decided about risks, and when each one came and went. */
  const [riskLog, setRiskLog] = useState<RiskLog>(kept.riskLog ?? NO_RISKS);
  /** A "what if" that touches nothing else, and the requests that came out of one. */
  const [ops, setOps] = useState<Op[]>(kept.ops ?? []);
  const [effect, setEffect] = useState(kept.effect ?? "");
  const [requests, setRequests] = useState<Request[]>(kept.requests ?? []);
  /** Each time the readiness score moved, and why. */
  const [moves, setMoves] = useState<Moves>(kept.moves ?? NO_MOVES);
  const [scope, setScope] = useState<Scope>(kept.scope ?? NO_SCOPE);
  const [wrong, setWrong] = useState<string[]>(kept.wrong ?? []);
  const [letter, setLetter] = useState<Letter>(kept.letter ?? NEW_LETTER);
  const [writer, setWriter] = useState<Writer>(kept.writer ?? NEW_WRITER);
  const [decisions, setDecisions] = useState<Decision[]>(kept.decisions ?? []);
  const [versions, setVersions] = useState<Version<Restorable>[]>(kept.versions ?? []);
  const [links, setLinks] = useState<Share[]>(kept.links ?? []);
  const [teamNotes, setTeamNotes] = useState<string[]>(kept.teamNotes ?? []);
  const [sharing, setSharing] = useState(false);
  const [shareProblem, setShareProblem] = useState("");
  const [saveProblem, setSaveProblem] = useState("");
  const [leaving, setLeaving] = useState(false);
  const [tab, setTab] = useState<Tab>("Review");
  const [selectedId, setSelectedId] = useState(() => (openQuestions(points)[0] ?? points[0])?.id ?? "");
  /** Goes up each time a point is picked in the strip, even if it was already the selected one. */
  const [picked, setPicked] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  // All the tabs don't fit on a small phone, so keep the open one in sight.
  useEffect(() => {
    document.getElementById(`tab-${tab}`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [tab]);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  const update = (id: string, change: (p: EditablePoint) => EditablePoint) =>
    setPoints((all) => all.map((p) => (p.id === id ? change(p) : p)));

  /** Every change to a label or a value goes through here, so it is always written down. */
  const act = (id: string, change: (p: EditablePoint) => EditablePoint) => {
    const before = points.find((p) => p.id === id);
    if (!before) return;
    const after = change(before);
    const text = describeChange(before, after);
    if (!text) return;
    update(id, () => after);
    setHistory((h) => [...h, { at: localNow(), who: "You", point: keyOf(after.original), text }]);
  };

  const log = (text: string, point: string | null = null) => setHistory((h) => [...h, { at: localNow(), who: "You", point, text }]);

  function setRemoved(id: string, removed: boolean) {
    const p = points.find((x) => x.id === id);
    if (!p) return;
    update(id, (x) => ({ ...x, removed }));
    log(`${p.field}: ${removed ? "removed from the brief" : "put back in the brief"}.${removed && p.quote ? ` Proof: “${p.quote.text}”.` : ""}`, keyOf(p.original));
  }

  function add(r: NewRequirement) {
    const p = addRequirement(r, `${Date.now()}`, questionLanguage, category);
    if (!p) return;
    setPoints((all) => [...all, p]);
    log(p.status === "confirmed" ? `${p.field}: you added “${p.value}”. Reported by you. Reason: ${p.note}` : `${p.field}: you suggested “${p.proposal}”. The client hasn't agreed yet.`, keyOf(p.original));
  }

  /** What the user removed from the brief is left out everywhere. */
  const live = points.filter((p) => !p.removed);

  // A checklist item stays only while the point it came from is Confirmed.
  const confirmed = new Set(live.filter((p) => p.status === "confirmed").map((p) => p.id));
  const shown = deliverables.filter((d) => d.pointId === null || confirmed.has(d.pointId));
  const notChecked = analysis.mode !== "full";
  const nothingFound = analysis.points.every((p) => p.quote === null);

  const allText = project.messages.map((m) => m.text).join("\n");
  const language = detectLanguage(allText);
  const questionLanguage = project.language === "auto" ? language.main : project.language;
  const questions = buildQuestions(live, questionLanguage, findEdges(live, edits));
  const chosen = pick(questions, choices);
  const category = resolveCategory(project.category, project.messages);
  const suggested = live.find((p) => p.decision === "project" && p.status === "confirmed")?.value || "Untitled project";
  const title = project.title.trim() || suggested;

  const delivery = buildDelivery({ points: live, deliverables: shown, category, work });
  const dependencies = analyseDependencies({ points: live, deliverables: shown, delivery, category, edits });
  const version = scope.versions.at(-1);
  const reach = (key: string) => [...(dependencies.nodes.find((n) => n.key === key)?.allDown.keys() ?? [])];
  const changes = version ? findChanges(version, { points, deliverables: shown, delivery, reach }) : [];
  const pending = changes.filter((c) => c.kind !== "settled" && c.kind !== "removed" && standing(c, scope.answers[c.id]) !== "approved")
    .map((c) => ({ name: c.field, value: `${c.after}${standing(c, scope.answers[c.id]) === "declined" ? " (not part of the scope)" : ""}` }));
  const input: BriefInput = { title, projectId: project.id, category, points, deliverables: shown, messages: project.messages, overview, order, pending };

  const ids = giveIds(given, points);
  useEffect(() => {
    if (ids !== given) setGiven((g) => giveIds(g, points));
  });

  // Write down every difference once, the first time it shows up.
  const unseen = changes.filter((c) => !scope.seen.includes(c.id));
  useEffect(() => {
    if (!unseen.length || busy) return;
    const at = localNow();
    setScope((s) => {
      const fresh = unseen.filter((c) => !s.seen.includes(c.id));
      return fresh.length ? { ...s, seen: [...s.seen, ...fresh.map((c) => c.id)], events: [...s.events, ...fresh.map((c) => ({ at, who: "ScopeGuard" as const, text: `Found a difference. ${sentence(c)}.` }))] } : s;
    });
  });

  const risks = findRisks({ dependencies, deliverables: shown, delivery, scope, changes, messages: project.messages, patterns });
  useEffect(() => {
    if (!busy) setRiskLog((l) => track(l, risks, points, localNow()));
  });
  const riskList = listRisks(riskLog, risks);

  const readiness = measure({ points, dependencies, delivery, scope, changes });
  useEffect(() => {
    if (!busy) setMoves((m) => record(m, readiness, { messages: project.messages.map((x) => x.id), versions: scope.versions.length, at: localNow() }));
  });

  const base: Base = { points, deliverables, category, language: questionLanguage, work, edits, scope, changes, messages: project.messages, patterns };
  const simulation = tab === "Scope" && ops.length ? simulate(base, ops) : null;
  /** The only way from a simulation into the project: a request that the client approved. */
  function applyRequest(id: string) {
    const r = requests.find((x) => x.id === id);
    if (!r || r.status !== "approved" || r.appliedAt) return;
    const note = `${r.id}, ${r.note}`;
    const after = applyOps(points, r.ops, note, { language: questionLanguage, category });
    const next = mergeDeliverables(deliverables, points, after);
    setPoints(after);
    setDeliverables(next);
    const at = localNow();
    if (version) {
      // Both sides have agreed, so ScopeGuard doesn't ask again. The user still saves the next version.
      const sure = new Set(after.filter((p) => !p.removed && p.status === "confirmed").map((p) => p.id));
      const shownNext = next.filter((d) => d.pointId === null || sure.has(d.pointId));
      const keys = r.rows.map((x) => x.key);
      const mine = findChanges(version, { points: after, deliverables: shownNext, delivery: buildDelivery({ points: after.filter((p) => !p.removed), deliverables: shownNext, category, work }) }).filter((c) => keys.includes(c.key));
      setScope((s) => ({
        ...s, answers: { ...s.answers, ...Object.fromEntries(mine.map((c) => [c.id, { you: "accepted", yourNote: r.id, client: "approved", clientNote: note, effect: r.effect } as const])) },
        events: [...s.events, { at, who: "Client", text: `Approved change request ${r.id}. ${r.note}.`.replace(/\.\.$/, ".") }],
      }));
    }
    setHistory((h) => [...h, ...r.rows.map((x): Entry => ({ at, who: "You", point: x.key, text: `${rowText(x)}${x.isNew ? `, “${x.after}”` : ""}. Change request ${r.id}, approved by the client: ${r.note}.`.replace(/\.\.$/, ".") }))]);
    setRequests((all) => all.map((x) => (x.id === id ? { ...x, appliedAt: at } : x)));
  }

  const openPoints = openQuestions(live);
  const request = requests.filter((r) => !r.appliedAt && r.status !== "rejected").at(-1);
  const facts: Facts = {
    title,
    confirmed: live.filter((p) => p.status === "confirmed").map((p) => ({ field: p.field, value: p.value })),
    questions: chosen.map((q) => q.text),
    open: openPoints.map((p) => p.field),
    ideas: openPoints.filter((p) => p.proposal).map((p) => ({ field: p.field, value: p.proposal })),
    changes: changes.filter((c) => c.kind !== "settled" && !["approved", "declined"].includes(standing(c, scope.answers[c.id]))).map((c) => ({ field: c.field, before: c.before, after: c.after })),
    request: request ? { id: request.id, rows: request.rows.map((r) => ({ field: r.name, before: r.before, after: r.gone ? "" : r.after })), effect: request.effect } : null,
    scopeSaved: !!version,
    deliverables: delivery.units.map((u) => ({ name: u.name, done: u.progress === "Done" })),
  };

  const conflicts = live.filter(inConflict);
  const openRisks = riskList.filter((x) => x.state === "open").map((x) => x.risk);
  const fresh = changes.filter((c) => c.kind !== "settled" && ["new", "unclear"].includes(standing(c, scope.answers[c.id])));
  const brief = {
    questions: openPoints.filter((p) => p.question.trim()).map((p) => p.question.trim()),
    confirmed: facts.confirmed.map((c) => `${c.field}: ${c.value}`),
    unclear: openPoints.filter((p) => p.status === "unclear").map((p) => p.field),
    missing: openPoints.filter((p) => p.status === "missing").map((p) => p.field),
    approvals: [
      ...requests.filter((r) => r.status === "sent").map((r) => `${r.id}: waiting for the client`),
      ...changes.filter((c) => ["asked", "waiting"].includes(standing(c, scope.answers[c.id]))).map((c) => `${c.field}: change waiting for approval`),
    ],
    changes: fresh.map((c) => `${c.field}: ${c.before || "not set"} → ${c.after || "taken out"}`),
    contradictions: conflicts.map((p) => p.field),
    work: { done: delivery.units.filter((u) => u.progress === "Done").length, of: delivery.units.length },
  };
  const values: Record<string, string> = Object.fromEntries(live.map((p) => [keyOf(p.original), p.value || p.proposal]));
  const requirements: Requirement[] = live.map((p) => {
    const key = keyOf(p.original);
    return { key, id: reqId(ids[key]), name: p.field, value: values[key], confirmed: p.status === "confirmed", messageId: p.quote?.messageId ?? "", words: p.quote?.text ?? "" };
  });

  /** Everything a version keeps to compare with. */
  const content: Content = {
    title,
    lines: buildBrief(input).sections.flatMap((s) => [
      ...(s.text ? [{ key: `${s.id}:text`, text: `${s.title}: ${s.text}` }] : []),
      ...s.lines.map((l, i) => ({ key: `${s.id}:${l.name || l.value}:${l.name ? "" : i}`, text: `${s.title}: ${l.name ? `${l.name}: ` : ""}${l.value}` })),
    ]),
    requirements: live.map((p) => ({ key: keyOf(p.original), id: reqId(ids[keyOf(p.original)]), field: p.field, value: p.value || p.proposal, status: p.status, origin: p.origin })),
    messages: inOrder(project.messages).map((m) => ({ key: m.id, text: m.text })),
    criteria: delivery.units.flatMap((u) => u.criteria.map((c) => ({ key: c.id, text: `${u.name}: ${c.text} (${STANDING[c.standing]})` }))),
    scope: (version?.items ?? []).map((i) => ({ key: i.key, text: `${i.field}: ${i.value}` })),
    decisions: decisions.map((d) => ({ key: d.id, text: `${d.id} ${d.title} (${STATUS[d.status]})` })),
  };
  const restorable = (): Restorable => ({ messages: project.messages, analysis, points, deliverables, overview, order, myWork });
  const saveVersion = (note: string, auto = false) =>
    setVersions((list) => addVersion(list, { at: localNow(), by: auto ? "ProofBrief" : "You", note, auto, upto: history.length, content, restore: restorable() }));

  // The first version, and one whenever the conversation or the approved scope changes.
  const last = versions.at(-1);
  const due = !last ? "First version"
    : JSON.stringify(last.content.messages) !== JSON.stringify(content.messages) ? "The conversation changed"
    : JSON.stringify(last.content.scope) !== JSON.stringify(content.scope) ? "The approved scope changed" : "";
  useEffect(() => {
    if (due && !busy) saveVersion(due, true);
  });

  function restore(n: number) {
    const v = versions.find((x) => x.n === n);
    if (!v) return;
    const r = v.restore;
    saveVersion(`Before restoring version ${n}`);
    setProject((p) => ({ ...p, messages: r.messages }));
    setAnalysis(r.analysis);
    setPoints(r.points);
    setDeliverables(r.deliverables);
    setOverview(r.overview);
    setOrder(r.order);
    setWork(r.myWork);
    setSelectedId(r.points[0]?.id ?? "");
    log(`Restored version ${n}, saved ${when(v.at)}.`);
  }

  function decide(id: string, to: Decision["status"], by: string, note: string) {
    setDecisions((all) => moveDecision(all, id, { to, by, note, at: localNow(), values }));
    log(`${id}: ${STATUS[to].toLowerCase()}${to === "approved" || to === "rejected" ? `, decided by ${by.trim()}. ${note.trim()}` : ""}.`.replace(/\.\.$/, "."));
  }

  const waiting = links.flatMap((s) => s.responses.flatMap((r) => itemsOf(r, s.snapshot).filter((i) => !s.handled[itemKey(r.at, i)]).map((i) => `${r.name}: ${i.label}`)));

  async function makeLink(from: string, days: number, code: string) {
    setSharing(true);
    setShareProblem("");
    try {
      const made = await createShare(snapshotOf(input, delivery, decisions, from, teamNotes), days, code);
      setLinks((l) => [...l, made]);
      log("Made a review link for the client.");
    } catch (e) {
      setShareProblem((e as Error).message);
    } finally {
      setSharing(false);
    }
  }

  /** Asks the server about links that can still change. */
  const linksNow = useRef(links);
  linksNow.current = links;
  async function checkLinks(tell: boolean) {
    // A week after it expires, the server removes a link. What it said stays here.
    for (const s of linksNow.current.filter((x) => Date.parse(x.expiresAt) + 7 * 86_400_000 > Date.now())) {
      try {
        const next = refreshed(s, await checkShare(s));
        if (next === s) continue;
        const more = next.responses.length - s.responses.length;
        if (more > 0 && typeof Notification !== "undefined" && Notification.permission === "granted") {
          try { new Notification("Your client replied", { body: title }); } catch { /* Some phones only allow this from a service worker. */ }
        }
        // Keep what was handled while we were waiting.
        setLinks((l) => l.map((x) => (x.id === s.id ? { ...next, handled: x.handled } : x)));
      } catch (e) {
        if (tell) setShareProblem((e as Error).message);
      }
    }
  }
  useEffect(() => {
    void checkLinks(false);
    const timer = setInterval(() => void checkLinks(false), 20_000);
    return () => clearInterval(timer);
  }, [links.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const mark = (share: Share, at: string, item: Parameters<typeof itemKey>[1], how: "accepted" | "ignored") =>
    setLinks((l) => l.map((x) => (x.id === share.id ? { ...x, handled: { ...x.handled, [itemKey(at, item)]: how } } : x)));

  /** The only way a client's reply changes the project. The freelancer presses the button for each item. */
  const accept: Parameters<typeof ClientTab>[0]["onAccept"] = (share, response, item, value) => {
    const who = response.name;
    const note = `${who}, on the review link, ${when(response.at)}`;
    const point = points.find((p) => !p.removed && keyOf(p.original) === item.target);
    const text = value.trim();
    // A reply signed "AI" or "system" can't approve anything.
    const notAllowed = (d: Decision) => refusal({ ...d, status: "proposed" }, { to: "approved", by: who, note, at: "", values });
    const client = (words: string, key: string | null) => setHistory((h) => [...h, { at: localNow(), who: "Client", point: key, text: `${who}: ${words}` }]);

    if (item.kind === "answer") {
      if (!point) return "That requirement isn't in the project any more.";
      if (!text) return "Write what to record.";
      act(point.id, (p) => relabel(p, { to: "confirmed", value: text, origin: "reported", note }, questionLanguage));
      client(`answered the question about ${point.field}: “${item.text}”.`, item.target);
    } else if (item.kind === "requirement") {
      if (!point) return "That requirement isn't in the project any more.";
      if (item.verdict === "approve") {
        const why = outdated(item.was, values[item.target]);
        const stop = why || notAllowed({ status: "proposed" } as Decision);
        if (stop) return stop;
        act(point.id, (p) => (p.status === "confirmed" ? p : relabel(p, { to: "confirmed", value: item.was, origin: "reported", note }, questionLanguage)));
        const draft = { title: `${point.field}: ${item.was}`.slice(0, 200), detail: "", keys: [item.target], messageId: point.quote?.messageId ?? "", words: point.quote?.text ?? "" };
        setDecisions((all) => {
          const next = create(all, draft, localNow());
          return moveDecision(next, next.at(-1)!.id, { to: "approved", by: who, note: `Approved on the review link, ${when(response.at)}`, at: localNow(), values: { [item.target]: item.was } });
        });
        client(`approved ${point.field}: “${item.was}”.`, item.target);
      } else if (item.verdict === "reject") {
        act(point.id, (p) => relabel(p, { to: "unclear", note: `${note}: rejected “${item.was}”${item.text ? `. ${item.text}` : ""}` }, questionLanguage));
        client(`rejected ${point.field}: “${item.was}”.`, item.target);
      } else {
        if (!text) return "Write what to record.";
        act(point.id, (p) => relabel(p, { to: "confirmed", value: text, origin: "reported", note }, questionLanguage));
        client(`asked to change ${point.field} to “${item.text}”.`, item.target);
      }
    } else if (item.kind === "approval") {
      const d = decisions.find((x) => x.id === item.target);
      const why = outdatedDecision(d, values) || (item.verdict === "approve" ? notAllowed(d!) : "");
      if (why) return why;
      decide(item.target, item.verdict === "approve" ? "approved" : "rejected", who, `On the review link, ${when(response.at)}${item.text ? `: ${item.text}` : ""}`);
    } else if (item.kind === "deliverable") {
      client(`said “${item.label}” ${item.ok ? "looks right" : "needs work"}${item.text ? `: ${item.text}` : ""}.`, null);
    } else {
      if (!text) return "Write what to record.";
      // It goes in as a message, so ScopeGuard compares it with the approved scope.
      if (project.messages.length >= MAX_MESSAGES || project.messages.reduce((n, m) => n + m.text.length, text.length) > MAX_TOTAL) return "This project can't take another message. Remove one in the Review tab first.";
      // Marked as accepted only once the check has worked.
      changeMessages([...project.messages, newMessage(text, "chat")]).then(
        () => {
          client(`asked for a change: “${item.text}”.`, null);
          mark(share, response.at, item, "accepted");
        },
        () => setShareProblem("We couldn't check the new message, so nothing was added. Try again."),
      );
      return "";
    }
    mark(share, response.at, item, "accepted");
    return "";
  };

  const summary: Summary = {
    ...brief,
    approvals: [...brief.approvals, ...decisions.filter((d) => d.status === "awaiting").map((d) => `${d.id}: waiting for approval`)],
    replies: waiting.length ? waiting : undefined,
    title,
    type: project.used?.name ?? CATEGORIES[category].name,
    readiness: readiness.score,
    risks: {
      high: openRisks.filter((r) => r.severity === "high").length,
      medium: openRisks.filter((r) => r.severity === "medium").length,
      low: openRisks.filter((r) => r.severity === "low").length,
      top: [...openRisks].sort((a, b) => Object.keys(SEVERITIES).indexOf(a.severity) - Object.keys(SEVERITIES).indexOf(b.severity)).slice(0, 3).map((r) => r.title),
    },
    status: statusOf({ ...brief, approvals: [...brief.approvals, ...decisions.filter((d) => d.status === "awaiting").map((d) => d.id)], replies: waiting }, openPoints.some((p) => levelOf(p) === "critical"), !!version),
    activity: history.filter((e) => !e.quiet).slice(-5).map(({ at, text }) => ({ at, text })),
    words: project.messages.map((m) => m.text).join("\n"),
  };

  // Save after every change. Nothing is saved half way through a new check.
  const state = { project, analysis, points, deliverables, history, overview, order, myWork, choices, rounds, given, myEdits, riskLog, ops, effect, requests, moves, scope, wrong, letter, writer, decisions, versions, links, teamNotes };
  useEffect(() => {
    if (!busy) setSaveProblem(props.onSave(state, summary));
  });
  useEffect(() => {
    if (!saveProblem) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saveProblem]);

  const nameOf = (key: string) => points.find((p) => keyOf(p.original) === key)?.field ?? "";
  const show = (id: string) => {
    setSelectedId(id);
    setTab("Review");
  };

  /** Does what a button on a risk or a score says. */
  const doFix = (fix: Fix) => {
    if (fix.do === "ready") setEdits((e) => setReady(e, fix.needId, true));
    else if (fix.do === "review") show(fix.pointId);
    else if (fix.do === "go") setTab(fix.tab);
    else {
      // Keep the other questions, but never more than five in all.
      const mine = questions.find((q) => [q.point, ...q.also].some((p) => p.id === fix.pointId));
      if (mine && !chosen.includes(mine)) {
        const keep = [mine, ...chosen.slice(0, MOST - 1)];
        setChoices((c) => ({ ...c, ...Object.fromEntries(questions.filter((q) => keep.includes(q) || c[q.id] !== "removed").map((q) => [q.id, keep.includes(q) ? "on" : "off"] as const)) }));
      }
      setTab("Questions");
    }
  };

  /** Also points that went away because their only reading was rejected, so that can be undone. */
  const readable = points.filter((p) => !p.removed || p.rejected.length > 0);
  const turns = readTurns(project.messages, readable, rounds, wrong);

  /** Rejects every reading of the same words, or accepts them again. */
  function reject(e: Effect, on: boolean) {
    const id = stepId(e);
    const hit = (p: EditablePoint) => p.original.trail.some((s) => stepId(s) === id) && (p.origin === "client" || p.rejected.includes(id));
    const after = points.map((p) => (hit(p) ? withoutSteps(p, on ? [...new Set([...p.rejected, id])] : p.rejected.filter((x) => x !== id)) : p));
    setDeliverables((d) => mergeDeliverables(d, points, after));
    setPoints(after);
    const n = turns.find((t) => t.message.id === e.messageId)?.number;
    for (const p of after.filter((x) => hit(x))) log(on ? `${p.field}: you rejected our reading of “${e.words}” in message ${n}.` : `${p.field}: you accepted our reading of “${e.words}” in message ${n} again.`, keyOf(p.original));
  }
  function wrongMatch(p: EditablePoint, messageId: string) {
    setWrong((w) => [...new Set([...w, guessId(p, messageId)])]);
    if (p.origin === "answered") act(p.id, (x) => relabel(x, { to: "original" }));
    log(`${p.field}: you said that message ${turns.find((t) => t.message.id === messageId)?.number} doesn't answer this question.`, keyOf(p.original));
  }
  const answer = (id: string, value: string, words: Quote, n: number) => act(id, (p) => link(p, value, words, n));

  /** Checks the changed project again and keeps the user's edits. Nothing changes if it fails. */
  async function recheck(next: Project, cause: string) {
    setBusy(true);
    try {
      const last = rounds.at(-1);
      const fresh = await analyze(next, last?.items.map(({ decision, text }) => ({ decision, text: text.slice(0, 300) })));
      const merge = (now: EditablePoint[]) => linkNumbered(next.messages, mergeEdits(now, fresh.points, next.messages), rounds, wrong);
      const { points: merged, done } = merge(points);
      // Read the latest state, because the user may have typed while we waited.
      setDeliverables((d) => mergeDeliverables(d, points, merged));
      setPoints((now) => merge(now).points);
      setAnalysis(fresh);
      setHistory((h) => [...h, ...compare(analysis.points, fresh.points, cause, localNow()), ...done.filter((x) => !points.some((p) => p.origin === "answered" && keyOf(p.original) === keyOf(x.point.original))).map((x): Entry => ({ at: localNow(), who: "ProofBrief", point: keyOf(x.point.original), text: `${x.point.field}: message ${x.number} answers your question. Now Confirmed as “${x.point.value}”. Proof: “${x.words}”.` }))]);
      setProject((now) => ({ ...next, title: next.title === project.title ? now.title : next.title }));
      const first = openQuestions(fresh.points.map(toEditable))[0] ?? fresh.points[0];
      setSelectedId((id) => (fresh.points.some((p) => p.id === id) ? id : (first?.id ?? "")));
    } finally {
      setBusy(false);
    }
  }


  function changeMessages(messages: Message[]) {
    const gone = project.messages.find((m) => !messages.includes(m));
    const added = messages.find((m) => !project.messages.includes(m));
    const numberIn = (list: Message[], m: Message) => inOrder(list).findIndex((x) => x.id === m.id) + 1;
    const cause = gone
      ? `Removed message ${numberIn(project.messages, gone)} (${SOURCES[gone.source].toLowerCase()}).`
      : added ? `Added message ${numberIn(messages, added)} (${SOURCES[added.source].toLowerCase()}).` : "Changed the messages.";
    // The type stays the same, unless we couldn't tell it before.
    const next = { ...project, messages };
    return recheck(project.template === "auto" && project.used?.id === "custom" ? prepare(next, props.types.all) : next, cause);
  }

  const [more, setMore] = useState(() => { try { return localStorage.getItem(ALL_TABS) === "all"; } catch { return false; } });
  const tabs = TABS.filter((t) => more || MAIN.includes(t) || t === tab);
  function toggleMore() {
    setMore(!more);
    try { localStorage.setItem(ALL_TABS, more ? "main" : "all"); } catch { /* It still works for now. */ }
  }

  function onTabKey(e: KeyboardEvent) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length];
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  }

  return (
    <>
      <header className="bar">
        <Logo />
        <div className="tabs" role="tablist" aria-label="Result" onKeyDown={onTabKey}>
          {tabs.map((t) => (
            <button
              key={t}
              id={`tab-${t}`}
              role="tab"
              type="button"
              aria-selected={tab === t}
              aria-controls="panel"
              title={TAB_HELP[t]}
              tabIndex={tab === t ? 0 : -1}
              onClick={() => setTab(t)}
            >
              {t === "Scope" && changes.length ? `Scope (${changes.length})` : t === "Risks" ? `Risks (${riskList.filter((x) => x.state === "open").length})` : t === "Readiness" ? `Readiness ${readiness.score}` : t === "Questions" ? `Questions (${questions.length})` : t === "Client" && waiting.length ? `Client (${waiting.length})` : t}
            </button>
          ))}
        </div>
        <button className="link more-tabs" type="button" aria-expanded={more} onClick={toggleMore}>{more ? "Fewer tabs" : "More tabs"}</button>
        <button
          className="btn ghost"
          type="button"
          disabled={busy}
          // If it couldn't be saved, the first press asks, because leaving loses the work.
          onClick={() => (!saveProblem || leaving ? onClose() : setLeaving(true))}
          onBlur={() => setLeaving(false)}
        >
          {leaving ? "Leave without saving?" : "All projects"}
        </button>
      </header>

      <main onClickCapture={(e) => (e.target as Element).closest("button.copy") && finishTask(project.id)}>
        <h1 className="sr-only" ref={heading} tabIndex={-1}>Your request, checked</h1>
        <div className="project">
          <input
            className="title"
            aria-label="Project title"
            maxLength={80}
            value={project.title}
            placeholder={suggested}
            onChange={(e) => setProject((p) => ({ ...p, title: e.target.value }))}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
          <p>
            <span className="pid">{project.id}</span>
            <span>{project.used?.name ?? CATEGORIES[category].name}</span>
            <span>{project.language === "auto" ? language.label : LANGUAGES[project.language]}</span>
            <button className="link" type="button" disabled={busy} onClick={() => setEditing(true)}>Edit details</button>
          </p>
        </div>
        <div className="summary">
          <p className="count" role="status">
            <span>{confirmed.size}</span> of {live.length} confirmed
          </p>
          <ul className="strip" aria-label="All points">
            {live.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  title={`${p.field}: ${NAMES[p.status]}`}
                  aria-label={`Go to ${p.field}, ${NAMES[p.status]}`}
                  aria-current={tab === "Review" && p.id === selectedId ? "true" : undefined}
                  onClick={() => {
                    setTab("Review");
                    setSelectedId(p.id);
                    setPicked((n) => n + 1);
                  }}
                >
                  <Gem key={p.status} status={p.status} size={22} />
                </button>
              </li>
            ))}
          </ul>
          <CopyButton label="Copy questions" text={listText(chosen)} />
        </div>

        {tab === "Review" && <NextStep waiting={waiting.length} open={questions.length} agreed={scope.versions.length > 0} onGo={setTab} />}

        {saveProblem && <p className="notice" role="alert"><strong>Your latest changes aren&apos;t saved.</strong> {saveProblem}</p>}
        {analysis.mode === "partial" && (
          <p className="notice">
            <strong>The AI reader&apos;s answer was incomplete, so we kept only the good part.</strong>{" "}
            Points under “Not checked” may be in the message. Read it yourself too.
          </p>
        )}
        {analysis.mode === "rules-only" && (
          <p className="notice">
            <strong>{analysis.failure ? WHY_NO_AI[analysis.failure] : aiAllowed() ? "The AI reader isn't available, so only our own rules ran." : "You haven't allowed the AI reader, so only our own rules ran."}</strong> Points
            under “Not checked” may be in the message. Read it yourself too.
          </p>
        )}
        {inOrder(project.messages).map((m, i) => findInjection(m.text).slice(0, 1).map((words) => (
          <p key={`${m.id}${words}`} className="notice">
            <strong>Message {i + 1} has text that looks like an instruction to an AI: “{words}”.</strong> It is treated only as
            something the client wrote. Nothing is confirmed or approved because of it.
          </p>
        )))}
        {nothingFound && (
          <p className="notice">
            <strong>We found no project details in this message.</strong> Check that you pasted the
            whole request, or send the client these questions.
          </p>
        )}

        {editing && (
          <EditDetails
            project={project}
            busy={busy}
            types={props.types}
            onTypes={props.onTypes}
            detected={{ type: detectTemplate(allText, props.types.all).name, language: language.label }}
            onCancel={() => setEditing(false)}
            onSave={async (details) => {
              const next = prepare({ ...project, ...details }, props.types.all);
              const changed = details.language !== project.language || JSON.stringify(next.used) !== JSON.stringify(project.used);
              if (changed) await recheck(next, "Changed the project details.");
              else setProject(next);
              setEditing(false);
            }}
          />
        )}

        <div id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === "Review" && (
            <ReviewTab
              messages={project.messages}
              busy={busy}
              onMessages={changeMessages}
              onCloseProject={props.onDelete}
              points={live}
              selectedId={selectedId}
              picked={picked}
              notChecked={notChecked}
              rejected={analysis.rejected}
              history={history}
              onSelect={setSelectedId}
              onRelabel={(id, change) => act(id, (p) => relabel(p, change, questionLanguage))}
              onResolve={(id, word, r) => act(id, (p) => resolveWord(p, word, r))}
            />
          )}
          {tab === "Brief" && (
            <BriefTab
              {...input}
              onDownload={() => {
                const info = { id: project.id, title, category: CATEGORIES[category].name, type: project.used?.name ?? project.type };
                download(`${project.id}.json`, JSON.stringify(briefJson(info, project.messages, points, shown, history, buildBrief(input), delivery, { ...scope, changes }, ids, dependencies, riskList, readiness, requests), null, 2), "application/json");
              }}
              onEdit={(id, text) => act(id, (p) => editValue(p, text, questionLanguage))}
              onRelabel={(id, change) => act(id, (p) => relabel(p, change, questionLanguage))}
              onQuestion={(id, question) => update(id, (p) => ({ ...p, question }))}
              onRemoved={setRemoved}
              onAdd={add}
              onOverview={(text) => {
                setOverview(text);
                log(text === null ? "Went back to the generated overview." : "Rewrote the overview.");
              }}
              onOrder={setOrder}
              onDeliverables={setDeliverables}
              onShow={show}
            />
          )}
          {tab === "Decisions" && (
            <DecisionsTab
              decisions={decisions}
              requirements={requirements}
              messages={project.messages}
              changed={new Set(changes.filter((c) => c.kind !== "settled").map((c) => c.key))}
              scopeSaved={!!version}
              onCreate={(draft, replaces) => {
                setDecisions((all) => create(all, draft, localNow(), replaces));
                log(`New decision proposed: ${draft.title}.`);
              }}
              onMove={decide}
            />
          )}
          {tab === "Client" && (
            <ClientTab
              links={links}
              busy={busy || sharing}
              problem={shareProblem}
              onCreate={makeLink}
              onCheck={() => { setShareProblem(""); void checkLinks(true); }}
              onClose={(id) => {
                const s = links.find((x) => x.id === id)!;
                setShareProblem("");
                closeShare(s).then(() => {
                  setLinks((l) => l.map((x) => (x.id === id ? { ...x, revoked: true } : x)));
                  log("Closed a review link.");
                }, (e: Error) => setShareProblem(e.message));
              }}
              onAccept={accept}
              onIgnore={(share, response, item) => mark(share, response.at, item, "ignored")}
            />
          )}
          {tab === "Language" && (
            <LanguageTab
              input={input}
              messages={project.messages}
              points={live}
              choice={project.language}
              asking={questionLanguage}
              busy={busy}
              onChoice={(language) => void recheck(prepare({ ...project, language }, props.types.all), "Changed the language.")}
            />
          )}
          {tab === "Team" && (
            <TeamTab
              projectId={project.id}
              title={input.title}
              items={[
                ...live.map((p) => ({ key: `req:${keyOf(p.original)}`.slice(0, 120), kind: "requirement" as const, title: p.field.slice(0, 300), detail: (p.status === "confirmed" ? p.value : p.proposal ? `Proposed: ${p.proposal}` : "Not confirmed yet").slice(0, 1000) })),
                ...shown.filter((d) => d.label.trim()).map((d) => ({ key: `del:${d.id}`.slice(0, 120), kind: "deliverable" as const, title: d.label.trim().slice(0, 300), detail: "" })),
                ...openQuestions(live).filter((p) => p.question.trim()).map((p) => ({ key: `ask:${keyOf(p.original)}`.slice(0, 120), kind: "task" as const, title: p.question.trim().slice(0, 300), detail: `Ask the client about ${p.field}`.slice(0, 1000) })),
              ]}
              notes={teamNotes}
              onNotes={setTeamNotes}
            />
          )}
          {tab === "Export" && <ExportTab sources={{ input, delivery, scope, changes, risks: riskList, decisions, versions, history, ids, date: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }), when } satisfies Sources} />}
          {tab === "Scope" && (
            <ScopeTab
              {...{ scope, changes, title, busy }}
              language={questionLanguage}
              messages={project.messages}
              ready={{ confirmed: live.filter((p) => p.status === "confirmed").map((p) => p.field), open: live.filter((p) => p.status !== "confirmed").map((p) => p.field) }}
              onApproveScope={(note) => {
                const at = localNow();
                const first = { ...snapshot({ points, deliverables: shown, delivery }), number: 1, at, note, known: project.messages.map((m) => m.id), changes: [] };
                setScope({ ...NO_SCOPE, versions: [first], events: [{ at, who: "You", text: `Saved version 1 of the scope. Approved: ${note}.` }] });
                log(`You saved version 1 of the approved scope. ${note}`);
              }}
              onAnswer={(c, patch, text, who) => setScope((s) => ({
                ...s,
                answers: { ...s.answers, [c.id]: { ...s.answers[c.id], ...patch } },
                events: text ? [...s.events, { at: localNow(), who, text: `${sentence(c)}: ${text}.`.replace(/\.\.$/, ".") }] : s.events,
              }))}
              onVersion={() => {
                if (!version) return;
                const at = localNow();
                const note = [...new Set(changes.filter((c) => standing(c, scope.answers[c.id]) === "approved").map((c) => scope.answers[c.id].clientNote!))].join("; ");
                const next = nextVersion(version, changes, scope.answers, at, note, project.messages.map((m) => m.id));
                setScope((s) => ({ ...s, versions: [...s.versions, next], events: [...s.events, { at, who: "You", text: `Saved version ${next.number} of the scope. ${next.changes.join("; ")}.` }] }));
                log(`You saved version ${next.number} of the approved scope: ${next.changes.join("; ")}.`);
              }}
              onMessage={(text) => changeMessages([...project.messages, newMessage(text)])}
              onShow={show}
              simulator={{
                points, ids, ops, effect, simulation, requests, language: questionLanguage,
                onOps: setOps, onEffect: setEffect,
                onDiscard: () => { setOps([]); setEffect(""); },
                onConvert: () => {
                  const r = simulation && newRequest(simulation, ops, effect, questionLanguage, requests.length + 1, localNow());
                  if (!r) return;
                  setRequests((all) => [...all, r]);
                  setOps([]);
                  setEffect("");
                  log(`You wrote change request ${r.id}: ${r.rows.map(rowText).join("; ")}. The project hasn't changed.`);
                },
                onRequest: (id, status, note) => {
                  setRequests((all) => all.map((r) => (r.id === id ? { ...r, status, note: note || r.note } : r)));
                  log(`Change request ${id}: ${status === "sent" ? "you sent it to the client" : `the client ${status} it. ${note}`}.`.replace(/\.\.$/, "."));
                },
                onApply: applyRequest,
              }}
            />
          )}
          {tab === "Delivery" && (
            <DeliveryTab
              title={title}
              delivery={delivery}
              onWork={setWork}
              onLog={log}
              typeName={project.used?.name ?? ""}
              usual={(project.used?.deliverables ?? []).filter((x) => !points.some((p) => [p.value, p.proposal, p.field, ...p.deliverables].some((v) => v.trim().toLowerCase() === x.toLowerCase())))}
              onSuggest={(name) => add({ section: "deliverables", name, value: name, origin: "proposal", note: "" })}
              onDeliverable={(id, done) => setDeliverables((all) => all.map((d) => (d.id === id ? { ...d, done } : d)))}
              onShow={show}
            />
          )}
          {tab === "Risks" && (
            <RisksTab
              list={riskList}
              title={title}
              messages={project.messages}
              onChoose={(risk, to, note) => {
                setRiskLog((l) => choose(l, risk, to, note, localNow()));
                log(`You ${to} a risk: ${risk.title}. Reason: ${note}`, risk.key || null);
              }}
              onReopen={(risk) => {
                setRiskLog((l) => reopen(l, risk.id));
                log(`You opened a risk again: ${risk.title}.`, risk.key || null);
              }}
              onFix={doFix}
              onShow={show}
            />
          )}
          {tab === "Readiness" && <ReadinessTab others={scores(points, scope.versions.length ? { approved: scope.versions.at(-1)!.items.length, differences: changes.length } : null)} readiness={readiness} moves={moves.list} title={title} onFix={doFix} />}
          {tab === "Graph" && (
            <GraphTab
              graph={buildGraph({ points, messages: project.messages, rounds, deliverables: shown, delivery, scope, changes, history, ids, edges: dependencies.edges })}
              dependencies={{
                dependencies, ids, removed: edits.removed,
                onAdd: (link) => {
                  setEdits((e) => addEdge(e, link));
                  log(`You added a dependency: ${nameOf(link.from)} needs ${nameOf(link.to)}. ${link.why}`, link.from);
                },
                onRemove: (link) => {
                  setEdits((e) => removeEdge(e, link));
                  log(`You removed a dependency: ${nameOf(link.from)} needs ${nameOf(link.to)}.`, link.from);
                },
                onPutBack: (id) => setEdits((e) => putBackEdge(e, id)),
                onReady: (id, on) => setEdits((e) => setReady(e, id, on)),
                onAsk: (keys) => {
                  setChoices(Object.fromEntries(questions.map((q) => [q.id, [q.point, ...q.also].some((p) => keys.includes(keyOf(p.original))) ? "on" : "off"] as const)));
                  setTab("Questions");
                },
                onShow: show,
              }}
              title={title}
              projectId={project.id}
              onShow={show}
              onGo={(where, key) => {
                const p = live.find((x) => keyOf(x.original) === key);
                if (where === "review" && p) show(p.id);
                else setTab(({ review: "Review", delivery: "Delivery", scope: "Scope", questions: "Questions" } as const)[where]);
              }}
            />
          )}
          {tab === "History" && (
            <HistoryTab
              entries={history}
              turns={turns}
              {...{ rounds, category }}
              messages={project.messages}
              points={live}
              onShow={show}
              onAnswer={answer}
              onUnlink={wrongMatch}
              onReject={reject}
              saved={{ versions, now: content, history, onSave: (note) => saveVersion(note), onRestore: restore }}
            />
          )}
          {tab === "Write" && <ComposeTab writer={writer} facts={facts} language={questionLanguage} onWriter={(patch) => setWriter((w) => ({ ...w, ...patch }))} />}
          {tab === "Questions" && (
            <QuestionsTab
              {...{ questions, chosen, choices, title, letter }}
              language={questionLanguage}
              onLetter={(patch) => setLetter((l) => ({ ...l, ...patch }))}
              onUpdate={update}
              onChoose={(id, choice) => setChoices((c) => ({ ...c, [id]: choice }))}
              onShow={show}
              reply={{
                reports: reportOn(rounds, turns, readable, questionLanguage, category),
                open: openQuestions(live),
                busy,
                source: letter.channel === "email" ? "email" : "chat",
                planFor: (id) => delivery.units.filter((u) => u.pointId === id).map((u) => u.name),
                onReply: (m) => changeMessages([...project.messages, m]),
                onShow: show,
                onAnswer: answer,
                onWrong: wrongMatch,
                onReject: reject,
                onNext: (list) => {
                  const by = new Map(list.map((x) => [x.id, x.text]));
                  setPoints((all) => all.map((p) => (by.has(p.id) ? { ...p, question: by.get(p.id)! } : p)));
                  setChoices(Object.fromEntries(questions.map((q) => [q.id, by.has(q.point.id) ? "on" : "off"] as const)));
                },
              }}
              onSent={() => {
                const at = localNow();
                setRounds((r) => [...r, { at, known: project.messages.map((m) => m.id), items: chosen.map((q) => ({ key: q.id, pointId: q.point.id, decision: q.point.decision, status: q.point.status, field: q.point.field, text: q.text })) }]);
                log(`You sent ${chosen.length} ${chosen.length === 1 ? "question" : "questions"}: ${chosen.map((q) => q.point.field).join(", ")}.`);
              }}
            />
          )}
        </div>
      </main>
    </>
  );
}

function EditDetails(props: {
  project: Project;
  busy: boolean;
  detected: Parameters<typeof DetailsFields>[0]["detected"];
  types: TypeList;
  onTypes: (id: string) => void;
  onSave: (d: Details) => Promise<void>;
  onCancel: () => void;
}) {
  const { title, template, language } = props.project;
  const [value, setValue] = useState<Details>({ title, template, language });
  const [error, setError] = useState("");
  return (
    <Dialog title="Project details" onClose={props.onCancel}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          try {
            await props.onSave(value);
          } catch (e) {
            setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
          }
        }}
      >
        <DetailsFields value={value} detected={props.detected} types={props.types} onTypes={() => props.onTypes(value.template === "auto" ? (props.project.used?.id ?? "website") : value.template)} onChange={(patch) => setValue((v) => ({ ...v, ...patch }))} />
        <p className="soft">If the type, its questions or the language changed, saving checks the messages again. Your edits stay.</p>
        <p className="error" role="alert">{error}</p>
        <div className="actions">
          <button className="btn" type="submit" disabled={props.busy}>{props.busy ? "Checking…" : "Save details"}</button>
          <button className="btn quiet" type="button" disabled={props.busy} onClick={props.onCancel}>Cancel</button>
        </div>
      </form>
    </Dialog>
  );
}
