import { z } from "zod";
import { redactor } from "@/lib/privacy";
import { accept, logError, reply } from "@/lib/server/http";
import { addFeedback } from "@/lib/server/metrics";

const request = z.object({ rating: z.number().int().min(1).max(5), text: z.string().trim().max(1000).default("") });

export async function POST(req: Request) {
  const got = await accept(req, { name: "feedback", maxBytes: 5000, limit: 5 });
  if (got instanceof Response) return got;
  const parsed = request.safeParse(got.data);
  if (!parsed.success) return reply({ error: "Choose a rating from 1 to 5. Comments can be 1,000 characters." }, 400);
  try {
    // Numbers and addresses typed into a comment aren't kept.
    await addFeedback({ at: new Date().toISOString(), rating: parsed.data.rating, text: redactor().hide(parsed.data.text) });
    return reply({ ok: true }, 201);
  } catch (e) {
    logError("Saving feedback", e);
    return reply({ error: "This server can't save feedback." }, 500);
  }
}
