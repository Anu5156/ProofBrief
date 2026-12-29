import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { logError } from "./http";

// Daily counts for the insights page: numbers only, never text.

export type Counts = Record<string, number>;
export type Metrics = Record<string, Counts>;
const dir = () => process.env.METRICS_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), ".data");
const file = (name: string) => path.join(/*turbopackIgnore: true*/ dir(), name);
export const KEEP_DAYS = 90;
const MOST_FEEDBACK = 500;

export async function readJson<T>(name: string, empty: T): Promise<T> {
  try {
    return JSON.parse(await readFile(file(name), "utf8")) as T;
  } catch {
    return empty;
  }
}

let line: Promise<unknown> = Promise.resolve();
/** One write at a time, so two requests can't lose each other's numbers. */
function update<T>(name: string, empty: T, change: (now: T) => T): Promise<void> {
  const next = line.then(async () => {
    await mkdir(dir(), { recursive: true });
    const temp = file(`${name}.${process.pid}`);
    await writeFile(temp, JSON.stringify(change(await readJson(name, empty))), { mode: 0o600 });
    await rename(temp, file(name));
  });
  line = next.catch(() => {});
  return next;
}

/** A server without a disk still answers requests. It just keeps no counts. */
export const count = (add: Counts, day = new Date().toISOString().slice(0, 10)): Promise<void> =>
  update<Metrics>("metrics.json", {}, (all) => {
    const today = { ...all[day] };
    for (const [key, n] of Object.entries(add)) today[key] = (today[key] ?? 0) + n;
    return Object.fromEntries(Object.entries({ ...all, [day]: today }).sort().slice(-KEEP_DAYS));
  }).catch((e) => logError("Counting", e));

export type Feedback = { at: string; rating: number; text: string };
export const addFeedback = (f: Feedback): Promise<void> => update<Feedback[]>("feedback.json", [], (all) => [...all, f].slice(-MOST_FEEDBACK));
export const readMetrics = () => readJson<Metrics>("metrics.json", {});
export const readFeedback = () => readJson<Feedback[]>("feedback.json", []);
