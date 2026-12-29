import { timingSafeEqual, createHash } from "node:crypto";
import { accept, reply } from "@/lib/server/http";
import { readFeedback, readMetrics } from "@/lib/server/metrics";

const hash = (s: string) => createHash("sha256").update(s).digest();

/** Server numbers are for whoever runs the app. Without INSIGHTS_KEY they stay closed. */
export async function POST(req: Request) {
  const got = await accept(req, { name: "insights", maxBytes: 500, limit: 10 });
  if (got instanceof Response) return got;
  const key = process.env.INSIGHTS_KEY;
  if (!key) return reply({ error: "Server numbers are off. Set INSIGHTS_KEY on the server to see them." }, 403);
  const sent = (got.data as { key?: unknown } | null)?.key;
  if (typeof sent !== "string" || !timingSafeEqual(hash(sent), hash(key))) return reply({ error: "That key is wrong." }, 401);
  const price = (name: string) => Number(process.env[name]) || 0;
  return reply({ metrics: await readMetrics(), feedback: await readFeedback(), prices: { input: price("GEMINI_INPUT_PRICE_PER_MILLION"), output: price("GEMINI_OUTPUT_PRICE_PER_MILLION") } });
}
