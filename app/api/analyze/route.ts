import { buildAnalysis, contextOf } from "@/lib/engine/analyze";
import { aiCandidates, newUsage } from "@/lib/engine/gemini";
import { dedupe } from "@/lib/engine/quality";
import { count } from "@/lib/server/metrics";
import { accept, reply } from "@/lib/server/http";
import { analysisSchema, quotesMatch, requestSchema } from "@/lib/schema";

export const maxDuration = 45;


export async function POST(req: Request) {
  const got = await accept(req, { name: "analyze", maxBytes: 250_000 });
  if (got instanceof Response) return got;
  const parsed = requestSchema.safeParse(got.data);
  if (!parsed.success) {
    return reply({ error: "We couldn't read that. Use up to 20 messages of 5,000 characters each, and 30,000 in total." }, 400);
  }
  const request = parsed.data;
  const started = Date.now();
  const usage = newUsage();
  const answered = request.ai ? await aiCandidates(request, contextOf(request), usage) : null;
  const analysis = buildAnalysis(request, answered);
  if (usage.failure) analysis.failure = usage.failure;

  // Last safety check: never send a result that breaks our own promise.
  if (!analysisSchema.safeParse(analysis).success || !quotesMatch(request.messages, analysis.points)) {
    console.error("The analysis failed its final check");
    await count({ errors: 1 });
    return reply({ error: "We couldn't check this message. Try again." }, 500);
  }
  await count({
    analyses: 1, ms: Date.now() - started, rejected: analysis.rejected.length, duplicates: dedupe(answered?.candidates ?? []).duplicates,
    aiAsked: usage.attempts ? 1 : 0, aiCalls: usage.attempts, aiMs: usage.ms, tokensIn: usage.tokensIn, tokensOut: usage.tokensOut,
    partial: analysis.mode === "partial" ? 1 : 0, ...(usage.failure ? { [`fail_${usage.failure}`]: 1 } : {}),
  });
  return reply(analysis);
}
