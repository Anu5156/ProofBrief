import { buildBrief, type BriefInput } from "./brief";
import { affected, type Decision } from "./decisions";
import { agreed, keyOf, openQuestions } from "./points";
import type { Delivery } from "./delivery";
import type { OwnerView, Response, Snapshot } from "./review";

// The freelancer's side of a review link.

export type Share = {
  id: string; key: string; ownerKey: string; createdAt: string; expiresAt: string; code: boolean;
  openedAt: string; revoked: boolean; locked: boolean;
  /** What was sent, so an answer is read against what the client saw. */
  snapshot: Snapshot;
  responses: Response[];
  /** What the freelancer did with each item. Nothing changes the project until then. */
  handled: Record<string, "accepted" | "ignored">;
};

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Only what the client should see: no risks, no private notes, no history. */
export function snapshotOf(input: BriefInput, delivery: Delivery, decisions: Decision[], from: string, notes: string[] = []): Snapshot {
  const live = input.points.filter((p) => !p.removed);
  return {
    title: cut(input.title, 200),
    from: cut(from.trim(), 60),
    sections: buildBrief(input).sections.filter((s) => s.id !== "unresolved").map((s) => ({
      title: s.title, text: cut(s.text, 3000),
      lines: s.lines.slice(0, 100).map((l) => ({ name: cut(l.name, 200), value: cut(`${l.value}${l.by === "not agreed yet" ? " (not agreed yet)" : ""}`, 1000), open: l.open })),
    })),
    questions: openQuestions(live).filter((p) => p.question.trim()).slice(0, 60).map((p) => ({ id: keyOf(p.original), text: cut(p.question.trim(), 1000) })),
    requirements: live.filter((p) => p.status === "confirmed" || p.proposal).slice(0, 100).map((p) => ({
      id: keyOf(p.original), name: cut(p.field, 200), value: cut(p.status === "confirmed" ? p.value : p.proposal, 1000), proposed: p.status !== "confirmed",
    })),
    deliverables: input.deliverables.filter((d) => d.label.trim() && agreed(d)).slice(0, 100).map((d) => ({
      id: d.id, name: cut(d.label.trim(), 400), done: d.done || delivery.units.some((u) => u.deliverable?.id === d.id && u.progress === "Done"),
    })),
    notes: notes.filter((n) => n.trim()).slice(0, 50).map((n) => cut(n.trim(), 2000)),
    approvals: decisions.filter((d) => d.status === "awaiting").slice(0, 60).map((d) => ({ id: d.id, title: cut(d.title, 200), detail: cut(d.detail, 1000) })),
  };
}

/** Why an approval can't be taken, because things moved after the link was made. */
export function outdated(was: string, now: string): string {
  return was === now ? "" : `This changed after you made the link. It now says “${now || "nothing"}”. Make a new link.`;
}
export function outdatedDecision(d: Decision | undefined, values: Record<string, string>): string {
  if (!d || d.status !== "awaiting") return "This decision is no longer waiting for approval.";
  return affected(d, values, new Set(), (k) => k).length ? "A requirement behind this decision changed after it was sent. Send it again." : "";
}

async function call<T>(url: string, init: RequestInit): Promise<T> {
  let response: globalThis.Response;
  try {
    response = await fetch(url, { cache: "no-store", ...init });
  } catch {
    throw new Error("We couldn't reach the server.");
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((body as { error?: string }).error || "The server couldn't do that.");
  return body as T;
}

export const createShare = async (snapshot: Snapshot, days: number, code: string): Promise<Share> => {
  const made = await call<{ id: string; key: string; ownerKey: string; expiresAt: string }>("/api/review", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ snapshot, days, code }),
  });
  return { ...made, createdAt: new Date().toISOString(), code: !!code.trim(), openedAt: "", revoked: false, locked: false, snapshot, responses: [], handled: {} };
};

export const checkShare = (s: Pick<Share, "id" | "ownerKey">): Promise<OwnerView> => call(`/api/review/${s.id}`, { headers: { "x-owner-key": s.ownerKey } });

export const closeShare = (s: Pick<Share, "id" | "ownerKey">, erase = false): Promise<unknown> =>
  call(`/api/review/${s.id}${erase ? "?erase=1" : ""}`, { method: "DELETE", headers: { "x-owner-key": s.ownerKey } });

export const linkOf = (s: Pick<Share, "id" | "key">, origin: string): string => `${origin}/review/${s.id}#${s.key}`;

/** Lays the server's news over what is saved here. Returns the same object if nothing is new. */
export function refreshed(s: Share, v: OwnerView): Share {
  const next = { ...s, openedAt: v.openedAt, revoked: v.revoked, locked: v.locked, responses: v.responses };
  return JSON.stringify(next) === JSON.stringify(s) ? s : next;
}
