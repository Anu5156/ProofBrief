import { useId } from "react";
import { compose, FORMATS, KIND_IDS, KINDS, TONES, type Facts, type Format, type Kind, type Tone } from "@/lib/compose";
import type { Language } from "@/lib/language";
import { CopyButton } from "./CopyButton";

type Edit = { from: string; subject: string; body: string };
/** Kept with the project, so a draft survives closing it. */
export type Writer = {
  kind: Kind; format: Format; tone: Tone; clientName: string; yourName: string;
  meeting: { date: string; decided: string; next: string };
  /** The user's own wording, for each kind, format and tone. */
  edits: Record<string, Edit>;
};
export const NEW_WRITER: Writer = { kind: "clarify", format: "whatsapp", tone: "friendly", clientName: "", yourName: "", meeting: { date: "", decided: "", next: "" }, edits: {} };

export function ComposeTab({ writer, facts, language, onWriter }: { writer: Writer; facts: Facts; language: Language; onWriter: (patch: Partial<Writer>) => void }) {
  const id = useId();
  const { kind, format, tone, clientName, yourName, meeting, edits } = writer;
  const draft = compose({ kind, format, tone, language, facts, clientName, yourName, meeting });
  const key = `${kind}.${format}.${tone}`;
  const written = "empty" in draft ? "" : JSON.stringify(draft);
  const edit = "empty" in draft ? undefined : edits[key];
  const shown = edit ?? ("empty" in draft ? { subject: "", body: "" } : draft);
  const stale = !!edit && edit.from !== written;

  const change = (patch: Partial<Edit>) => onWriter({ edits: { ...edits, [key]: { subject: shown.subject, body: shown.body, from: edit?.from ?? written, ...patch } } });
  const reset = () => onWriter({ edits: Object.fromEntries(Object.entries(edits).filter(([k]) => k !== key)) });
  const pressed = <T extends string>(name: string, now: T, options: Record<T, string>, set: (v: T) => void) => (
    <div className="switch" role="group" aria-label={name}>
      {(Object.keys(options) as T[]).map((v) => <button key={v} type="button" aria-pressed={now === v} onClick={() => set(v)}>{options[v]}</button>)}
    </div>
  );

  return (
    <div className="sheet page">
      <div className="page-head"><h2>Write to the client</h2></div>
      <p className="soft">Written from this project only. Nothing is sent from here: edit it, copy it, and send it yourself.</p>
      <div className="writer">
        <div className="kinds" role="group" aria-label="What to write">
          {KIND_IDS.map((k) => <button key={k} type="button" className="chip" aria-pressed={kind === k} onClick={() => onWriter({ kind: k })}>{KINDS[k].name}</button>)}
        </div>
        <section className="letter" aria-label={KINDS[kind].name}>
          <p className="soft">{KINDS[kind].about}</p>
          <div className="switches">
            {pressed("Format", format, FORMATS, (v) => onWriter({ format: v }))}
            {pressed("Tone", tone, TONES, (v) => onWriter({ tone: v }))}
          </div>
          <div className="names">
            <label htmlFor={`${id}c`}>Client&apos;s name<input id={`${id}c`} maxLength={60} value={clientName} onChange={(e) => onWriter({ clientName: e.target.value })} /></label>
            <label htmlFor={`${id}y`}>Your name<input id={`${id}y`} maxLength={60} value={yourName} onChange={(e) => onWriter({ yourName: e.target.value })} /></label>
          </div>
          {kind === "meeting" && (
            <div className="names">
              <label htmlFor={`${id}d`}>Date of the meeting<input id={`${id}d`} type="date" value={meeting.date} onChange={(e) => onWriter({ meeting: { ...meeting, date: e.target.value } })} /></label>
              <label className="wide" htmlFor={`${id}w`}>What we decided, one on each line<textarea id={`${id}w`} rows={3} maxLength={2000} value={meeting.decided} onChange={(e) => onWriter({ meeting: { ...meeting, decided: e.target.value } })} /></label>
              <label className="wide" htmlFor={`${id}n`}>Next steps, one on each line<textarea id={`${id}n`} rows={3} maxLength={2000} value={meeting.next} onChange={(e) => onWriter({ meeting: { ...meeting, next: e.target.value } })} /></label>
            </div>
          )}
          {"empty" in draft ? <p className="notice-in" role="status">{draft.empty}</p> : (
            <>
              {stale && <p className="warn">The project changed after you edited this. Press “Write it again” to use the new details.</p>}
              {format === "email" && (
                <label className="subject" htmlFor={`${id}s`}>Subject<input id={`${id}s`} maxLength={200} value={shown.subject} onChange={(e) => change({ subject: e.target.value })} /></label>
              )}
              <textarea aria-label="Message text" rows={14} value={shown.body} onChange={(e) => change({ body: e.target.value })} />
              <div className="exports">
                <CopyButton label="Copy message" text={shown.body} />
                {format === "email" && <CopyButton small label="Copy subject" text={shown.subject} />}
                {edit && <button className="btn quiet" type="button" onClick={reset}>Write it again</button>}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
