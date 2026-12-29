import { allowed } from "@/lib/rate-limit";
import { createSchema } from "@/lib/review";
import { createLink } from "@/lib/server/reviews";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const visitor = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (!allowed(`link:${visitor}`)) return Response.json({ error: "Too many links in one minute. Wait, then try again." }, { status: 429 });
  const body = await req.text();
  if (body.length > 200_000) return Response.json({ error: "This project is too big to share as one link." }, { status: 413 });
  let data: unknown = null;
  try { data = JSON.parse(body); } catch { /* Refused below. */ }
  const parsed = createSchema.safeParse(data);
  if (!parsed.success) return Response.json({ error: "We couldn't make a link from that. An access code needs 4 to 32 characters." }, { status: 400 });
  try {
    const link = await createLink(parsed.data.snapshot, parsed.data.days, parsed.data.code);
    if (!link) return Response.json({ error: "This server holds too many links. Delete some first." }, { status: 507 });
    return Response.json(link, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("A review link couldn't be saved", e);
    return Response.json({ error: "This server can't save review links. It needs a disk that it can write to." }, { status: 500 });
  }
}
