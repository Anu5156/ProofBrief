import { isChanged, type EditablePoint } from "./points";
import type { Saved } from "./workspace";

// Numbers about your own use, kept in this browser only.

type Task = { id: string; started: number; analysisMs: number; finished?: number };
export type Ratings = Record<string, boolean>;
const TASKS = "proofbrief.tasks";
const RATINGS = "proofbrief.ratings";

const read = <T>(key: string, empty: T): T => {
  try { return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? empty; } catch { return empty; }
};
const write = (key: string, value: unknown) => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* The numbers are only a convenience. */ }
};

export const tasks = (): Task[] => read<Task[]>(TASKS, []);
export const startTask = (id: string, started: number, analysisMs: number) => write(TASKS, [...tasks().filter((t) => t.id !== id), { id, started, analysisMs }].slice(-200));
/** The first copy of anything counts as the task being done. */
export const finishTask = (id: string, now = Date.now()) => write(TASKS, tasks().map((t) => (t.id === id && !t.finished ? { ...t, finished: now } : t)));

export const ratings = (): Ratings => read<Ratings>(RATINGS, {});
export const rate = (key: string, useful: boolean) => write(RATINGS, { ...ratings(), [key]: useful });

export const average = (list: number[]): number | null => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

export function projectNumbers(saved: Saved[]) {
  let points = 0;
  let corrected = 0;
  const readiness = saved.map((p) => {
    const state = p.state as unknown as { points: EditablePoint[]; moves?: { list: { score: number }[] } };
    points += state.points.length;
    corrected += state.points.filter((x) => x.removed || isChanged(x)).length;
    return { title: p.summary.title, first: state.moves?.list[0]?.score ?? p.summary.readiness, now: p.summary.readiness };
  });
  return { points, corrected, readiness };
}
