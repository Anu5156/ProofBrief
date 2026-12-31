import { accept, reply } from "@/lib/server/http";
import { run } from "@/lib/server/run";
import { requestSchema } from "@/lib/schema";

export const maxDuration = 45;

export async function POST(req: Request) {
  const got = await accept(req, { name: "analyze", maxBytes: 250_000 });
  if (got instanceof Response) return got;
  const parsed = requestSchema.safeParse(got.data);
  if (!parsed.success) {
    return reply({ error: "We couldn't read that. Use up to 20 messages of 5,000 characters each, and 30,000 in total." }, 400);
  }
  const analysis = await run(parsed.data);
  return analysis ? reply(analysis) : reply({ error: "We couldn't check this message. Try again." }, 500);
}
