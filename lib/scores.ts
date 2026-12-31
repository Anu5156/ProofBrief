import { isChanged, type EditablePoint } from "./points";

// Simple counts, each with its formula. None of them says the brief is right.

export type Score = { name: string; value: number | null; how: string };

const percent = (hit: number, of: number) => (of ? Math.round((hit / of) * 100) : null);

export function scores(points: EditablePoint[], scope: { approved: number; differences: number } | null): Score[] {
  const live = points.filter((p) => !p.removed);
  const confirmed = live.filter((p) => p.status === "confirmed");
  return [
    { name: "Completeness", value: percent(live.filter((p) => p.status !== "missing").length, live.length), how: "Points the client said something about, out of all points." },
    { name: "Clarity", value: percent(confirmed.length, live.filter((p) => p.status !== "missing").length), how: "Of what was mentioned, how much is confirmed." },
    { name: "Ambiguity (lower is better)", value: percent(live.filter((p) => p.status === "unclear").length, live.length), how: "Unclear points, out of all points." },
    { name: "Evidence coverage", value: percent(confirmed.filter((p) => p.quote && !isChanged(p)).length, confirmed.length), how: "Confirmed points that rest on the client's own quoted words." },
    { name: "Scope stability", value: scope && scope.approved ? Math.max(0, 100 - Math.round((scope.differences / scope.approved) * 100)) : null, how: "100 minus the share of approved items that now differ." },
  ];
}
