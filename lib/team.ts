import { z } from "zod";

// Team workspaces: who may do what, and what each change does. Pure rules, no storage.

export const ROLES = { owner: "Owner", manager: "Manager", member: "Member", viewer: "Viewer" } as const;
export type Role = keyof typeof ROLES;
export const STATUSES = { todo: "To do", doing: "In progress", waiting: "Waiting for client", done: "Done" } as const;
export type Status = keyof typeof STATUSES;
export const KINDS = { requirement: "Requirements", deliverable: "Deliverables", task: "Clarification tasks" } as const;
export type Kind = keyof typeof KINDS;

export type Action = "invite" | "members" | "publish" | "assign" | "task" | "status" | "write" | "shareNote" | "delete";
const MAY: Record<Role, Action[]> = {
  owner: ["invite", "members", "publish", "assign", "task", "status", "write", "shareNote", "delete"],
  manager: ["invite", "publish", "assign", "task", "status", "write", "shareNote"],
  member: ["status", "write"], // and "status" only on their own work
  viewer: [],
};
export const can = (role: Role, action: Action): boolean => MAY[role].includes(action);

export type Member = { id: string; name: string; role: Role; joinedAt: string; removed: boolean };
export type Item = { key: string; kind: Kind; title: string; detail: string };
export type Board = { id: string; title: string; updatedAt: string; items: Item[] };
export type Work = { assignee: string; status: Status };
export type Note = { id: string; project: string; item: string; by: string; at: string; kind: "comment" | "note"; text: string; client: boolean };
export type Event = { at: string; by: string; what: string };
export type Team = { id: string; name: string; createdAt: string; updatedAt: string; members: Member[]; boards: Board[]; work: Record<string, Work>; notes: Note[]; audit: Event[] };

export const MOST = { members: 30, boards: 40, items: 300, notes: 1000, audit: 2000 };

const short = (max: number) => z.string().trim().min(1).max(max);
const key = z.string().min(1).max(120);
const item = z.object({ key, kind: z.enum(["requirement", "deliverable", "task"]), title: short(300), detail: z.string().max(1000).default("") });
const role = z.enum(["manager", "member", "viewer"]);

export const opSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("invite"), role, member: z.string().max(40).default("") }),
  z.object({ op: z.literal("role"), member: key, role }),
  z.object({ op: z.literal("remove"), member: key }),
  z.object({ op: z.literal("publish"), project: key, title: short(200), items: z.array(item).max(MOST.items) }),
  z.object({ op: z.literal("unpublish"), project: key }),
  z.object({ op: z.literal("task"), project: key, title: short(300), detail: z.string().trim().max(1000).default("") }),
  z.object({ op: z.literal("assign"), project: key, item: key, member: z.string().max(40) }),
  z.object({ op: z.literal("status"), project: key, item: key, status: z.enum(["todo", "doing", "waiting", "done"]) }),
  z.object({ op: z.literal("note"), project: key, item: z.string().max(120).default(""), kind: z.enum(["comment", "note"]), text: short(2000), client: z.boolean().default(false) }),
  z.object({ op: z.literal("visibility"), note: key, client: z.boolean() }),
]);
export type Op = z.infer<typeof opSchema>;

export const workKey = (project: string, item: string) => `${project}/${item}`;

export type Refusal = { error: string; status: 400 | 403 | 404 };
const no = (error: string, status: Refusal["status"] = 403): Refusal => ({ error, status });

/** Applies one change by one member. `invite` is handled by the server, which makes the secret. */
export function apply(team: Team, actorId: string, op: Exclude<Op, { op: "invite" }>, now: string, newId: () => string): Team | Refusal {
  const actor = team.members.find((m) => m.id === actorId && !m.removed);
  if (!actor) return no("You aren't in this workspace.");
  const active = (id: string) => team.members.find((m) => m.id === id && !m.removed);
  const done = (next: Partial<Team>, what: string): Team => ({
    ...team, ...next, updatedAt: now, audit: [...team.audit, { at: now, by: actor.name, what }].slice(-MOST.audit),
  });
  const need = (action: Action) => (can(actor.role, action) ? null : no(`Your role, ${ROLES[actor.role]}, can't do that.`));
  const boardOf = (id: string) => team.boards.find((b) => b.id === id);
  const itemOf = (project: string, id: string) => boardOf(project)?.items.find((i) => i.key === id);

  switch (op.op) {
    case "role": {
      const m = active(op.member);
      if (need("members")) return need("members")!;
      if (!m || m.role === "owner") return no("The owner's role can't be changed.", 400);
      return done({ members: team.members.map((x) => (x.id === m.id ? { ...x, role: op.role } : x)) }, `Made ${m.name} a ${ROLES[op.role].toLowerCase()}`);
    }
    case "remove": {
      const m = active(op.member);
      if (need("members")) return need("members")!;
      if (!m || m.role === "owner") return no("The owner can't be removed.", 400);
      const work = Object.fromEntries(Object.entries(team.work).map(([k, w]) => [k, w.assignee === m.id ? { ...w, assignee: "" } : w]));
      return done({ members: team.members.map((x) => (x.id === m.id ? { ...x, removed: true } : x)), work }, `Removed ${m.name}. Their work is unassigned.`);
    }
    case "publish": {
      if (need("publish")) return need("publish")!;
      const old = boardOf(op.project);
      if (!old && team.boards.length >= MOST.boards) return no("This workspace holds too many projects. Remove one first.", 400);
      // Tasks added here by hand stay. Everything else follows the project.
      const own = old?.items.filter((i) => i.key.startsWith("task:")) ?? [];
      const items = [...new Map(op.items.filter((i) => !i.key.startsWith("task:")).map((i) => [i.key, i])).values(), ...own].slice(0, MOST.items);
      const board: Board = { id: op.project, title: op.title, updatedAt: now, items };
      return done({ boards: old ? team.boards.map((b) => (b.id === op.project ? board : b)) : [...team.boards, board] }, `${old ? "Updated" : "Shared"} the project “${op.title}”`);
    }
    case "unpublish": {
      if (need("publish")) return need("publish")!;
      const board = boardOf(op.project);
      if (!board) return no("That project isn't on the board.", 404);
      return done({
        boards: team.boards.filter((b) => b.id !== op.project),
        work: Object.fromEntries(Object.entries(team.work).filter(([k]) => !k.startsWith(`${op.project}/`))),
        notes: team.notes.filter((n) => n.project !== op.project),
      }, `Removed the project “${board.title}” and its notes`);
    }
    case "task": {
      if (need("task")) return need("task")!;
      const board = boardOf(op.project);
      if (!board) return no("That project isn't on the board.", 404);
      if (board.items.length >= MOST.items) return no("This project has too many items.", 400);
      const added: Item = { key: `task:${newId()}`, kind: "task", title: op.title, detail: op.detail };
      return done({ boards: team.boards.map((b) => (b.id === board.id ? { ...b, items: [...b.items, added] } : b)) }, `Added the task “${op.title}”`);
    }
    case "assign": {
      if (need("assign")) return need("assign")!;
      const found = itemOf(op.project, op.item);
      if (!found) return no("That item isn't on the board.", 404);
      const to = op.member ? active(op.member) : null;
      if (op.member && !to) return no("That person isn't in this workspace.", 400);
      if (to?.role === "viewer") return no("A viewer can't be given work.", 400);
      const k = workKey(op.project, op.item);
      const before = active(team.work[k]?.assignee ?? "")?.name;
      return done(
        { work: { ...team.work, [k]: { status: team.work[k]?.status ?? "todo", assignee: to?.id ?? "" } } },
        to ? `Gave “${found.title}” to ${to.name}${before ? ` (was ${before})` : ""}` : `Took “${found.title}” off ${before ?? "everyone"}`,
      );
    }
    case "status": {
      if (need("status")) return need("status")!;
      const found = itemOf(op.project, op.item);
      if (!found) return no("That item isn't on the board.", 404);
      const k = workKey(op.project, op.item);
      if (actor.role === "member" && team.work[k]?.assignee !== actor.id) return no("You can change the status of your own work only.");
      return done({ work: { ...team.work, [k]: { assignee: team.work[k]?.assignee ?? "", status: op.status } } }, `Marked “${found.title}” ${STATUSES[op.status]}`);
    }
    case "note": {
      if (need("write")) return need("write")!;
      if (op.client && need("shareNote")) return need("shareNote")!;
      if (!boardOf(op.project) || (op.item && !itemOf(op.project, op.item))) return no("That item isn't on the board.", 404);
      if (team.notes.length >= MOST.notes) return no("This workspace holds too many notes.", 400);
      const note: Note = { id: newId(), project: op.project, item: op.item, by: actor.name, at: now, kind: op.kind, text: op.text, client: op.kind === "note" && op.client };
      const on = op.item ? `“${itemOf(op.project, op.item)!.title}”` : `“${boardOf(op.project)!.title}”`;
      return done({ notes: [...team.notes, note] }, `Added ${note.client ? "a note the client can see" : op.kind === "note" ? "an internal note" : "a comment"} on ${on}`);
    }
    case "visibility": {
      if (need("shareNote")) return need("shareNote")!;
      const note = team.notes.find((n) => n.id === op.note);
      if (!note || note.kind !== "note") return no("Only a note can be shown to the client.", 400);
      return done({ notes: team.notes.map((n) => (n.id === note.id ? { ...n, client: op.client } : n)) }, op.client ? "Let the client see a note" : "Made a note internal");
    }
  }
}

/** The only notes that may ever leave the team. */
export const clientNotes = (team: Pick<Team, "notes">, project: string): string[] =>
  team.notes.filter((n) => n.project === project && n.kind === "note" && n.client).map((n) => n.text);
