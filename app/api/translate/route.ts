import { z } from "zod";
import { translateTexts } from "@/lib/engine/translate-ai";
import { accept, reply } from "@/lib/server/http";

export const maxDuration = 40;

const request = z.object({
  to: z.enum(["en", "hi", "kn"]),
  /** Only ever true when the user has allowed the AI. */
  ai: z.literal(true),
  texts: z.array(z.string().min(1).max(2000)).min(1).max(250),
}).refine((r) => r.texts.reduce((n, t) => n + t.length, 0) <= 30_000);

export async function POST(req: Request) {
  const got = await accept(req, { name: "translate", maxBytes: 200_000 });
  if (got instanceof Response) return got;
  const parsed = request.safeParse(got.data);
  if (!parsed.success) return reply({ error: "We couldn't translate that. Allow the AI first, and keep the brief under 30,000 characters." }, 400);
  const texts = await translateTexts(parsed.data.texts, parsed.data.to);
  return texts ? reply({ texts }) : reply({ error: "The translator isn't available. Headings are translated; the rest stays as written." }, 503);
}
