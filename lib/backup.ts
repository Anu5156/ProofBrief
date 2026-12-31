import { all, parse, PREFIX, type Saved } from "./workspace";

// All projects in one file, to keep or to move to another browser. The file isn't encrypted.

type Box = Parameters<typeof all>[0];
const FORMAT = "proofbrief-backup/1";

export const backup = (box: Box, now: string): string => JSON.stringify({ format: FORMAT, at: now, projects: all(box) });

/** Adds what is in the file. A project that is here and newer is kept as it is. */
export function restore(box: Box, text: string): { added: number; kept: number; refused: number } {
  let data: { format?: unknown; projects?: unknown };
  try { data = JSON.parse(text) as typeof data; } catch { throw new Error("That file isn't a ProofBrief backup."); }
  if (data?.format !== FORMAT || !Array.isArray(data.projects) || data.projects.length > 500) throw new Error("That file isn't a ProofBrief backup.");
  const done = { added: 0, kept: 0, refused: 0 };
  const here = new Map(all(box).map((p) => [p.id, p.updatedAt]));
  for (const item of data.projects as Saved[]) {
    const saved = parse(JSON.stringify(item));
    if (!saved || saved.state.project.id !== saved.id) done.refused++;
    else if ((here.get(saved.id) ?? "") >= saved.updatedAt) done.kept++;
    else {
      box.setItem(PREFIX + saved.id, JSON.stringify(saved));
      done.added++;
    }
  }
  return done;
}
