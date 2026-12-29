import type { Language } from "../language";
import type { Category } from "../project";
import type { DecisionId } from "./checklist";

export type Context = { language: Language; category: Category };

/** A suggestion, from the AI or from a rule. Nothing here is trusted yet. */
export type Candidate = {
  /** Position of the message in the list, starting at 0. */
  message: number;
  decision: DecisionId;
  field: string;
  value: string;
  quote: string;
  /** False when the source itself thinks the wording is open to different readings. */
  clear: boolean;
  reason: string;
  question: string;
  deliverables: string[];
};
