import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Answers, ClientView, OwnerView, Response, Snapshot } from "../review";

// Review links, one JSON file each, on the server that runs the app.
// Keys and access codes are stored only as hashes. This needs a server with a disk that lasts.

const dir = () => process.env.REVIEW_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), ".data", "reviews");
export const MOST_LINKS = 500;
export const MOST_RESPONSES = 20;
export const MOST_TRIES = 10;
const DAY = 86_400_000;

type Stored = {
  keyHash: string; ownerHash: string; codeHash: string; salt: string;
  createdAt: string; expiresAt: string; openedAt: string; revoked: boolean; wrong: number;
  snapshot: Snapshot; responses: Response[];
};

const token = (bytes: number) => randomBytes(bytes).toString("base64url");
const hash = (s: string) => createHash("sha256").update(s).digest("base64");
const slow = (code: string, salt: string) => scryptSync(code, salt, 32).toString("base64");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
/** Ids are random and checked, so a request can never name another file. */
const fileOf = (id: string) => (/^[A-Za-z0-9_-]{16,32}$/.test(id) ? path.join(dir(), `${id}.json`) : "");

async function read(id: string): Promise<Stored | null> {
  const file = fileOf(id);
  if (!file) return null;
  try {
    return JSON.parse(await readFile(file, "utf8")) as Stored;
  } catch {
    return null;
  }
}

async function write(id: string, data: Stored): Promise<void> {
  const file = fileOf(id);
  const next = `${file}.${token(6)}.tmp`;
  await writeFile(next, JSON.stringify(data), { mode: 0o600 });
  await rename(next, file);
}

/** One change at a time for each link, so two answers can't overwrite each other. */
const queue = new Map<string, Promise<unknown>>();
function alone<T>(id: string, work: () => Promise<T>): Promise<T> {
  const next = (queue.get(id) ?? Promise.resolve()).then(work, work);
  queue.set(id, next.catch(() => {}));
  return next;
}

/** How long answers stay after a link runs out. The owner of the server can change it. */
const keep = () => (Number(process.env.REVIEW_RETENTION_DAYS) >= 0 && process.env.REVIEW_RETENTION_DAYS ? Number(process.env.REVIEW_RETENTION_DAYS) : 7) * DAY;

/** Links past that time are removed. */
async function tidy(now: number): Promise<number> {
  let kept = 0;
  for (const name of await readdir(/*turbopackIgnore: true*/ dir())) {
    if (!name.endsWith(".json")) continue;
    const r = await read(name.slice(0, -5));
    if (r && Date.parse(r.expiresAt) + keep() < now) await rm(path.join(/*turbopackIgnore: true*/ dir(), name), { force: true });
    else kept++;
  }
  return kept;
}

export async function createLink(snapshot: Snapshot, days: number, code: string, now = Date.now()) {
  await mkdir(dir(), { recursive: true });
  if ((await tidy(now)) >= MOST_LINKS) return null;
  const id = token(16);
  const key = token(24);
  const ownerKey = token(24);
  const salt = token(12);
  const expiresAt = new Date(now + days * DAY).toISOString();
  await write(id, {
    keyHash: hash(key), ownerHash: hash(ownerKey), codeHash: code ? slow(code, salt) : "", salt,
    createdAt: new Date(now).toISOString(), expiresAt, openedAt: "", revoked: false, wrong: 0, snapshot, responses: [],
  });
  return { id, key, ownerKey, expiresAt };
}

export type Refusal = "missing" | "gone" | "code" | "locked" | "full";

/** The client's way in: the link's key, the date, and the code if there is one. */
async function enter(id: string, key: string, code: string, now: number): Promise<Stored | Refusal> {
  const r = await read(id);
  // A wrong key looks the same as no link, so ids can't be tested.
  if (!r || !same(r.keyHash, hash(key))) return "missing";
  if (r.revoked || Date.parse(r.expiresAt) <= now) return "gone";
  if (r.wrong >= MOST_TRIES) return "locked";
  if (r.codeHash && !same(r.codeHash, slow(code, r.salt))) {
    if (code) await write(id, { ...r, wrong: r.wrong + 1 });
    return "code";
  }
  return r;
}

export const view = (id: string, key: string, code: string, now = Date.now()): Promise<ClientView | Refusal> =>
  alone(id, async () => {
    const r = await enter(id, key, code, now);
    if (typeof r === "string") return r;
    if (!r.openedAt) await write(id, { ...r, openedAt: new Date(now).toISOString() });
    return { snapshot: r.snapshot, expiresAt: r.expiresAt, responses: r.responses };
  });

export const answer = (id: string, key: string, code: string, answers: Answers, now = Date.now()): Promise<Response | Refusal> =>
  alone(id, async () => {
    const r = await enter(id, key, code, now);
    if (typeof r === "string") return r;
    if (r.responses.length >= MOST_RESPONSES) return "full";
    const response = { ...answers, at: new Date(now).toISOString() };
    await write(id, { ...r, responses: [...r.responses, response] });
    return response;
  });

export async function forOwner(id: string, ownerKey: string): Promise<OwnerView | null> {
  const r = await read(id);
  if (!r || !same(r.ownerHash, hash(ownerKey))) return null;
  return { expiresAt: r.expiresAt, openedAt: r.openedAt, locked: r.wrong >= MOST_TRIES, revoked: r.revoked, responses: r.responses };
}

/** `erase` removes the file. Otherwise the link stops working and the answers stay for the owner. */
export const close = (id: string, ownerKey: string, erase: boolean): Promise<boolean> =>
  alone(id, async () => {
    const r = await read(id);
    if (!r || !same(r.ownerHash, hash(ownerKey))) return false;
    if (erase) await rm(fileOf(id), { force: true });
    else await write(id, { ...r, revoked: true });
    return true;
  });
