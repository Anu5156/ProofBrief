import { z } from "zod";
import { DECISION_IDS, type DecisionId } from "./engine/checklist";
import type { Language } from "./language";
import { CATEGORY_IDS } from "./project";
import type { AnalyzeRequest } from "./schema";

// The shape of a project type template, and what is done with one.
// A template is our own knowledge about a kind of project. It decides what we ask and suggest.
// It never decides what the client said: that still needs the client's own words.

const short = (n: number) => z.string().trim().max(n);
const needed = (n: number) => short(n).min(1);
const decisionId = z.enum(DECISION_IDS);
const lines = z.object({ en: needed(300), hi: short(300).optional(), kn: short(300).optional() });
export const LEVELS = ["critical", "important", "optional"] as const;

/** One decision that this kind of project needs, beyond the standard ones. */
const checkSchema = z.object({
  id: z.string().regex(/^t-[a-z0-9-]{1,40}$/),
  /** The standard kind of decision it is closest to. It sets the place in the brief and in the score. */
  decision: decisionId,
  field: needed(60),
  level: z.enum(LEVELS),
  why: needed(200),
  question: lines,
  /** If the client uses one of these words, the point is Unclear with that quote, not Missing. */
  words: z.array(needed(40)).max(30),
  risk: needed(140),
  action: needed(200),
  on: z.boolean(),
});
export type Check = z.infer<typeof checkSchema>;

/** `from` and `to` are the id of a check, or a standard decision. */
const linkSchema = z.object({ from: needed(50), to: needed(50), kind: z.enum(["basis", "technical", "content", "service", "approval", "delivery"]), why: needed(200) });
const criterionSchema = z.object({ for: needed(50), text: needed(300) });
const patternSchema = z.object({ title: needed(140), words: z.array(needed(60)).min(1).max(30), why: needed(300), action: needed(200), severity: z.enum(["high", "medium", "low"]) });
export type TemplateLink = z.infer<typeof linkSchema>;
export type TemplateCriterion = z.infer<typeof criterionSchema>;
export type RiskPattern = z.infer<typeof patternSchema>;

export const templateSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  name: needed(60),
  about: short(200),
  /** The family of projects whose standard decisions it starts from. */
  base: z.enum(CATEGORY_IDS),
  /** Words that make Detect choose it. Only used for the user's own templates. */
  detect: z.array(needed(40)).max(20),
  /** Standard decisions that it doesn't ask about. */
  skip: z.array(decisionId).max(24),
  /** Standard decisions with another name or question. */
  rename: z.array(z.object({ id: decisionId, field: short(60), question: lines })).max(24),
  checks: z.array(checkSchema).max(20),
  deliverables: z.array(needed(80)).max(20),
  links: z.array(linkSchema).max(30),
  criteria: z.array(criterionSchema).max(30),
  patterns: z.array(patternSchema).max(20),
}).refine((t) => new Set(t.checks.map((c) => c.id)).size === t.checks.length);
export type Template = z.infer<typeof templateSchema>;

export const isExtra = (id: string): boolean => id.startsWith("t-");
/** True if a link or a criterion of the template is about this point. */
export const isAbout = (ref: string, p: { id: string; decision: string }): boolean => (isExtra(ref) ? p.id === ref : p.decision === ref && !isExtra(p.id));

/** What the server needs to know, in the language of the client. */
export const forRequest = (t: Template, language: Language): NonNullable<AnalyzeRequest["template"]> => ({
  skip: t.skip,
  rename: t.rename.map((r) => ({ id: r.id, field: r.field, question: r.question[language] || r.question.en })),
  checks: t.checks.filter((c) => c.on).map(({ id, decision, field, level, why, words, risk, action, question }) => ({ id, decision, field, level, why, words, risk, action, question: question[language] || question.en })),
});

/** The user's own templates. A copy with the id of a built-in one takes its place. */
export type Store = Template[];
export const KEY = "proofbrief.templates";
export const readStore = (text: string | null): Store => {
  try {
    const list: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(list) ? list.flatMap((x) => { const t = templateSchema.safeParse(x); return t.success ? [t.data] : []; }).slice(0, 50) : [];
  } catch {
    return [];
  }
};
export const merged = (builtIn: Template[], mine: Store): Template[] => [...builtIn.map((b) => mine.find((m) => m.id === b.id) ?? b), ...mine.filter((m) => !builtIn.some((b) => b.id === m.id))];
export const put = (mine: Store, t: Template): Store => [...mine.filter((m) => m.id !== t.id), t];
export const drop = (mine: Store, id: string): Store => mine.filter((m) => m.id !== id);
/** Reads a file from another person. Returns null if it isn't a template. It always comes in as a new one, so it can't replace yours. */
export function readFile(text: string, id: string): Template | null {
  try {
    const t = templateSchema.safeParse(JSON.parse(text));
    return t.success ? { ...t.data, id } : null;
  } catch {
    return null;
  }
}
export const copyOf = (t: Template, id: string, name = `${t.name} (copy)`): Template => ({ ...structuredClone(t), id, name: name.slice(0, 60), detect: [] });
export const refName = (t: Template, ref: string, standard: (id: DecisionId) => string): string => t.checks.find((c) => c.id === ref)?.field ?? (DECISION_IDS.includes(ref as DecisionId) ? standard(ref as DecisionId) : ref);
