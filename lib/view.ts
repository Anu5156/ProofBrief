import { TOPICS } from "./engine/checklist";
import { byTopic, inConflict, isChanged, type EditablePoint } from "./points";
import { inOrder, SOURCES, type Message } from "./project";
import type { Status } from "./schema";

// Which points the review list shows, and in what order. Nothing here changes a point.

export type Filter = "all" | Status | "conflict" | "open" | "edited" | "ai";
export type Arrange = "label" | "topic" | "importance" | "message";

export const ARRANGE: Record<Arrange, string> = {
  label: "Label",
  topic: "Topic",
  importance: "Importance",
  message: "Order in messages",
};

export const isEdited = (p: EditablePoint): boolean => isChanged(p) || p.question !== p.original.question;

const TESTS: Record<Exclude<Filter, "ai">, (p: EditablePoint) => boolean> = {
  all: () => true,
  confirmed: (p) => p.status === "confirmed",
  unclear: (p) => p.status === "unclear",
  missing: (p) => p.status === "missing",
  open: (p) => p.status !== "confirmed",
  edited: isEdited,
  conflict: inConflict,
};

/** The AI's guesses that we did not use: quotes that don't exist, and details that aren't in the quote. */
export const guesses = (points: EditablePoint[]) => points.filter((p) => p.original.inferred !== null);

const plain = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[’‘]/g, "'").replace(/(\d),(?=\d)/g, "$1");

/** Every word of the search must appear somewhere in the point. */
export function matches(p: EditablePoint, search: string): boolean {
  const wanted = plain(search).split(/\s+/).filter(Boolean);
  if (!wanted.length) return true;
  const quotes = p.quote ? [p.quote, ...p.others].map((q) => q.text) : [];
  const text = plain([p.field, p.value, p.question, p.reason, p.proposal, p.note, ...quotes].join(" "));
  return wanted.every((w) => text.includes(w));
}

export const select = (points: EditablePoint[], filter: Filter, search: string): EditablePoint[] =>
  filter === "ai" ? [] : points.filter((p) => TESTS[filter](p) && matches(p, search));

export const count = (points: EditablePoint[], filter: Exclude<Filter, "ai">): number => points.filter(TESTS[filter]).length;

export type Group = { id: string; name: string; list: EditablePoint[] };

export function arrange(points: EditablePoint[], by: Arrange, messages: Message[], names: Record<Status, string>): Group[] {
  if (by === "topic") return byTopic(points).map(([t, list]) => ({ id: t, name: TOPICS[t], list }));
  if (by === "importance") {
    // Open decisions first, because those can still change the work.
    const rank = (p: EditablePoint) => (p.status === "confirmed" ? 1000 : 0) + p.priority;
    return points.length ? [{ id: "importance", name: "Most important first", list: [...points].sort((a, b) => rank(a) - rank(b)) }] : [];
  }
  if (by === "message") {
    const groups = inOrder(messages).map((m, i) => ({
      id: m.id,
      name: `Message ${i + 1}, ${SOURCES[m.source].toLowerCase()}`,
      list: points.filter((p) => p.quote?.messageId === m.id).sort((a, b) => a.quote!.start - b.quote!.start),
    }));
    return [...groups, { id: "none", name: "Not in any message", list: points.filter((p) => !p.quote) }].filter((g) => g.list.length);
  }
  return (["confirmed", "unclear", "missing"] as const)
    .map((s) => ({ id: s, name: names[s], list: points.filter((p) => p.status === s) }))
    .filter((g) => g.list.length);
}
