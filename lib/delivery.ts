import { findVague } from "./engine/ambiguity";
import type { DecisionId } from "./engine/checklist";
import { isLeftOut } from "./brief";
import { agreed as sameItem, keyOf, sameText, sentence, type Deliverable, type EditablePoint } from "./points";
import type { Category } from "./project";
import { isAbout, type TemplateCriterion } from "./template";

// Deliverables and the definition of done.
// Everything here is written again from the confirmed points each time. What the user did is kept apart
// in `Work` and laid on top. If a fact changes, its old checks and ticks no longer match, so they drop away.
// A criterion counts as the client's only if it is in their words, or the user says when and how they agreed.

export type Result = "pass" | "fail";
type Change = {
  text?: string;
  removed?: boolean;
  done?: boolean;
  /** `text` is what the client agreed to. If the criterion says something else later, it is open again. */
  agreed?: { note: string; text: string };
  /** `text` is what was tested. */
  result?: { value: Result; text: string };
};
type Added = { id: string; to: string; kind: "criterion" | "task" | "step"; text: string };
export type Work = { changes: Record<string, Change>; added: Added[]; /** Criteria from the project type, not from the user. */ template?: TemplateCriterion[] };
export const NO_WORK: Work = { changes: {}, added: [] };

export type Standing = "client" | "reported" | "agreed" | "proposed";
export const STANDING: Record<Standing, string> = {
  client: "Client's words",
  reported: "Reported by you",
  agreed: "Client agreed",
  proposed: "Proposed",
};
export type Criterion = {
  id: string; text: string; standing: Standing; note: string; result: Result | null;
  /** Why it can't be tested yet. Empty if it can. */
  unclear: string;
  changed: boolean;
  test: { start: string; act: string };
};
export type Step = { id: string; text: string; done: boolean; fromBrief: boolean };
export type State = "none" | "unclear" | "proposed" | "agreed";
export type Progress = "Not started" | "In progress" | "Failed" | "Done";
/** One requirement, or one deliverable of it, with everything needed to finish it. */
export type Unit = {
  id: string; pointId: string; pointKey: string; name: string; detail: string;
  deliverable: Deliverable | null;
  criteria: Criterion[];
  /** Criteria the user removed. They can be put back. */
  gone: string[];
  tasks: Step[]; state: State; progress: Progress;
};
export type Condition = { text: string; have: number; of: number; met: boolean };
export type Delivery = { units: Unit[]; open: EditablePoint[]; final: Step[]; handover: Step[]; conditions: Condition[] };

/** The decisions that someone can check at the end. Budget, dates and the client's own tasks are not among them. */
const CHECKED = new Set<string>([
  "pages", "features", "deliverables", "quantities", "style", "quality", "technology", "integrations",
  "hosting", "testing", "builderTasks", "done", "delivery", "constraints",
] satisfies DecisionId[]);

type Draft = { text: string; start: string; act: string };
const FEATURES: [RegExp, Draft][] = [
  [/contact form/i, { text: "A test message sent from the contact form reaches the client.", start: "Open the contact form.", act: "Fill in every box, send it, then ask the client to look for the message." }],
  [/newsletter/i, { text: "A test email address joins the newsletter list.", start: "Open the newsletter form.", act: "Enter a test email address and send it." }],
  [/gallery/i, { text: "Every photo in the gallery opens on a phone and on a laptop.", start: "Open the gallery on a phone, then on a laptop.", act: "Open each photo." }],
  [/search/i, { text: "Searching for one known item finds that item.", start: "Pick one item that is in the project.", act: "Type its name in the search box." }],
  [/whatsapp/i, { text: "The WhatsApp link opens a chat with the client's number.", start: "Open the project on a phone with WhatsApp.", act: "Press the WhatsApp link." }],
  [/chat/i, { text: "A test message in the chat reaches the client, and their reply comes back.", start: "Open the chat.", act: "Send a test message and ask the client to reply." }],
  [/blog/i, { text: "The client can publish a test post, and it appears on the site.", start: "Sign in as the client.", act: "Write a test post and publish it." }],
];

const NUMBER = /\p{N}|\b(?:one|two|three|four|five|six|seven|eight|nine|ten)\b/iu;
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const inQuotes = (s: string) => `“${s.trim().replace(/[.\s]+$/, "")}”`;

/** Null means we have no fair way to measure it, so the user must decide with the client. */
function draft(p: EditablePoint, item: string, category: Category): Draft | null {
  const v = p.value.trim();
  const screens = category === "website" || category === "app" || category === "software";
  const open = category === "website" ? "Open the finished website on a phone, then on a laptop." : category === "software" ? "Open the finished project the way its users will open it." : "Open the finished project on a test phone.";
  if (isLeftOut(p)) return { text: `The finished project has ${low(v).replace(/[.\s]+$/, "")}.`, start: "Open the finished project.", act: "Look through every part of it." };
  switch (p.decision as DecisionId) {
    case "pages":
      if (item && screens) return { text: category === "website" ? `The ${item} opens on a phone and on a laptop, with no broken links or missing images.` : category === "software" ? `The ${item} opens without an error.` : `The ${item} opens on a test phone without an error.`, start: open, act: `Go to the ${item} and press everything that can be pressed.` };
      return { text: `The client has received ${inQuotes(item || v)}.`, start: "Open the finished work.", act: `Compare it with ${inQuotes(item || v)}.` };
    case "features": {
      const known = FEATURES.find(([find]) => find.test(v));
      return known?.[1] ?? { text: `A test person can use ${inQuotes(v)} from start to finish without an error.`, start: open, act: `Use ${inQuotes(v)} the way a visitor would.` };
    }
    case "deliverables":
      return { text: `The client has received ${inQuotes(item || v)} and can open every file.`, start: "Send the files to the client.", act: "Ask the client to open each one." };
    case "quality":
      if (/mobile|phone/i.test(v)) return { text: "Every page can be read and used on a phone without zooming or scrolling sideways.", start: "Open the finished project on a phone.", act: "Go through every page." };
      if (/offline/i.test(v)) return { text: "The project still opens after the internet is switched off.", start: "Open the project once, then turn on flight mode.", act: "Close it and open it again." };
      if (/^(?:available )?in \p{L}+/iu.test(v)) return { text: `Every page can be read ${low(v)}.`, start: "Open the finished project.", act: "Change to each language and read every page." };
      return null;
    case "technology":
      return { text: `The finished project is built with ${inQuotes(v)}.`, start: "Open the project's files or admin page.", act: `Check that it uses ${inQuotes(v)}.` };
    case "integrations":
      return { text: `One complete test with ${inQuotes(v)} works from start to finish.`, start: `Use a test account for ${inQuotes(v)}.`, act: "Do one complete test, and look at the result on both sides." };
    case "hosting":
      return category === "app"
        ? { text: "The app can be installed from the client's own store account.", start: "Open the store on a test phone.", act: "Find the app and install it." }
        : category === "software"
        ? { text: "The finished project runs in the place that the client chose, under the client's own account.", start: "Use a computer that has never opened it.", act: "Open it and sign in." }
        : { text: "The website opens at the client's own web address.", start: "Use a phone that has never opened the site.", act: "Type the client's web address." };
    default:
      return null; // Style, rules and extra work depend on the client's judgement.
  }
}

/** The client's own words are the criterion if they already give a number, a test or an end point. */
function theirWords(p: EditablePoint): Draft | null {
  if (isLeftOut(p)) return null;
  const always = p.decision === "done" || p.decision === "testing" || p.decision === "delivery";
  if (!always && !(["quantities", "quality", "pages"].includes(p.decision) && NUMBER.test(p.value))) return null;
  const act = p.decision === "quantities" || p.decision === "pages" ? "Count them." : p.decision === "quality" ? "Measure it three times, and write down each result." : `Check ${inQuotes(p.value)} step by step.`;
  return { text: p.value.trim(), start: "Open the finished project.", act };
}

function tasksFor(p: EditablePoint, item: string, category: Category): string[] {
  const x = item || p.value.trim().replace(/[.\s]+$/, "");
  if (isLeftOut(p)) return [];
  switch (p.decision as DecisionId) {
    case "pages": return item && (category === "website" || category === "app" || category === "software") ? [`Get the text and images for the ${x}`, `Design the ${x}`, `Build the ${x}`] : [`Plan: ${x}`];
    case "features": return [`Decide how “${x}” works`, `Build “${x}”`, `Try “${x}” with real examples`];
    case "deliverables": return [`Make a first version of “${x}”`, "Show it to the client", "Prepare the final files"];
    case "quantities": return [`Collect what is needed for “${x}”`];
    case "quality": return [`Check “${x}” on the finished work`];
    case "style": return ["Make a first design", "Show it to the client"];
    case "technology": return [`Set up ${x}`];
    case "integrations": return [`Get access to the client's ${x} account`, `Connect ${x}`];
    case "hosting": return [category === "app" ? "Set up the store account" : category === "software" ? "Set up the place where it will run" : "Set up the domain and hosting"];
    case "testing": return [`Plan the test: ${x}`];
    case "delivery": return [`Prepare the files: ${x}`];
    case "constraints": return [`Check the work against: ${x}`];
    case "builderTasks": return [`Plan a time for: ${x.replace(/^Builder to /, "")}`];
    default: return [];
  }
}

type Seed = { text: string; fromBrief: boolean };
const step = (text: string): Seed => ({ text, fromBrief: false });

function finalSteps(points: EditablePoint[], category: Category): Seed[] {
  const said = (id: DecisionId, label: string): Seed[] =>
    points.filter((p) => p.decision === id && p.status === "confirmed").map((p) => ({ text: `${label}: ${p.value.trim()}`, fromBrief: true }));
  const kind: Record<Category, string[]> = {
    website: ["Test text and test photos are removed", "Every link and form works on the live site", "A backup of the site is saved"],
    app: ["Test accounts and test data are removed", "The release version is installed and opened on a real phone", "A copy of the release files is saved"],
    design: ["Every final file opens without a missing font or image", "File names are clear", "Permission to use every font and image is checked"],
    content: ["Spelling and facts are checked by a second person", "Names and links are correct"],
    video: ["The whole video is watched once with sound", "Permission to use the music and clips is checked"],
    software: ["Test accounts and test data are removed", "One person who didn't build it has used it from start to finish", "A copy of the code and the data is saved"],
    other: ["The finished work is checked once from start to finish"],
  };
  return [...kind[category].map(step), ...said("deadline", "Delivered by the agreed date"), ...said("delivery", "Handed over as agreed")];
}

function handoverSteps(points: EditablePoint[], category: Category): Seed[] {
  const said = (id: DecisionId, label: string): Seed[] =>
    points.filter((p) => p.decision === id && p.status === "confirmed").map((p) => ({ text: `${label}: ${p.value.trim().replace(/^Builder to /, "")}`, fromBrief: true }));
  const digital = category === "website" || category === "app" || category === "software";
  return [
    step("The client has every final file"),
    ...(digital ? [step("The accounts belong to the client, not to us"), step("Passwords are passed on safely, never in a chat"), step("The client has made one small change without our help")] : []),
    ...said("builderTasks", "Done as agreed"),
    ...said("payment", "Payment is settled as agreed"),
    step("The client knows who to contact if something breaks"),
    ...said("approval", "Approval as agreed"),
    step("The client has written that they accept the work"),
  ];
}

const lay = (id: string, seed: Seed, work: Work): Step[] => {
  const c = work.changes[id];
  return c?.removed ? [] : [{ id, text: c?.text ?? seed.text, done: c?.done ?? false, fromBrief: seed.fromBrief && !c?.text }];
};
const addedTo = (work: Work, to: string, kind: Added["kind"]) => work.added.filter((a) => a.to === to && a.kind === kind);
const stepsOf = (to: string, seeds: Seed[], work: Work, kind: "task" | "step"): Step[] => [
  ...seeds.flatMap((s) => lay(`${to}|${kind}|${s.text}`, s, work)),
  ...addedTo(work, to, kind).flatMap((a) => lay(a.id, { text: a.text, fromBrief: false }, work)),
];

function criterion(id: string, base: Draft, own: Standing, note: string, work: Work): Criterion[] {
  const c = work.changes[id] ?? {};
  if (c.removed) return [];
  const text = c.text ?? base.text;
  const untouched = sameText(text, base.text);
  const settled = c.agreed && sameText(text, c.agreed.text) ? c.agreed : null;
  const vague = findVague(text).find((v) => !v.settled);
  return [{
    id, text,
    standing: settled ? "agreed" : untouched ? own : "proposed",
    note: settled?.note ?? (untouched ? note : ""),
    result: c.result && sameText(text, c.result.text) ? c.result.value : null,
    unclear: vague ? `“${vague.word}” can't be measured.` : "",
    changed: c.text !== undefined && c.text !== base.text,
    test: untouched ? base : { start: base.start || "Open the finished project.", act: "Do what the criterion describes." },
  }];
}

const allDone = (list: { done: boolean }[]) => list.filter((x) => x.done).length;

export function buildDelivery({ points, deliverables, category, work }: {
  /** Without the points that the user removed. */
  points: EditablePoint[]; deliverables: Deliverable[]; category: Category; work: Work;
}): Delivery {
  const ours = (p: EditablePoint) => (isLeftOut(p) ? [] : (work.template ?? []).filter((t) => isAbout(t.for, p)));
  const checkable = points.filter((p) => CHECKED.has(p.decision) || ours(p).length > 0);
  const units = checkable.filter((p) => p.status === "confirmed").flatMap((p): Unit[] => {
    const key = keyOf(p.original);
    const items = deliverables.filter((d) => d.pointId === p.id && d.label.trim() && sameItem(d));
    const make = (item: Deliverable | null): Unit => {
      const id = item ? `u:${item.id}` : `u:${key}`;
      const label = item?.label.trim() ?? "";
      const words = item ? null : theirWords(p);
      // On a decision of the project type, its own criterion says more than our general one.
      const base = words ?? (p.extra && ours(p).length ? null : draft(p, label, category));
      // Our own reading of the client's words is not the client's approval.
      const own: Standing = !words || p.origin === "judged" ? "proposed" : p.origin === "answered" ? "client" : p.origin;
      const baseId = base ? `${id}|criterion|${base.text}` : "";
      const usual = ours(p).map((t) => ({ id: `${id}|criterion|${t.text}`, text: t.text }));
      const gone = [baseId, ...usual.map((t) => t.id), ...addedTo(work, id, "criterion").map((a) => a.id)].filter((x) => work.changes[x]?.removed);
      const criteria = [
        ...(base ? criterion(baseId, base, own, own === "reported" ? p.note : "", work) : []),
        ...usual.flatMap((t) => criterion(t.id, { text: t.text, start: "Open the finished project.", act: "Do what the criterion describes." }, "proposed", "", work)),
        ...addedTo(work, id, "criterion").flatMap((a) => criterion(a.id, { text: a.text, start: "Open the finished project.", act: "Do what the criterion describes." }, "proposed", "", work)),
      ];
      const tasks = stepsOf(id, tasksFor(p, label, category).map(step), work, "task");
      const state: State = !criteria.length ? "none" : criteria.some((c) => c.unclear) ? "unclear" : criteria.some((c) => c.standing === "proposed") ? "proposed" : "agreed";
      const passed = criteria.filter((c) => c.result === "pass").length;
      const progress: Progress = criteria.some((c) => c.result === "fail") ? "Failed"
        : state === "agreed" && passed === criteria.length ? "Done"
        : passed || tasks.some((t) => t.done) ? "In progress" : "Not started";
      return { id, pointId: p.id, pointKey: key, name: label || p.field, detail: label ? "" : p.value.trim(), deliverable: item, criteria, gone, tasks, state, progress };
    };
    return items.length ? items.map(make) : [make(null)];
  });

  const final = stepsOf("final", finalSteps(points, category), work, "step");
  const handover = stepsOf("handover", handoverSteps(points, category), work, "step");
  const criteria = units.flatMap((u) => u.criteria);
  const items = units.flatMap((u) => u.deliverable ?? []);
  const condition = (text: string, have: number, of: number): Condition => ({ text, have, of, met: of > 0 && have === of });
  return {
    units, final, handover,
    open: checkable.filter((p) => p.status !== "confirmed"),
    conditions: [
      condition("Every decision is confirmed", points.filter((p) => p.status === "confirmed").length, points.length),
      condition("Every requirement has a clear way to check it", units.filter((u) => u.state !== "none" && u.state !== "unclear").length, units.length),
      condition("The client has agreed to every criterion", criteria.filter((c) => c.standing !== "proposed").length, criteria.length),
      condition("Every criterion has passed its test", criteria.filter((c) => c.result === "pass").length, criteria.length),
      ...(items.length ? [condition("Every deliverable is marked done", allDone(items), items.length)] : []),
      condition("The final and handover checklists are complete", allDone(final) + allDone(handover), final.length + handover.length),
    ],
  };
}

const change = (w: Work, id: string, patch: Change): Work => ({ ...w, changes: { ...w.changes, [id]: { ...w.changes[id], ...patch } } });
export const setText = (w: Work, id: string, text: string): Work => (text.trim() ? change(w, id, { text: text.trim() }) : w);
export const undoText = (w: Work, id: string): Work => change(w, id, { text: undefined });
export const setDone = (w: Work, id: string, done: boolean): Work => change(w, id, { done });
export const remove = (w: Work, id: string): Work => change(w, id, { removed: true });
export const putBack = (w: Work, ids: string[]): Work => ids.reduce((x, id) => change(x, id, { removed: false }), w);
export const setResult = (w: Work, c: Criterion, value: Result | null): Work => change(w, c.id, { result: value ? { value, text: c.text } : undefined });
/** Returns the same work if there is no reason, or if the criterion can't be measured. */
export const agree = (w: Work, c: Criterion, note: string): Work => (note.trim() && !c.unclear ? change(w, c.id, { agreed: { note: note.trim(), text: c.text } }) : w);
export const add = (w: Work, to: string, kind: Added["kind"], text: string, id: string): Work =>
  text.trim() ? { ...w, added: [...w.added, { id: `mine-${id}`, to, kind, text: sentence(text.trim()) }] } : w;

/** A message that asks the client to agree to what we proposed. */
export function approvalText(d: Delivery): string {
  const list = d.units.flatMap((u) => u.criteria.filter((c) => c.standing === "proposed" && !c.unclear).map((c) => `${u.name}: ${c.text}`));
  return list.length ? ["Here is how we suggest checking that the work is finished. Please reply “yes”, or tell us what to change.", "", ...list.map((t, i) => `${i + 1}. ${t}`)].join("\n") : "";
}

const box = (done: boolean) => (done ? "[x]" : "[ ]");
export function deliveryText(d: Delivery, title: string): string {
  const steps = (list: Step[]) => list.map((s) => `${box(s.done)} ${s.text}`);
  return [
    title, "Delivery plan", "",
    "THE PROJECT IS DONE WHEN", ...d.conditions.map((c) => `${box(c.met)} ${c.text} (${c.have} of ${c.of})`),
    ...d.units.flatMap((u) => [
      "", `${u.name.toUpperCase()}${u.detail && !sameText(u.detail, u.name) ? `: ${u.detail}` : ""}`,
      ...(u.criteria.length ? u.criteria.map((c) => `${box(c.result === "pass")} ${c.text} (${STANDING[c.standing].toLowerCase()}${c.result === "fail" ? ", failed" : ""})`) : ["No acceptance criterion yet"]),
      ...u.tasks.map((t) => `  ${box(t.done)} ${t.text}`),
    ]),
    ...(d.open.length ? ["", "CAN'T BE CHECKED YET", ...d.open.map((p) => `${p.field}: to be confirmed`)] : []),
    "", "FINAL DELIVERY", ...steps(d.final),
    "", "CLIENT HANDOVER", ...steps(d.handover),
  ].join("\n");
}
