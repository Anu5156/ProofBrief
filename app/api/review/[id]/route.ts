import { allowed } from "@/lib/rate-limit";
import { accept, otherSite, reply, visitor as from } from "@/lib/server/http";
import { answerSchema } from "@/lib/review";
import { notify } from "@/lib/server/webhook";
import { answer, close, forOwner, view, type Refusal } from "@/lib/server/reviews";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };
const REFUSALS: Record<Refusal, [number, string]> = {
  missing: [404, "This link doesn't work. Ask for a new one."],
  gone: [410, "This link has expired or was closed. Ask for a new one."],
  code: [401, "Enter the access code that came with this link."],
  locked: [423, "Too many wrong codes. Ask for a new link."],
  full: [409, "This link has had as many replies as it can take."],
};
const refuse = (r: Refusal) => reply({ error: REFUSALS[r][1], why: r }, REFUSALS[r][0]);
const busy = () => reply({ error: "Too many tries in one minute. Wait, then try again." }, 429);
// Keys and codes travel in headers, so they aren't written into server logs. The code is encoded, so any script works.
const keys = (req: Request) => {
  let code = "";
  try { code = decodeURIComponent(req.headers.get("x-review-code") ?? "").slice(0, 64); } catch { /* A broken code is a wrong code. */ }
  return { key: req.headers.get("x-review-key") ?? "", code, owner: req.headers.get("x-owner-key") };
};

export async function GET(req: Request, { params }: Context) {
  const { id } = await params;
  const { key, code, owner } = keys(req);
  if (owner) {
    const found = await forOwner(id, owner);
    return found ? reply(found) : refuse("missing");
  }
  if (!allowed(`view:${from(req)}`, Date.now(), 60)) return busy();
  const found = await view(id, key, code);
  return typeof found === "string" ? refuse(found) : reply(found);
}

export async function POST(req: Request, { params }: Context) {
  const { id } = await params;
  const { key, code } = keys(req);
  const got = await accept(req, { name: "answer", maxBytes: 200_000 });
  if (got instanceof Response) return got;
  const parsed = answerSchema.safeParse(got.data);
  if (!parsed.success) return reply({ error: "Write your name, and keep each answer under 1,000 characters." }, 400);
  const saved = await answer(id, key, code, parsed.data);
  if (typeof saved === "string") return refuse(saved);
  await notify("client_replied", { linkId: id });
  return reply(saved, 201);
}

export async function DELETE(req: Request, { params }: Context) {
  if (otherSite(req)) return reply({ error: "That request came from another site." }, 403);
  const { id } = await params;
  const erase = new URL(req.url).searchParams.get("erase") === "1";
  return (await close(id, keys(req).owner ?? "", erase)) ? reply({ ok: true }) : refuse("missing");
}
