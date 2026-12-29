import { SESSION_DAYS } from "./teams";

// The sign-in cookie. Page scripts can't read it, and other sites can't make the browser send it.

export const cookieName = (id: string) => `pb_team_${id.replace(/[^A-Za-z0-9_-]/g, "")}`;

export function tokenFrom(req: Request, id: string): string {
  const name = `${cookieName(id)}=`;
  return (req.headers.get("cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(name))?.slice(name.length) ?? "";
}

export function cookie(req: Request, id: string, token: string): string {
  const https = req.headers.get("x-forwarded-proto") === "https" || new URL(req.url).protocol === "https:";
  return `${cookieName(id)}=${token}; Path=/api/team; HttpOnly; SameSite=Strict; Max-Age=${token ? SESSION_DAYS * 86_400 : 0}${https ? "; Secure" : ""}`;
}
