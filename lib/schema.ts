import { z } from "zod";
import { DECISION_IDS } from "./engine/checklist";
import { CATEGORY_IDS, MAX_CHARS, MAX_MESSAGES, MAX_TOTAL } from "./project";

// The contract between the frontend and POST /api/analyze.

/** Why a decision of a template matters. */
const extra = { level: z.enum(["critical", "important", "optional"]), why: z.string().max(200), risk: z.string().max(140), action: z.string().max(200) };

export const requestSchema = z
  .object({
    /** Oldest first. */
    messages: z
      .array(z.object({ id: z.string().min(1).max(40), text: z.string().max(MAX_CHARS).refine((t) => t.trim() !== "") }))
      .min(1)
      .max(MAX_MESSAGES),
    category: z.enum(["auto", ...CATEGORY_IDS]),
    type: z.string().max(60),
    language: z.enum(["auto", "en", "hi", "kn"]),
    /** The user agreed to send the text to the AI service. Without it, only our own rules run. */
    ai: z.boolean().optional(),
    /** What the project type adds to the standard questions. It is the user's own list, not the client's words. */
    template: z.object({
      skip: z.array(z.enum(DECISION_IDS)).max(24),
      rename: z.array(z.object({ id: z.enum(DECISION_IDS), field: z.string().max(60), question: z.string().max(300) })).max(24),
      checks: z.array(z.object({
        id: z.string().regex(/^t-[a-z0-9-]{1,40}$/), decision: z.enum(DECISION_IDS), field: z.string().min(1).max(60), question: z.string().min(1).max(300),
        words: z.array(z.string().min(1).max(40)).max(30), ...extra,
      })).max(20),
    }).optional(),
    /** Questions we sent to the client, in the order they were numbered. Helps the AI to read "2. UPI only". */
    asked: z.array(z.object({ decision: z.string().max(40), text: z.string().max(300) })).max(10).optional(),
  })
  .refine((r) => r.messages.reduce((n, m) => n + m.text.length, 0) <= MAX_TOTAL)
  .refine((r) => new Set(r.messages.map((m) => m.id)).size === r.messages.length);
export type AnalyzeRequest = z.infer<typeof requestSchema>;

export const statusSchema = z.enum(["confirmed", "unclear", "missing"]);
export type Status = z.infer<typeof statusSchema>;

const quoteSchema = z.object({
  messageId: z.string().min(1),
  text: z.string().min(1),
  start: z.number().int().min(0),
  end: z.number().int().min(1),
});
export type Quote = z.infer<typeof quoteSchema>;

/** What one message did to a point. */
const stepSchema = z.object({
  messageId: z.string().min(1),
  /** The client's words, and where they start. */
  words: z.string().min(1),
  start: z.number().int().min(0),
  kind: z.enum(["new", "repeated", "clarified", "updated", "removed", "unclear", "contradicted"]),
  /** How the point stood after this message. */
  status: statusSchema,
  value: z.string(),
  deliverables: z.array(z.string()),
  /** The word that shows the client changed this on purpose, such as "Actually". */
  because: z.string(),
});
export type TrailStep = z.infer<typeof stepSchema>;

export const pointSchema = z
  .object({
    id: z.string().min(1),
    /** The checklist decision this point belongs to. */
    decision: z.string().min(1),
    /** Short name shown in the list and the brief, such as "Deadline". */
    field: z.string().min(1),
    /** What the client confirmed. Empty unless status is "confirmed". */
    value: z.string(),
    status: statusSchema,
    /** The client's exact words, and the message they came from. Positions are JavaScript string indexes. */
    quote: quoteSchema.nullable(),
    /** Other places where the client talks about the same thing. */
    others: z.array(quoteSchema),
    /** True if the other places give a different answer, not the same one again. */
    conflict: z.boolean(),
    /** Statements that can't all be true, each with its own proof. Empty if there is no conflict. */
    rivals: z.array(z.object({ value: z.string().min(1), quote: quoteSchema })),
    /** One step for each message that spoke about this point, oldest first. */
    trail: z.array(stepSchema),
    /** Why the point has this label. */
    reason: z.string(),
    /** The question to send to the client if the point is still open. */
    question: z.string(),
    /** 1 is the most important question. */
    priority: z.number().int().min(1),
    /** Vague words that keep this point open: why each one is unclear, and what would settle it. */
    ambiguities: z.array(z.object({ word: z.string().min(1), why: z.string(), clarify: z.array(z.string()) })),
    /** The evidence checks. null means a check could not run. The whole field is null when there is no quote. */
    checks: z
      .object({
        /** The quote is in the message, word for word. */
        found: z.literal(true),
        /** Every detail in the value is in the quote. */
        supported: z.boolean().nullable(),
        /** The wording is definite, and the messages agree. */
        definite: z.boolean().nullable(),
      })
      .nullable(),
    /** A detail the AI added that the client never said. Shown as a rejected guess, never used. */
    inferred: z.string().nullable(),
    /** Who noticed this point. Only used for the confidence reading, never for the label. */
    foundBy: z.array(z.enum(["ai", "rules"])),
    /** Items for the deliverables checklist, if the point names any. */
    deliverables: z.array(z.string()),
    /** Only on a decision that a project type template asks for. */
    extra: z.object(extra).optional(),
  })
  .refine((p) => p.status === "missing" || p.quote !== null, { message: "Confirmed and unclear points need a quote" })
  .refine((p) => p.conflict === p.rivals.length > 1 && !(p.conflict && p.status === "confirmed"), { message: "A conflict needs two statements, and stays open" })
  .refine((p) => p.status !== "confirmed" || p.value.trim() !== "", { message: "Confirmed points need a value" })
  .refine((p) => p.status !== "confirmed" || (p.inferred === null && p.checks?.supported === true && p.checks.definite === true), {
    message: "Only a point that passes every check can be confirmed",
  });
export type Point = z.infer<typeof pointSchema>;

export const analysisSchema = z.object({
  /**
   * "partial" means part of the AI's answer was cut off or unreadable, and we kept the good part.
   * "rules-only" means the AI service wasn't available, so only our own rules ran.
   */
  mode: z.enum(["full", "partial", "rules-only"]),
  /** Why the AI didn't answer, when it was asked. */
  failure: z.enum(["quota", "timeout", "key", "server", "unreadable"]).optional(),
  /** AI suggestions we threw out because the client never wrote the quote. */
  rejected: z.array(z.object({ field: z.string(), value: z.string(), quote: z.string() })),
  points: z.array(pointSchema),
});
export type Analysis = z.infer<typeof analysisSchema>;

/** Every quote must match its own message exactly. Checked on the server and again in the browser. */
export function quotesMatch(messages: { id: string; text: string }[], points: Point[]): boolean {
  const text = new Map(messages.map((m) => [m.id, m.text]));
  return points.every((p) =>
    [p.quote, ...p.others, ...p.rivals.map((r) => r.quote)].every((q) => q === null || text.get(q.messageId)?.slice(q.start, q.end) === q.text),
  );
}
