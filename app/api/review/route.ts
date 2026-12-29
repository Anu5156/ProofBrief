import { accept, logError, reply } from "@/lib/server/http";
import { createSchema } from "@/lib/review";
import { createLink } from "@/lib/server/reviews";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const got = await accept(req, { name: "link", maxBytes: 200_000 });
  if (got instanceof Response) return got;
  const parsed = createSchema.safeParse(got.data);
  if (!parsed.success) return reply({ error: "We couldn't make a link from that. An access code needs 4 to 32 characters." }, 400);
  try {
    const link = await createLink(parsed.data.snapshot, parsed.data.days, parsed.data.code);
    return link ? reply(link, 201) : reply({ error: "This server holds too many links. Delete some first." }, 507);
  } catch (e) {
    logError("Saving a review link", e);
    return reply({ error: "This server can't save review links. It needs a disk that it can write to." }, 500);
  }
}
