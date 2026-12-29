import { buildAnalysis, contextOf } from "@/lib/engine/analyze";
import { aiCandidates } from "@/lib/engine/gemini";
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
  const analysis = buildAnalysis(request, request.ai ? await aiCandidates(request, contextOf(request)) : null);

  // Last safety check: never send a result that breaks our own promise.
  if (!analysisSchema.safeParse(analysis).success || !quotesMatch(request.messages, analysis.points)) {
    console.error("The analysis failed its final check");
    return reply({ error: "We couldn't check this message. Try again." }, 500);
  }
  return reply(analysis);
}
