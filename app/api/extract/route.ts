import { allowed } from "@/lib/rate-limit";
import { FileProblem, MAX_FILE_BYTES, textOf } from "@/lib/server/files";
import { logError, otherSite, reply, visitor } from "@/lib/server/http";

export const maxDuration = 30;

export async function POST(req: Request) {
  if (otherSite(req)) return reply({ error: "That request came from another site." }, 403);
  if (!allowed(`extract:${visitor(req)}`)) return reply({ error: "Too many tries in one minute. Wait, then try again." }, 429, { "Retry-After": "60" });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_FILE_BYTES + 10_000) return reply({ error: "That file is bigger than 4 MB." }, 413);
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return reply({ error: "Choose a file first." }, 400);
  if (file.size > MAX_FILE_BYTES) return reply({ error: "That file is bigger than 4 MB." }, 413);
  try {
    return reply({ text: await textOf(file.name, new Uint8Array(await file.arrayBuffer())) });
  } catch (e) {
    if (e instanceof FileProblem) return reply({ error: e.message }, 422);
    logError("Reading a file", e);
    return reply({ error: "We couldn't read that file." }, 500);
  }
}
