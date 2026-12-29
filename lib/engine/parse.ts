import { z } from "zod";
import { DECISION_IDS } from "./checklist";
import type { Candidate } from "./types";

// Reads the AI's answer. It may be perfect, cut off half way, wrapped in extra
// text, or contain one bad point among good ones. We keep every good point and
// say honestly whether the answer was complete.

const short = (max: number) => z.string().transform((s) => s.slice(0, max));

export const candidateSchema = z.object({
  message: z.number().int(),
  decision: z.enum(DECISION_IDS),
  field: short(80),
  value: short(300),
  quote: z.string().min(1).max(600),
  clear: z.boolean(),
  reason: short(300).default(""),
  question: short(300).default(""),
  deliverables: z.array(short(80)).max(30).default([]),
});

/** Every complete {...} that sits directly inside the list, even if the list never ends. */
function completeObjects(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  for (let i = Math.max(text.indexOf("["), 0); i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "{") {
      if (depth++ === 0) start = i;
    } else if (c === "}" && depth > 0 && --depth === 0) out.push(text.slice(start, i + 1));
  }
  return out;
}

const tryJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

export type Parsed = { candidates: Candidate[]; complete: boolean };

/** Returns null if there is nothing usable in the answer. */
export function parseAnswer(raw: string, cutOff = false): Parsed | null {
  const text = raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  const whole = tryJson(text) as { points?: unknown } | unknown[] | undefined;
  const list = Array.isArray(whole) ? whole : Array.isArray(whole?.points) ? whole.points : null;
  const items: unknown[] = list ?? completeObjects(text).map(tryJson);
  const candidates = items.flatMap((item) => {
    const p = candidateSchema.safeParse(item);
    // The AI counts messages from 1. We count from 0.
    return p.success ? [{ ...p.data, message: p.data.message - 1 }] : [];
  });
  const complete = list !== null && !cutOff && candidates.length === items.length;
  return candidates.length || complete ? { candidates, complete } : null;
}
