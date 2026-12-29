import { accept, logError, otherSite, reply } from "@/lib/server/http";
import { cookie, tokenFrom } from "@/lib/server/session";
import { change, deleteTeam, readTeam, signOut } from "@/lib/server/teams";
import { opSchema } from "@/lib/team";

type Ctx = { params: Promise<{ id: string }> };
const send = (result: object) => ("error" in result && "status" in result ? reply({ error: result.error }, result.status as number) : reply(result));

export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  return send(await readTeam(id, tokenFrom(req, id)));
}

export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const got = await accept(req, { name: "team", maxBytes: 400_000, limit: 120 });
  if (got instanceof Response) return got;
  const parsed = opSchema.safeParse(got.data);
  if (!parsed.success) return reply({ error: "We couldn't read that change." }, 400);
  try {
    return send(await change(id, tokenFrom(req, id), parsed.data));
  } catch (e) {
    logError("Saving a workspace", e);
    return reply({ error: "This server couldn't save that change." }, 500);
  }
}

/** `?leave=1` signs this browser out. Otherwise the owner deletes the whole workspace. */
export async function DELETE(req: Request, { params }: Ctx) {
  if (otherSite(req)) return reply({ error: "That request came from another site." }, 403);
  const { id } = await params;
  const token = tokenFrom(req, id);
  const gone = { "Set-Cookie": cookie(req, id, "") };
  if (new URL(req.url).searchParams.has("leave")) {
    await signOut(id, token);
    return reply({ left: true }, 200, gone);
  }
  const result = await deleteTeam(id, token);
  return "error" in result ? reply({ error: result.error }, result.status) : reply(result, 200, gone);
}
