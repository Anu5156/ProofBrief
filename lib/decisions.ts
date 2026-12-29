import type { Report } from "./report";

// Decision records. Only a person can change their status: there is no code path from the AI to here.

export const STATUS = {
  proposed: "Proposed",
  awaiting: "Awaiting client approval",
  approved: "Approved",
  rejected: "Rejected",
  superseded: "Superseded",
} as const;
export type Status = keyof typeof STATUS;

export type DecisionEvent = { at: string; status: Status; by: string; note: string };
export type Decision = {
  id: string;
  title: string;
  detail: string;
  /** Requirements it is about, by key. */
  keys: string[];
  /** The message it came from, and the words in it. Empty if it was agreed elsewhere. */
  messageId: string;
  words: string;
  status: Status;
  /** Every status it has had, oldest first. Entries are only added. */
  events: DecisionEvent[];
  approvedBy: string;
  /** What those requirements said when it was approved, or sent for approval. */
  basis: Record<string, string>;
  replaces: string;
  replacedBy: string;
};
export type Draft = Pick<Decision, "title" | "detail" | "keys" | "messageId" | "words">;

/** What may follow what. "Superseded" is the end. */
export const NEXT: Record<Status, Status[]> = {
  proposed: ["awaiting", "approved", "rejected"],
  awaiting: ["approved", "rejected", "proposed"],
  approved: ["superseded"],
  rejected: ["proposed"],
  superseded: [],
};

const NOT_A_PERSON = /^\s*(?:a\.?i\.?|proofbrief|gemini|system|assistant|bot)\s*$/i;

export function create(list: Decision[], draft: Draft, at: string, replaces = ""): Decision[] {
  const title = draft.title.trim();
  if (!title) return list;
  const n = Math.max(0, ...list.map((d) => Number(d.id.slice(4)))) + 1;
  return [...list, {
    ...draft, title, detail: draft.detail.trim(), id: `DEC-${String(n).padStart(3, "0")}`, status: "proposed",
    events: [{ at, status: "proposed", by: "You", note: replaces ? `Replaces ${replaces}` : "" }], approvedBy: "", basis: {}, replaces, replacedBy: "",
  }];
}

export type Move = {
  to: Status;
  /** Who did it. To approve or reject, the name of the person who decided. */
  by: string;
  /** When and how they said so. */
  note: string;
  at: string;
  /** What each requirement says now. */
  values: Record<string, string>;
};

/** Why this move isn't allowed, or an empty string. */
export function refusal(d: Decision, m: Move): string {
  if (!NEXT[d.status].includes(m.to)) return `A ${STATUS[d.status].toLowerCase()} decision can't become ${STATUS[m.to].toLowerCase()}.`;
  if (m.to === "approved" || m.to === "rejected") {
    if (!m.by.trim() || NOT_A_PERSON.test(m.by)) return "Write the name of the person who decided. The app can't decide for anyone.";
    if (!m.note.trim()) return "Write when and how they told you.";
  }
  return "";
}

export function move(list: Decision[], id: string, m: Move): Decision[] {
  const d = list.find((x) => x.id === id);
  if (!d || refusal(d, m)) return list;
  const by = m.by.trim() || "You";
  return list.map((x) => {
    if (x.id === id) {
      return {
        ...x, status: m.to, events: [...x.events, { at: m.at, status: m.to, by, note: m.note.trim() }],
        approvedBy: m.to === "approved" ? by : x.approvedBy,
        basis: m.to === "approved" || m.to === "awaiting" ? Object.fromEntries(x.keys.map((k) => [k, m.values[k] ?? ""])) : x.basis,
      };
    }
    // The old decision holds until its replacement is approved.
    if (m.to === "approved" && x.id === d.replaces && x.status === "approved") {
      return { ...x, status: "superseded" as const, replacedBy: id, events: [...x.events, { at: m.at, status: "superseded" as const, by, note: `Replaced by ${id}` }] };
    }
    return x;
  });
}

/** Why a scope change may touch this decision. Empty if nothing does. */
export function affected(d: Decision, values: Record<string, string>, changed: Set<string>, name: (key: string) => string): string[] {
  if (d.status !== "approved" && d.status !== "awaiting") return [];
  return d.keys.flatMap((k) => {
    if (d.basis[k] !== undefined && (values[k] ?? "") !== d.basis[k]) return [`${name(k)} said “${d.basis[k] || "nothing"}”, and now says “${values[k] || "nothing"}”.`];
    return changed.has(k) ? [`${name(k)} has a scope change that isn't settled.`] : [];
  });
}

export function checklist(list: Decision[], requirements: { key: string; name: string; value: string }[], scopeSaved: boolean): { text: string; done: boolean }[] {
  const covered = new Set(list.filter((d) => d.status === "approved").flatMap((d) => d.keys));
  return [
    ...list.filter((d) => d.status !== "superseded" && d.status !== "rejected").map((d) => ({ text: `${d.id} ${d.title}${d.status === "approved" ? `, approved by ${d.approvedBy}` : `, ${STATUS[d.status].toLowerCase()}`}`, done: d.status === "approved" })),
    ...requirements.filter((r) => !covered.has(r.key)).map((r) => ({ text: `${r.name}: ${r.value}, no approval recorded`, done: false })),
    { text: scopeSaved ? "The scope is approved and saved" : "Save the approved scope (Scope tab)", done: scopeSaved },
  ];
}

export function decisionSections(list: Decision[], name: (key: string) => string, when: (at: string) => string, message: (id: string) => number): Report["sections"] {
  const count = (s: Status) => list.filter((d) => d.status === s).length;
  return [
    { title: "Summary", blocks: [{ list: (Object.keys(STATUS) as Status[]).map((s) => `${STATUS[s]}: ${count(s)}`) }] },
    ...list.map((d) => ({
      title: `${d.id}: ${d.title}`,
      blocks: [
        { list: [
          `Status: ${STATUS[d.status]}${d.status === "approved" ? `, by ${d.approvedBy}` : ""}`,
          ...(d.detail ? [`Detail: ${d.detail}`] : []),
          ...(d.keys.length ? [`Requirements: ${d.keys.map(name).join(", ")}`] : []),
          ...(d.words ? [`Source: “${d.words}”${message(d.messageId) ? ` (message ${message(d.messageId)})` : ""}`] : []),
          ...(d.replaces ? [`Replaces ${d.replaces}`] : []), ...(d.replacedBy ? [`Replaced by ${d.replacedBy}`] : []),
        ] },
        { table: { head: ["When", "Status", "By", "Note"], rows: d.events.map((e) => [when(e.at), STATUS[e.status], e.by, e.note]) } },
      ],
    })),
  ];
}
