// Saved versions of a project. Each holds what is needed to compare it, and to put the brief back.

export const MOST_VERSIONS = 20;

export type Requirement = { key: string; id: string; field: string; value: string; status: string; origin: string };
export type Content = {
  title: string;
  /** The brief, one entry for each line. */
  lines: { key: string; text: string }[];
  requirements: Requirement[];
  messages: { key: string; text: string }[];
  criteria: { key: string; text: string }[];
  scope: { key: string; text: string }[];
  decisions: { key: string; text: string }[];
};
/** `upto` is how many history entries there were, so the changes between two versions can be listed. */
export type Version<R = unknown> = { n: number; at: string; by: string; note: string; auto: boolean; upto: number; content: Content; restore: R };

/** Adds a version if something differs from the last one. When the list is full, the oldest automatic one goes first. */
export function addVersion<R>(list: Version<R>[], v: Omit<Version<R>, "n">): Version<R>[] {
  const last = list.at(-1);
  if (v.auto && last && JSON.stringify(last.content) === JSON.stringify(v.content)) return list;
  const next = [...list, { ...v, n: (last?.n ?? 0) + 1 }];
  while (next.length > MOST_VERSIONS) {
    const i = next.findIndex((x, at) => x.auto && at > 0 && at < next.length - 1);
    next.splice(i < 0 ? 1 : i, 1);
  }
  return next;
}

export type Difference = { added: string[]; removed: string[]; changed: { name: string; before: string; after: string }[] };
type Item = { key: string; name: string; text: string };

function differ(a: Item[], b: Item[]): Difference {
  const old = new Map(a.map((x) => [x.key, x]));
  const now = new Set(b.map((x) => x.key));
  const show = (x: Item) => (x.name ? `${x.name}: ${x.text}` : x.text);
  return {
    added: b.filter((x) => !old.has(x.key)).map(show),
    removed: a.filter((x) => !now.has(x.key)).map(show),
    changed: b.flatMap((x) => {
      const was = old.get(x.key);
      return was && was.text !== x.text ? [{ name: x.name, before: was.text, after: x.text }] : [];
    }),
  };
}

export const PARTS = {
  lines: "Brief", requirements: "Requirements", classifications: "Classifications", criteria: "Acceptance criteria", scope: "Approved scope", decisions: "Decisions", messages: "Conversation",
} as const;
export type Part = keyof typeof PARTS;

const plain = (list: { key: string; text: string }[]): Item[] => list.map((x) => ({ ...x, name: "" }));
const items = (c: Content): Record<Part, Item[]> => ({
  lines: plain(c.lines),
  requirements: c.requirements.map((r) => ({ key: r.key, name: `${r.id} ${r.field}`, text: r.value || "no value" })),
  classifications: c.requirements.map((r) => ({ key: r.key, name: `${r.id} ${r.field}`, text: `${r.status}${r.status === "confirmed" ? `, ${r.origin}` : ""}` })),
  criteria: plain(c.criteria),
  scope: plain(c.scope),
  decisions: plain(c.decisions),
  messages: plain(c.messages),
});

/** Only the parts that differ. */
export function compareVersions(a: Content, b: Content): { part: Part; diff: Difference }[] {
  const x = items(a);
  const y = items(b);
  return (Object.keys(PARTS) as Part[]).map((part) => ({ part, diff: differ(x[part], y[part]) })).filter(({ diff }) => diff.added.length + diff.removed.length + diff.changed.length > 0);
}

/** Every version in which one requirement changed. */
export function trackRequirement<R>(list: Version<R>[], key: string): { n: number; at: string; by: string; text: string }[] {
  let was = "";
  return list.flatMap((v) => {
    const r = v.content.requirements.find((x) => x.key === key);
    const now = r ? `${r.status}: ${r.value || "no value"}` : "not in the project";
    if (now === was || (!was && !r)) return [];
    was = now;
    return [{ n: v.n, at: v.at, by: v.by, text: now }];
  });
}
