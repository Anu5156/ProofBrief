import { useId, useState } from "react";
import { LEVELS } from "@/lib/engine/impact";
import { levelOf, ORIGINS, type EditablePoint, type Relabel, type Ruling } from "@/lib/points";
import { inOrder, SOURCES, when, type Message } from "@/lib/project";
import type { Quote } from "@/lib/schema";

type Rival = EditablePoint["rivals"][number];

/** A clash matters as much as the decision it is about. */
const severity = (p: EditablePoint) => LEVELS[levelOf(p)];

export function Statements({ point: p, messages, action }: { point: EditablePoint; messages: Message[]; action?: (r: Rival, i: number) => React.ReactNode }) {
  const ordered = inOrder(messages);
  return (
    <ol className="rivals">
      {p.original.rivals.map((r, i) => {
        const n = ordered.findIndex((m) => m.id === r.quote.messageId);
        const chosen = p.ruling && !p.ruling.against.includes(r.value);
        return (
          <li key={i} className={p.ruling ? (chosen ? "chosen" : "passed") : undefined}>
            <span className="soft">Message {n + 1}, {SOURCES[ordered[n]?.source ?? "other"].toLowerCase()}, {when(ordered[n]?.receivedAt ?? "")}</span>
            <blockquote>“{r.quote.text}”</blockquote>
            {action?.(r, i)}
          </li>
        );
      })}
    </ol>
  );
}

/** Both statements with their proof, and a form that records the final decision. */
export function Conflict({ point: p, messages, onDecide }: { point: EditablePoint; messages: Message[]; onDecide: (c: Relabel) => void }) {
  const [draft, setDraft] = useState<{ value: string; quote: Quote | null; against: string[]; label: string } | null>(null);
  const [origin, setOrigin] = useState<Ruling["origin"]>("reported");
  const [note, setNote] = useState("");
  const id = useId();
  const { rivals } = p.original;

  if (p.ruling) {
    return (
      <section className="conflict settled" aria-label="Final decision">
        <h4>Final decision: {p.ruling.value}</h4>
        <p className="soft">{ORIGINS[p.ruling.origin]}: {p.ruling.note}</p>
        <Statements point={p} messages={messages} />
      </section>
    );
  }
  const others = (i: number) => rivals.filter((_, n) => n !== i).map((x) => x.value);
  return (
    <section className="conflict" aria-label="Conflict">
      <h4>These statements don&apos;t fit together</h4>
      <p>{p.original.reason.split(" The client wrote ")[0]} The client doesn&apos;t say which one counts, so we don&apos;t choose.</p>
      <p className="soft">How serious: {severity(p)}</p>
      <Statements point={p} messages={messages} action={(r, i) => (
        <button className="link" type="button" aria-label={`“${r.quote.text}” is right`} onClick={() => setDraft({ value: r.value, quote: r.quote, against: others(i), label: `“${r.quote.text}” is right` })}>This one is right</button>
      )} />
      {!draft ? (
        <p className="origins">
          <button className="link" type="button" onClick={() => setDraft({ value: rivals.map((x) => x.value).join("; "), quote: null, against: [], label: "Both are right" })}>Both are right</button>
          <button className="link" type="button" onClick={() => setDraft({ value: "", quote: null, against: rivals.map((x) => x.value), label: "Something else was decided" })}>Something else was decided</button>
        </p>
      ) : (
        <form key={draft.label} className="answer" onSubmit={(e) => {
          e.preventDefault();
          if (!draft.value.trim() || !note.trim()) return;
          onDecide({ to: "ruled", quote: draft.quote, ruling: { value: draft.value, note, origin, against: draft.against } });
        }}>
          <p><strong>{draft.label}</strong></p>
          <label htmlFor={`${id}v`}>Final decision</label>
          <input id={`${id}v`} autoFocus required maxLength={300} value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })} />
          <fieldset>
            <legend>How do you know?</legend>
            <label className="choice"><input type="radio" name={`${id}o`} checked={origin === "reported"} onChange={() => setOrigin("reported")} /> The client told me</label>
            <label className="choice"><input type="radio" name={`${id}o`} checked={origin === "judged"} onChange={() => setOrigin("judged")} /> The messages already settle it</label>
          </fieldset>
          <label htmlFor={`${id}n`}>{origin === "reported" ? "Who decided, when and how?" : "Which words settle it, and why?"}</label>
          <input id={`${id}n`} required maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="actions">
            <button className="btn" type="submit">Record the decision</button>
            <button className="btn ghost quiet" type="button" onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  );
}
