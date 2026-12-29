import { z } from "zod";
import { analysisSchema } from "./schema";

// Saved projects. They stay in this browser (localStorage). Only a review link, made by the user, sends a copy of the brief to the server.

export const PREFIX = "proofbrief.project.";

export const STATUSES = {
  answers: "Needs answers",
  clarifying: "Clarifying",
  changed: "Scope changed",
  approval: "Waiting for approval",
  ready: "Ready to agree",
  progress: "In progress",
  done: "Done",
  replied: "Client replied",
} as const;
export type Status = keyof typeof STATUSES;

const list = z.array(z.string()).default([]);
const count = z.number().int().min(0);
export const summarySchema = z.object({
  title: z.string(),
  type: z.string(),
  readiness: count.max(100),
  questions: list,
  confirmed: list,
  unclear: list,
  missing: list,
  approvals: list,
  /** What a client sent through a review link and you haven't looked at. */
  replies: z.array(z.string()).optional(),
  changes: list,
  contradictions: list,
  risks: z.object({ high: count, medium: count, low: count, top: list }),
  work: z.object({ done: count, of: count }),
  status: z.enum(Object.keys(STATUSES) as [Status, ...Status[]]),
  activity: z.array(z.object({ at: z.string(), text: z.string() })),
  /** The client's messages, for search. */
  words: z.string(),
});
export type Summary = z.infer<typeof summarySchema>;

const recordSchema = z.object({
  v: z.literal(1),
  id: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
  archived: z.boolean(),
  summary: summarySchema,
  /** The open project, exactly as the screen held it. */
  state: z.looseObject({
    project: z.looseObject({ id: z.string(), messages: z.array(z.looseObject({ id: z.string(), text: z.string() })).min(1) }),
    analysis: analysisSchema,
    points: z.array(z.looseObject({ id: z.string() })),
    deliverables: z.array(z.unknown()),
    history: z.array(z.unknown()),
  }),
});
export type Saved = z.infer<typeof recordSchema>;

export function statusOf(s: Pick<Summary, "questions" | "contradictions" | "changes" | "approvals" | "unclear" | "missing" | "work"> & { replies?: string[] }, critical: boolean, approved: boolean): Status {
  if (s.replies?.length) return "replied";
  if (s.changes.length) return "changed";
  if (s.approvals.length) return "approval";
  if (critical || s.contradictions.length) return "answers";
  if (s.unclear.length || s.missing.length) return "clarifying";
  if (s.work.of && s.work.done === s.work.of) return "done";
  return approved ? "progress" : "ready";
}

export const percent = (w: Summary["work"]): number => (w.of ? Math.round((w.done / w.of) * 100) : 0);

export function parse(text: string | null): Saved | null {
  if (!text) return null;
  try {
    const data: unknown = JSON.parse(text);
    // Checked, but returned as saved. The schema's own copy moves fields around, which would look like a change.
    return recordSchema.safeParse(data).success ? (data as Saved) : null;
  } catch {
    return null;
  }
}

type Box = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

/** Damaged entries are left where they are, and not listed. */
export function all(box: Box): Saved[] {
  const out: Saved[] = [];
  for (let i = 0; i < box.length; i++) {
    const key = box.key(i);
    if (!key?.startsWith(PREFIX)) continue;
    const r = parse(box.getItem(key));
    if (r) out.push(r);
  }
  return out;
}

export const load = (box: Box, id: string): Saved | null => parse(box.getItem(PREFIX + id));
export const remove = (box: Box, id: string): void => box.removeItem(PREFIX + id);

/** The time moves only when something changed, so looking at a project doesn't count as work on it. Throws if the browser is full. */
export function save(box: Box, id: string, state: unknown, summary: Summary, now: string): void {
  const old = load(box, id);
  if (old && JSON.stringify(old.state) === JSON.stringify(state) && JSON.stringify(old.summary) === JSON.stringify(summary)) return;
  box.setItem(PREFIX + id, JSON.stringify({ v: 1, id, createdAt: old?.createdAt ?? now, updatedAt: now, archived: old?.archived ?? false, summary, state }));
}

export function setArchived(box: Box, id: string, archived: boolean): void {
  const old = load(box, id);
  if (old) box.setItem(PREFIX + id, JSON.stringify({ ...old, archived }));
}

export const SORTS = {
  recent: "Last changed",
  newest: "Newest",
  name: "Name",
  readiness: "Lowest readiness",
  questions: "Most open questions",
} as const;
export type Sort = keyof typeof SORTS;
export type Filter = { search: string; status: Status | "all"; type: string; shelf: "active" | "archived"; sort: Sort };

export function arrange(projects: Saved[], f: Filter): Saved[] {
  const q = f.search.trim().toLowerCase();
  const by: Record<Sort, (a: Saved, b: Saved) => number> = {
    recent: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
    newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
    name: (a, b) => a.summary.title.localeCompare(b.summary.title),
    readiness: (a, b) => a.summary.readiness - b.summary.readiness,
    questions: (a, b) => b.summary.questions.length - a.summary.questions.length,
  };
  return projects
    .filter((p) => p.archived === (f.shelf === "archived")
      && (f.status === "all" || p.summary.status === f.status)
      && (!f.type || p.summary.type === f.type)
      && (!q || [p.id, p.summary.title, p.summary.type, p.summary.words].some((x) => x.toLowerCase().includes(q))))
    .sort((a, b) => by[f.sort](a, b) || b.updatedAt.localeCompare(a.updatedAt));
}
