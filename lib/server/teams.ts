import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { apply, can, MOST, type Op, type Refusal, type Role, type Team } from "../team";

// One JSON file for each workspace. Sessions, invites and the owner's recovery key are stored as hashes only.

type Secret = {
  sessions: { hash: string; member: string; expiresAt: string }[];
  invites: { hash: string; role: Role; member: string; expiresAt: string }[];
  recovery: string;
};
type Stored = Team & { secret: Secret };

const dir = () => process.env.TEAM_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), ".data", "teams");
const file = (id: string) => path.join(/*turbopackIgnore: true*/ dir(), `${id}.json`);
const DAY = 86_400_000;
export const SESSION_DAYS = 14;
export const INVITE_DAYS = 7;
export const MOST_TEAMS = 200;

const code = (bytes = 24) => randomBytes(bytes).toString("base64url");
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const same = (a: string, b: string) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));
const later = (days: number) => new Date(Date.now() + days * DAY).toISOString();
const live = <T extends { expiresAt: string }>(list: T[]) => list.filter((x) => Date.parse(x.expiresAt) > Date.now());
const missing: Refusal = { error: "That workspace doesn't exist, or you aren't in it.", status: 404 };
const validId = (id: string) => /^[A-Za-z0-9_-]{12}$/.test(id);

async function load(id: string): Promise<Stored | null> {
  if (!validId(id)) return null;
  try {
    return JSON.parse(await readFile(file(id), "utf8")) as Stored;
  } catch {
    return null;
  }
}
async function save(t: Stored): Promise<void> {
  await mkdir(dir(), { recursive: true });
  const temp = `${file(t.id)}.${code(6)}`;
  await writeFile(temp, JSON.stringify(t), { mode: 0o600 });
  await rename(temp, file(t.id));
}

// Two changes to one workspace at once would lose one of them, so they wait in line.
const queues = new Map<string, Promise<unknown>>();
function inLine<T>(id: string, run: () => Promise<T>): Promise<T> {
  const next = (queues.get(id) ?? Promise.resolve()).then(run, run);
  queues.set(id, next.catch(() => {}));
  return next;
}

/** What a member may see: no hashes. */
export function viewOf(t: Stored, me: string) {
  const { secret, ...team } = t;
  const waiting = can(t.members.find((m) => m.id === me)!.role, "invite") ? live(secret.invites).length : 0;
  return { team, me, waiting };
}
export type View = ReturnType<typeof viewOf>;

const session = (t: Stored, member: string): string => {
  const token = code();
  t.secret.sessions = [...live(t.secret.sessions).slice(-200), { hash: hash(token), member, expiresAt: later(SESSION_DAYS) }];
  return token;
};
const whose = (t: Stored, token: string): string => {
  const found = token && live(t.secret.sessions).find((s) => s.hash === hash(token));
  return found && t.members.some((m) => m.id === found.member && !m.removed) ? found.member : "";
};

/** Workspaces nobody has touched for TEAM_RETENTION_DAYS are removed. Unset means they stay. */
async function tidy(): Promise<number> {
  const names = await readdir(dir()).catch(() => [] as string[]);
  const keep = Number(process.env.TEAM_RETENTION_DAYS) || 0;
  let count = 0;
  for (const name of names.filter((n) => n.endsWith(".json"))) {
    const t = await load(name.slice(0, -5));
    if (t && keep > 0 && Date.parse(t.updatedAt) + keep * DAY < Date.now()) await rm(file(t.id), { force: true });
    else count++;
  }
  return count;
}

export async function createTeam(name: string, you: string) {
  if ((await tidy()) >= MOST_TEAMS) return null;
  const now = new Date().toISOString();
  const member = code(9);
  const recovery = code();
  const t: Stored = {
    id: code(9), name, createdAt: now, updatedAt: now, boards: [], work: {}, notes: [],
    members: [{ id: member, name: you, role: "owner", joinedAt: now, removed: false }],
    audit: [{ at: now, by: you, what: `Made the workspace “${name}”` }],
    secret: { sessions: [], invites: [], recovery: hash(recovery) },
  };
  const token = session(t, member);
  await save(t);
  return { token, recovery, view: viewOf(t, member) };
}

export function join(id: string, invite: string, name: string) {
  return inLine(id, async () => {
    const t = await load(id);
    const found = t && live(t.secret.invites).find((i) => same(i.hash, hash(invite)));
    if (!t || !found) return { error: "This invite has been used or has run out. Ask for a new one.", status: 404 } as Refusal;
    const now = new Date().toISOString();
    let member = found.member;
    const back = t.members.find((m) => m.id === member && !m.removed);
    if (member && !back) return { error: "This invite is no longer good.", status: 404 } as Refusal;
    if (!member) {
      if (t.members.filter((m) => !m.removed).length >= MOST.members) return { error: "This workspace is full.", status: 400 } as Refusal;
      if (t.members.some((m) => !m.removed && m.name.toLowerCase() === name.toLowerCase())) return { error: "Someone here already has that name. Add your surname or an initial.", status: 400 } as Refusal;
      member = code(9);
      t.members.push({ id: member, name, role: found.role, joinedAt: now, removed: false });
    }
    const who = back?.name ?? name;
    t.secret.invites = t.secret.invites.filter((i) => i !== found);
    t.audit = [...t.audit, { at: now, by: who, what: back ? "Signed in again" : "Joined the workspace" }].slice(-MOST.audit);
    t.updatedAt = now;
    const token = session(t, member);
    await save(t);
    return { token, view: viewOf(t, member) };
  });
}

/** The owner's way back in, with the key shown when the workspace was made. */
export function recover(id: string, key: string) {
  return inLine(id, async () => {
    const t = await load(id);
    if (!t || !same(t.secret.recovery, hash(key))) return { error: "That workspace ID and recovery key don't match.", status: 404 } as Refusal;
    const owner = t.members.find((m) => m.role === "owner")!;
    const token = session(t, owner.id);
    t.audit = [...t.audit, { at: new Date().toISOString(), by: owner.name, what: "Signed in with the recovery key" }].slice(-MOST.audit);
    await save(t);
    return { token, view: viewOf(t, owner.id) };
  });
}

export async function readTeam(id: string, token: string) {
  const t = await load(id);
  const me = t ? whose(t, token) : "";
  return t && me ? viewOf(t, me) : missing;
}

export function change(id: string, token: string, op: Op) {
  return inLine(id, async () => {
    const t = await load(id);
    const me = t ? whose(t, token) : "";
    if (!t || !me) return missing;
    const actor = t.members.find((m) => m.id === me)!;
    const now = new Date().toISOString();
    if (op.op === "invite") {
      if (!can(actor.role, "invite") || (actor.role !== "owner" && (op.role === "manager" || op.member))) {
        return { error: "Your role can't send that invite.", status: 403 } as Refusal;
      }
      const target = op.member ? t.members.find((m) => m.id === op.member && !m.removed) : null;
      if (op.member && !target) return { error: "That person isn't in this workspace.", status: 400 } as Refusal;
      if (target?.role === "owner") return { error: "The owner signs in with the recovery key.", status: 400 } as Refusal;
      const invite = code();
      t.secret.invites = [...live(t.secret.invites).slice(-30), { hash: hash(invite), role: target?.role ?? op.role, member: target?.id ?? "", expiresAt: later(INVITE_DAYS) }];
      t.audit = [...t.audit, { at: now, by: actor.name, what: target ? `Made a sign-in link for ${target.name}` : `Made an invite for a ${op.role}` }].slice(-MOST.audit);
      t.updatedAt = now;
      await save(t);
      return { ...viewOf(t, me), invite };
    }
    const next = apply(t, me, op, now, () => code(9));
    if ("error" in next) return next;
    const stored: Stored = { ...next, secret: t.secret };
    if (op.op === "remove") stored.secret = { ...t.secret, sessions: t.secret.sessions.filter((s) => s.member !== op.member), invites: t.secret.invites.filter((i) => i.member !== op.member) };
    await save(stored);
    return viewOf(stored, me);
  });
}

export function signOut(id: string, token: string) {
  return inLine(id, async () => {
    const t = await load(id);
    if (!t || !whose(t, token)) return;
    t.secret.sessions = t.secret.sessions.filter((s) => s.hash !== hash(token));
    await save(t);
  });
}

export function deleteTeam(id: string, token: string) {
  return inLine(id, async () => {
    const t = await load(id);
    const me = t ? whose(t, token) : "";
    if (!t || !me) return missing;
    if (!can(t.members.find((m) => m.id === me)!.role, "delete")) return { error: "Only the owner can delete the workspace.", status: 403 } as Refusal;
    await rm(file(id), { force: true });
    return { deleted: true };
  });
}
