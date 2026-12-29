// One shape for every exported document, so the screen, the clipboard, Word and print all show the same thing.

export type Block = { p: string } | { list: string[] } | { checks: { text: string; done: boolean }[] } | { table: { head: string[]; rows: string[][] } };
export type Section = { title: string; blocks: Block[] };
export type Report = { title: string; project: string; projectId: string; date: string; version: string; sections: Section[] };

export function toText(r: Report): string {
  const block = (b: Block): string[] => {
    if ("p" in b) return [b.p];
    if ("list" in b) return b.list.map((x) => `- ${x}`);
    if ("checks" in b) return b.checks.map((x) => `[${x.done ? "x" : " "}] ${x.text}`);
    return [b.table.head.join(" | "), ...b.table.rows.map((row) => row.map((c) => c.replace(/\n/g, " ")).join(" | "))];
  };
  return [r.title, `Project: ${r.project} (${r.projectId})`, `Date: ${r.date}`, `Version: ${r.version}`,
    ...r.sections.flatMap((s) => ["", s.title.toUpperCase(), ...s.blocks.flatMap(block)])].join("\n");
}

/** Lines of an older report format: a title and lists. */
export const fromLines = (sections: { title: string; lines: string[] }[]): Section[] => sections.map((s) => ({ title: s.title, blocks: [{ list: s.lines }] }));
