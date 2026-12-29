import { buildAnalysis, contextOf } from "@/lib/engine/analyze";
import { aiCandidates } from "@/lib/engine/gemini";
import { allowed } from "@/lib/rate-limit";
import { analysisSchema, quotesMatch, requestSchema } from "@/lib/schema";

export const maxDuration = 45;

const fail = (error: string, status: number, headers?: HeadersInit) =>
  Response.json({ error }, { status, headers });

export async function POST(req: Request) {
  const visitor = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (!allowed(visitor)) {
    return fail("That's a lot of requests in one minute. Wait a moment, then try again.", 429, { "Retry-After": "60" });
  }
  const parsed = requestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return fail("We couldn't read that. Use up to 20 messages of 5,000 characters each, and 30,000 in total.", 400);
  }
  const request = parsed.data;
  const analysis = buildAnalysis(request, await aiCandidates(request, contextOf(request)));

  // Last safety check: never send a result that breaks our own promise.
  if (!analysisSchema.safeParse(analysis).success || !quotesMatch(request.messages, analysis.points)) {
    console.error("The analysis failed its final check");
    return fail("We couldn't check this message. Try again.", 500);
  }
  return Response.json(analysis, { headers: { "Cache-Control": "no-store" } });
}
