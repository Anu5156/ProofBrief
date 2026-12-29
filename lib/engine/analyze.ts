import { resolveLanguage } from "../language";
import { resolveCategory } from "../project";
import type { Analysis, AnalyzeRequest } from "../schema";
import { checkEvidence } from "./evidence";
import type { Parsed } from "./parse";
import { ruleCandidates } from "./rules";
import type { Context } from "./types";

export const contextOf = (r: AnalyzeRequest): Context => ({
  language: resolveLanguage(r.language, r.messages.map((m) => m.text).join("\n")),
  category: resolveCategory(r.category, r.messages),
  template: r.template,
});

/** `ai` is null when the AI service isn't set up or didn't answer. */
export function buildAnalysis(r: AnalyzeRequest, ai: Parsed | null): Analysis {
  const ctx = contextOf(r);
  const rules = ruleCandidates(r.messages.map((m) => m.text), ctx);
  const { points, rejected } = checkEvidence(r.messages, ai?.candidates ?? [], rules, ctx);
  return { mode: !ai ? "rules-only" : ai.complete ? "full" : "partial", rejected, points };
}
