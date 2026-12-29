import type { Point } from "./schema";

export type Confidence = { level: "High" | "Medium" | "Low"; why: string };

/**
 * How sure we are that we read the message well. It is a diagnostic, not proof:
 * nothing in the app uses it to choose a label. It comes from facts we can count,
 * not from the AI rating itself.
 */
export function confidence(p: Point): Confidence | null {
  if (!p.quote) return null;
  if (p.inferred) return { level: "Low", why: "the AI added a detail that isn't in the quote" };
  if (p.conflict) return { level: "Low", why: "the client gave different answers" };
  if (p.foundBy.length === 2) return { level: "High", why: "the AI and our own rules both found it" };
  if (p.others.length) return { level: "High", why: "the client mentions it more than once" };
  return { level: "Medium", why: p.foundBy[0] === "ai" ? "only the AI found it" : "only our own rules found it" };
}
