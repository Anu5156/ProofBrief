import { allowed } from "../rate-limit";

export const reply = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });

export const visitor = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";

/** A browser says which site a request comes from. Another site may not change anything here. */
export function otherSite(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") === "cross-site";
  try {
    const host = new URL(origin).host;
    return host !== req.headers.get("host") && host !== req.headers.get("x-forwarded-host");
  } catch {
    return true;
  }
}

/** Size, rate and origin checks, then the body as JSON. Returns a Response if the request is refused. */
export async function accept(req: Request, options: { name: string; maxBytes: number; limit?: number }): Promise<{ data: unknown } | Response> {
  if (otherSite(req)) return reply({ error: "That request came from another site." }, 403);
  if (!allowed(`${options.name}:${visitor(req)}`, Date.now(), options.limit)) return reply({ error: "Too many tries in one minute. Wait, then try again." }, 429, { "Retry-After": "60" });
  if (Number(req.headers.get("content-length") ?? 0) > options.maxBytes) return reply({ error: "That is too long." }, 413);
  const body = await req.text();
  if (new TextEncoder().encode(body).length > options.maxBytes) return reply({ error: "That is too long." }, 413);
  try {
    return { data: JSON.parse(body) };
  } catch {
    return { data: null };
  }
}

/** Only the place and the kind of error. A message could hold what a client wrote. */
export function logError(where: string, e: unknown): void {
  const code = (e as { code?: unknown } | null)?.code;
  console.error(`${where} failed: ${e instanceof Error ? e.name : "unknown"}${typeof code === "string" ? ` (${code})` : ""}`);
}
