import { useState, type FormEvent } from "react";
import type { Entry } from "@/lib/history";
import { when } from "@/lib/project";
import { compareVersions, PARTS, trackRequirement, type Content, type Version } from "@/lib/versions";
import { Dialog } from "./Dialog";
import { Entries } from "./Entries";

export type VersionProps = {
  versions: Version[];
  /** The project as it is now. */
  now: Content;
  history: Entry[];
  onSave: (note: string) => void;
  onRestore: (n: number) => void;
};

export function Versions({ versions, now, history, onSave, onRestore }: VersionProps) {
  const [note, setNote] = useState("");
  const [from, setFrom] = useState(0);
  /** 0 means the project as it is now. */
  const [to, setTo] = useState(0);
  const [tracked, setTracked] = useState("");
  const [restoring, setRestoring] = useState<Version | null>(null);

  const a = versions.find((v) => v.n === from) ?? versions[0];
  const b = versions.find((v) => v.n === to);
  const parts = a ? compareVersions(a.content, b?.content ?? now) : [];
  const between = a ? history.slice(a.upto, b ? b.upto : history.length).filter((e) => !e.quiet) : [];
  const key = tracked || now.requirements[0]?.key || "";

  function save(e: FormEvent) {
    e.preventDefault();
    onSave(note.trim() || "Saved by you");
    setNote("");
  }
  const option = (v: Version) => <option key={v.n} value={v.n}>Version {v.n}: {v.note}</option>;

  return (
    <>
      <p className="soft">A version keeps the brief, the requirements, the conversation and your criteria. Restoring one never removes decisions, approved scope or history.</p>
      <form className="row-form" onSubmit={save}>
        <label className="field-block">Name this version (optional)<input value={note} maxLength={80} onChange={(e) => setNote(e.target.value)} /></label>
        <button className="btn" type="submit">Save a version</button>
      </form>

      <ul className="records" aria-label="Saved versions">
        {[...versions].reverse().map((v) => (
          <li key={v.n} className="record" aria-label={`Version ${v.n}`}>
            <div className="card-head"><h3>Version {v.n}: {v.note}</h3><span className="tag">{v.auto ? "Saved by the app" : "Saved by you"}</span></div>
            <p className="soft">{v.by}, <time dateTime={v.at}>{when(v.at)}</time>. {v.content.requirements.length} requirements, {v.content.messages.length} {v.content.messages.length === 1 ? "message" : "messages"}.</p>
            <div className="actions"><button className="btn quiet" type="button" aria-label={`Restore version ${v.n}`} onClick={() => setRestoring(v)}>Restore</button></div>
          </li>
        ))}
      </ul>

      {a && (
        <section aria-label="Compare versions">
          <h3>Compare two versions</h3>
          <div className="names compare">
            <label>Earlier<select value={a.n} onChange={(e) => setFrom(Number(e.target.value))}>{versions.map(option)}</select></label>
            <label>Later<select value={b?.n ?? 0} onChange={(e) => setTo(Number(e.target.value))}>{versions.map(option)}<option value={0}>Now</option></select></label>
          </div>
          {!parts.length && <p role="status">Nothing differs between these two.</p>}
          {parts.map(({ part, diff }) => (
            <div key={part} className="delta">
              <h4>{PARTS[part]}</h4>
              <ul>
                {diff.added.map((x, i) => <li key={`a${i}`} className="added"><b>Added</b> <ins>{x}</ins></li>)}
                {diff.removed.map((x, i) => <li key={`r${i}`} className="removed"><b>Removed</b> <del>{x}</del></li>)}
                {diff.changed.map((x, i) => <li key={`c${i}`} className="modified"><b>Modified</b> {x.name && <span>{x.name}: </span>}<del>{x.before}</del> <ins>{x.after}</ins></li>)}
              </ul>
            </div>
          ))}
          {between.length > 0 && (
            <details>
              <summary>Who changed what between them ({between.length})</summary>
              <Entries entries={[...between].reverse()} />
            </details>
          )}
        </section>
      )}

      {now.requirements.length > 0 && versions.length > 0 && (
        <section aria-label="One requirement over time">
          <h3>Follow one requirement</h3>
          <label className="field-block">Requirement<select value={key} onChange={(e) => setTracked(e.target.value)}>{now.requirements.map((r) => <option key={r.key} value={r.key}>{r.id} {r.field}</option>)}</select></label>
          <ol className="entries">
            {trackRequirement(versions, key).map((x) => <li key={x.n}><span className="stamp">Version {x.n}, {x.by}, <time dateTime={x.at}>{when(x.at)}</time></span><span>{x.text}</span></li>)}
          </ol>
        </section>
      )}

      {restoring && (
        <Dialog title={`Restore version ${restoring.n}?`} onClose={() => setRestoring(null)}>
          <p>The brief, requirements, conversation and criteria go back to how they were on {when(restoring.at)}. What you have now is saved as a version first.</p>
          <div className="actions">
            <button className="btn" type="button" onClick={() => { onRestore(restoring.n); setRestoring(null); }}>Restore</button>
            <button className="btn quiet" type="button" onClick={() => setRestoring(null)}>Cancel</button>
          </div>
        </Dialog>
      )}
    </>
  );
}
