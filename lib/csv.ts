import { reference, type Sources } from "./documents";
import { reqId } from "./graph";
import { keyOf, levelOf } from "./points";

/** A spreadsheet runs a cell that starts like a formula, so such text is marked as plain. */
export const cell = (value: string): string => `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;

export function requirementsCsv(s: Sources): string {
  const rows = s.input.points.filter((p) => !p.removed).map((p) => [
    reqId(s.ids[keyOf(p.original)]), p.field, p.value, p.status, p.status === "confirmed" ? "" : levelOf(p), reference(p, s.input.messages), p.question,
  ]);
  // The first character tells Excel that this is UTF-8, so Hindi and Kannada show correctly.
  return `\ufeff${[["ID", "Requirement", "Detail", "Status", "Importance", "Source", "Question"], ...rows].map((r) => r.map(cell).join(",")).join("\r\n")}`;
}
