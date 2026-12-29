import type { View } from "./server/teams";
import type { Op } from "./team";

export type { View };
export type Known = { id: string; name: string };
const LIST = "proofbrief.teams";

/** Which workspaces this browser has joined. The sign-in itself is a cookie that scripts can't read. */
export function known(): Known[] {
  try {
    const list = JSON.parse(localStorage.getItem(LIST) ?? "[]") as unknown;
    return Array.isArray(list) ? list.filter((x): x is Known => typeof x?.id === "string" && typeof x?.name === "string") : [];
  } catch {
    return [];
  }
}
function keep(list: Known[]) {
  try { localStorage.setItem(LIST, JSON.stringify(list)); } catch { /* The list lasts until the page is closed. */ }
}
export const remember = (t: Known) => keep([{ id: t.id, name: t.name }, ...known().filter((k) => k.id !== t.id)]);
export const forget = (id: string) => keep(known().filter((k) => k.id !== id));

async function call<T>(url: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { cache: "no-store", ...init });
  } catch {
    throw new Error("We couldn't reach the server.");
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((body as { error?: string }).error || "The server couldn't do that.");
  return body as T;
}
const post = (body: unknown): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const openTeam = (body: { action: "create"; name: string; you: string } | { action: "join"; id: string; token: string; you: string } | { action: "recover"; id: string; key: string }) =>
  call<{ view: View; recovery?: string }>("/api/team", post(body));
export const loadTeam = (id: string) => call<View>(`/api/team/${encodeURIComponent(id)}`);
export const changeTeam = (id: string, op: Op | Record<string, unknown>) => call<View & { invite?: string }>(`/api/team/${encodeURIComponent(id)}`, post(op));
export const leaveTeam = (id: string) => call(`/api/team/${encodeURIComponent(id)}?leave=1`, { method: "DELETE" });
export const eraseTeam = (id: string) => call(`/api/team/${encodeURIComponent(id)}`, { method: "DELETE" });
export const inviteLink = (id: string, token: string, origin: string) => `${origin}/team#join=${id}.${token}`;
