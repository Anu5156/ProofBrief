import { buildAnalysis, contextOf } from "../engine/analyze";
import { aiCandidates, newUsage } from "../engine/gemini";
import { dedupe } from "../engine/quality";
import { analysisSchema, quotesMatch, type Analysis, type AnalyzeRequest } from "../schema";
import { count } from "./metrics";

// The analysis as three tracked steps: read with AI, check the evidence, verify the result.
// One failing step never produces an unchecked answer: a failed AI step leaves our rules to do the work,
// and a failed final check returns nothing.

export async function run(request: AnalyzeRequest): Promise<Analysis | null> {
  const started = Date.now();
  const usage = newUsage();
  const answered = request.ai ? await aiCandidates(request, contextOf(request), usage) : null;
  const read = Date.now();
  const analysis = buildAnalysis(request, answered);
  if (usage.failure) analysis.failure = usage.failure;
  const checked = Date.now();

  // Last safety check: never send a result that breaks our own promise.
  const good = analysisSchema.safeParse(analysis).success && quotesMatch(request.messages, analysis.points);
  if (!good) {
    console.error("The analysis failed its final check");
    await count({ errors: 1, fail_step_verify: 1 });
    return null;
  }
  await count({
    analyses: 1, ms: Date.now() - started, ms_step_ai: read - started, ms_step_check: checked - read, ms_step_verify: Date.now() - checked,
    rejected: analysis.rejected.length, duplicates: dedupe(answered?.candidates ?? []).duplicates,
    aiAsked: usage.attempts ? 1 : 0, aiCalls: usage.attempts, aiMs: usage.ms, tokensIn: usage.tokensIn, tokensOut: usage.tokensOut,
    partial: analysis.mode === "partial" ? 1 : 0, ...(usage.failure ? { [`fail_${usage.failure}`]: 1 } : {}),
  });
  return analysis;
}
