import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { MAX_CHARS } from "@/lib/project";
import { allowed } from "@/lib/rate-limit";
import { requestSchema } from "@/lib/schema";
import { reply, visitor } from "@/lib/server/http";
import { run } from "@/lib/server/run";

// For other tools. Off until PROOFBRIEF_API_KEY is set on the server.

export const maxDuration = 45;

const body = z.object({
  messages: z.array(z.string().min(1).max(MAX_CHARS)).min(1).max(20),
  language: z.enum(["auto", "en", "hi", "kn"]).default("auto"),
  /** Sends the text to Gemini. Off unless the caller asks, as in the app. */
  ai: z.boolean().default(false),
});
const digest = (s: string) => createHash("sha256").update(s).digest();

export async function POST(req: Request) {
  const key = process.env.PROOFBRIEF_API_KEY ?? "";
  if (key.length < 20) return reply({ error: "The API is off. Set PROOFBRIEF_API_KEY (20 characters or more) on the server." }, 403);
  if (!allowed(`api:${visitor(req)}`)) return reply({ error: "Too many requests." }, 429, { "Retry-After": "60" });
  if (!timingSafeEqual(digest(req.headers.get("authorization") ?? ""), digest(`Bearer ${key}`))) return reply({ error: "Wrong API key." }, 401);
  if (Number(req.headers.get("content-length") ?? 0) > 250_000) return reply({ error: "That is too long." }, 413);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply({ error: "Send { \"messages\": [\"…\"] } with up to 20 messages." }, 400);
  const request = requestSchema.safeParse({ messages: parsed.data.messages.map((text, i) => ({ id: `m-${i + 1}`, text })), category: "auto", type: "", language: parsed.data.language, ai: parsed.data.ai });
  if (!request.success) return reply({ error: "The messages are too long. Use 30,000 characters in total at most." }, 400);
  const analysis = await run(request.data);
  return analysis ? reply(analysis) : reply({ error: "We couldn't check this message." }, 500);
}
