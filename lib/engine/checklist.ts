import type { Category } from "../project";

// The decisions a brief needs, adjusted to the kind of project.
// `priority`: the lower the number, the earlier the question is asked.
// The questions themselves are in phrases.ts, in each language.

export const TOPICS = {
  goal: "Goal",
  build: "What to build",
  look: "Look and quality",
  tech: "Technology",
  people: "Who does what",
  terms: "Time, money and approval",
} as const;
export type Topic = keyof typeof TOPICS;

/** In the order the brief shows them. */
export const DECISION_IDS = [
  "project", "objective",
  "pages", "features", "deliverables", "quantities",
  "style", "quality",
  "technology", "integrations", "hosting", "testing",
  "images", "text", "clientTasks", "builderTasks",
  "deadline", "budget", "payment", "constraints", "revisions", "done", "approval", "delivery",
] as const;
export type DecisionId = (typeof DECISION_IDS)[number];

export type Decision = {
  id: DecisionId;
  topic: Topic;
  field: string;
  priority: number;
  /** Shown when nobody mentioned it. Empty for extras, which we record but never ask about. */
  missing: string;
  /** What belongs here. This text goes to the AI. */
  about: string;
  /** Several points may belong to this decision. */
  many?: boolean;
};

const BASE: Decision[] = [
  { id: "project", topic: "goal", field: "Project", priority: 5, about: "the thing to be made, and who it is for", missing: "The client doesn't say what should be made." },
  { id: "objective", topic: "goal", field: "Objective", priority: 15, many: true, about: "why the client wants it, or the result they hope for", missing: "" },
  { id: "pages", topic: "build", field: "Pages", priority: 25, many: true, about: "website pages", missing: "The client doesn't name the pages." },
  { id: "features", topic: "build", field: "Features", priority: 20, many: true, about: "things people can do with it, one per point", missing: "The client doesn't say what people can do on it." },
  { id: "deliverables", topic: "build", field: "Deliverable", priority: 26, many: true, about: "other items to hand over, such as business cards or a user manual", missing: "" },
  { id: "quantities", topic: "build", field: "Quantity", priority: 27, many: true, about: "numbers and limits, such as 50 products or 3 languages", missing: "" },
  { id: "style", topic: "look", field: "Style", priority: 50, many: true, about: "colours, look, mood and examples the client likes", missing: "The client doesn't describe the look." },
  { id: "quality", topic: "look", field: "Quality", priority: 45, many: true, about: "how well it must work: speed, security, phones, languages, accessibility", missing: "" },
  { id: "technology", topic: "tech", field: "Technology", priority: 26, many: true, about: "tools, languages or platforms to build with", missing: "" },
  { id: "integrations", topic: "tech", field: "Integration", priority: 28, many: true, about: "outside services it must connect to, only if the client names them", missing: "" },
  { id: "hosting", topic: "tech", field: "Domain and hosting", priority: 60, about: "domain name, hosting and going live", missing: "The client doesn't mention a domain name or hosting." },
  { id: "testing", topic: "tech", field: "Testing", priority: 58, many: true, about: "what must be tested, how, or by whom", missing: "" },
  { id: "images", topic: "people", field: "Photos", priority: 35, about: "who provides photos and images", missing: "The client doesn't say who provides the photos." },
  { id: "text", topic: "people", field: "Text and content", priority: 30, about: "who writes and provides the text", missing: "The client doesn't say who writes the text." },
  { id: "clientTasks", topic: "people", field: "Client's part", priority: 36, many: true, about: "anything else the client will do or provide", missing: "" },
  { id: "builderTasks", topic: "people", field: "Builder's part", priority: 37, many: true, about: "extra work the client expects from the builder, such as training", missing: "" },
  { id: "deadline", topic: "terms", field: "Deadline", priority: 29, about: "dates and time limits", missing: "The client doesn't give a date." },
  { id: "budget", topic: "terms", field: "Budget", priority: 38, about: "the amount of money", missing: "The client doesn't mention a budget." },
  { id: "payment", topic: "terms", field: "Payment", priority: 39, many: true, about: "how and when the builder is paid, not payments inside the product", missing: "" },
  { id: "constraints", topic: "terms", field: "Constraint", priority: 43, many: true, about: "limits or rules the work must respect, such as laws, brand rules or things that must not change", missing: "" },
  { id: "revisions", topic: "terms", field: "Revision rounds", priority: 70, about: "how many changes are included", missing: "The client doesn't say how many rounds of changes are included." },
  { id: "done", topic: "terms", field: "Definition of done", priority: 40, about: "what must work before it counts as finished", missing: "The client doesn't say what counts as finished or who approves it." },
  { id: "approval", topic: "terms", field: "Approval", priority: 41, about: "who approves the work, and when", missing: "" },
  { id: "delivery", topic: "terms", field: "Delivery", priority: 42, many: true, about: "how the finished work is handed over: files, formats, source code", missing: "" },
];

export const topicOf = (id: string): Topic => BASE.find((d) => d.id === id)?.topic ?? "goal";
export const isMany = (id: string): boolean => BASE.find((d) => d.id === id)?.many ?? false;

/** null means the decision doesn't matter for this kind of project. */
const CHANGES: Record<Category, Partial<Record<DecisionId, Partial<Decision> | null>>> = {
  website: {},
  app: {
    pages: { field: "Screens", about: "app screens", missing: "The client doesn't name the screens." },
    hosting: { field: "App store accounts", missing: "The client doesn't mention app store accounts." },
  },
  design: {
    pages: { field: "Sizes and formats", about: "sizes and file formats", missing: "The client doesn't say which sizes or file formats they need." },
    features: null,
    hosting: null,
  },
  content: {
    pages: { field: "Number and length", about: "how many pieces, and how long", missing: "The client doesn't say how many pieces they need, or how long." },
    features: null,
    hosting: null,
  },
  video: {
    pages: { field: "Length and format", about: "length, shape and where it will be shown", missing: "The client doesn't say how long it should be, or where it will be shown." },
    text: { field: "Script", missing: "The client doesn't say who writes the script." },
    features: null,
    hosting: null,
  },
  software: {
    pages: { field: "Screens", about: "screens or parts of the software", missing: "The client doesn't name the screens." },
    hosting: { field: "Hosting and access", about: "where it will run, and who owns the accounts", missing: "The client doesn't say where it will run." },
  },
  other: { pages: null, features: null, hosting: null },
};

/** A template can leave out a standard decision, or give it another name. */
type Changes = { skip: string[]; rename: { id: string; field: string }[] };
const NONE: Changes = { skip: [], rename: [] };
const named = (d: Decision, t: Changes): Decision => {
  const field = t.rename.find((r) => r.id === d.id)?.field;
  return field ? { ...d, field, missing: d.missing && `The client doesn't settle this: ${field}.` } : d;
};

export function checklistFor(category: Category, t: Changes = NONE): Decision[] {
  return BASE.flatMap((d) => {
    const change = CHANGES[category][d.id];
    return change === null ? [] : [named({ ...d, ...change }, t)];
  });
}

/** The ones we ask about when nobody mentions them. */
export const askedFor = (category: Category, t: Changes = NONE): Decision[] => checklistFor(category, t).filter((d) => d.missing && !t.skip.includes(d.id));

/** Every decision has a definition, even one that is not asked for this kind of project. */
export const decision = (id: DecisionId, category: Category, t: Changes = NONE): Decision => {
  const base = BASE.find((d) => d.id === id)!;
  return named({ ...base, ...(CHANGES[category][id] ?? {}) }, t);
};
