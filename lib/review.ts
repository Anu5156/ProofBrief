import { z } from "zod";

// What goes to the client, and what comes back. Checked on the server and in the browser.

const text = (max = 1000) => z.string().max(max);
const id = z.string().min(1).max(200);

export const snapshotSchema = z.object({
  title: text(200),
  from: text(60),
  sections: z.array(z.object({ title: text(100), text: text(3000), lines: z.array(z.object({ name: text(200), value: text(), open: z.boolean() })).max(100) })).max(20),
  questions: z.array(z.object({ id, text: text() })).max(60),
  requirements: z.array(z.object({ id, name: text(200), value: text(), proposed: z.boolean() })).max(100),
  deliverables: z.array(z.object({ id, name: text(400), done: z.boolean() })).max(100),
  approvals: z.array(z.object({ id, title: text(200), detail: text() })).max(60),
  /** Only notes the team marked for the client. Internal ones never reach this. */
  notes: z.array(text(2000)).max(50).default([]),
});
export type Snapshot = z.infer<typeof snapshotSchema>;

const byId = <T extends z.ZodType>(value: T) => z.record(id, value).default({});
export const answerSchema = z.object({
  name: z.string().trim().min(1).max(60),
  answers: byId(text()),
  requirements: byId(z.object({ verdict: z.enum(["approve", "reject", "correct"]), text: text() })),
  deliverables: byId(z.object({ ok: z.boolean(), text: text() })),
  approvals: byId(z.object({ verdict: z.enum(["approve", "reject"]), text: text() })),
  change: text(3000).default(""),
});
export type Answers = z.infer<typeof answerSchema>;
export type Response = Answers & { at: string };

export const DAYS = [1, 3, 7, 14, 30] as const;
export const createSchema = z.object({
  snapshot: snapshotSchema,
  days: z.number().int().min(1).max(30),
  /** Optional. The freelancer tells the client this code separately. */
  code: z.string().trim().regex(/^(?:.{4,32})?$/).default(""),
});

export type ClientView = { snapshot: Snapshot; expiresAt: string; responses: Response[] };
export type OwnerView = { expiresAt: string; openedAt: string; locked: boolean; revoked: boolean; responses: Response[] };

/** One thing the client said, which the freelancer accepts or sets aside. */
export type Item =
  | { kind: "answer"; target: string; label: string; text: string }
  | { kind: "requirement"; target: string; label: string; verdict: "approve" | "reject" | "correct"; text: string; was: string }
  | { kind: "approval"; target: string; label: string; verdict: "approve" | "reject"; text: string }
  | { kind: "deliverable"; target: string; label: string; ok: boolean; text: string }
  | { kind: "change"; target: ""; label: string; text: string };

export function itemsOf(r: Response, s: Snapshot): Item[] {
  const out: Item[] = [];
  for (const q of s.questions) {
    const a = r.answers[q.id]?.trim();
    if (a) out.push({ kind: "answer", target: q.id, label: q.text, text: a });
  }
  for (const q of s.requirements) {
    const a = r.requirements[q.id];
    if (a) out.push({ kind: "requirement", target: q.id, label: q.name, verdict: a.verdict, text: a.text.trim(), was: q.value });
  }
  for (const q of s.approvals) {
    const a = r.approvals[q.id];
    if (a) out.push({ kind: "approval", target: q.id, label: `${q.id} ${q.title}`, verdict: a.verdict, text: a.text.trim() });
  }
  for (const q of s.deliverables) {
    const a = r.deliverables[q.id];
    if (a) out.push({ kind: "deliverable", target: q.id, label: q.name, ok: a.ok, text: a.text.trim() });
  }
  if (r.change.trim()) out.push({ kind: "change", target: "", label: "Change requested", text: r.change.trim() });
  return out;
}

export const itemKey = (responseAt: string, i: Item): string => `${responseAt}|${i.kind}|${i.target}`;
