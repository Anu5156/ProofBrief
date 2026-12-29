import { z } from "zod";
import { accept, logError, reply } from "@/lib/server/http";
import { cookie } from "@/lib/server/session";
import { createTeam, join, recover } from "@/lib/server/teams";

const name = z.string().trim().min(1).max(60);
const secret = z.string().min(16).max(80);
const request = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), name, you: name }),
  z.object({ action: z.literal("join"), id: z.string().max(20), token: secret, you: name }),
  z.object({ action: z.literal("recover"), id: z.string().trim().max(20), key: secret }),
]);

export async function POST(req: Request) {
  const got = await accept(req, { name: "team-door", maxBytes: 2000 });
  if (got instanceof Response) return got;
  const parsed = request.safeParse(got.data);
  if (!parsed.success) return reply({ error: "Fill in both boxes. A name can be 60 characters." }, 400);
  const r = parsed.data;
  try {
    const made = r.action === "create" ? await createTeam(r.name, r.you) : r.action === "join" ? await join(r.id, r.token, r.you) : await recover(r.id, r.key);
    if (!made) return reply({ error: "This server holds too many workspaces." }, 507);
    if ("error" in made) return reply({ error: made.error }, made.status);
    const { token, ...body } = made;
    return reply(body, 200, { "Set-Cookie": cookie(req, body.view.team.id, token) });
  } catch (e) {
    logError("Opening a workspace", e);
    return reply({ error: "This server can't save workspaces. It needs a disk that it can write to." }, 500);
  }
}
