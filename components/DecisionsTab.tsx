import { useState, type FormEvent } from "react";
import { affected, checklist, NEXT, refusal, STATUS, type Decision, type Draft, type Status } from "@/lib/decisions";
import { inOrder, SOURCES, when, type Message } from "@/lib/project";

export type Requirement = { key: string; id: string; name: string; value: string; confirmed: boolean; messageId: string; words: string };
type Props = {
  decisions: Decision[];
  requirements: Requirement[];
  messages: Message[];
  /** Requirements with a scope change that isn't settled. */
  changed: Set<string>;
  scopeSaved: boolean;
  onCreate: (draft: Draft, replaces: string) => void;
  onMove: (id: string, to: Status, by: string, note: string) => void;
};

const EMPTY: Draft = { title: "", detail: "", keys: [], messageId: "", words: "" };
const VERB: Record<Status, string> = { proposed: "Back to proposed", awaiting: "Ask for approval", approved: "Record approval", rejected: "Record rejection", superseded: "Mark as superseded" };

export function DecisionsTab({ decisions, requirements, messages, changed, scopeSaved, onCreate, onMove }: Props) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [replaces, setReplaces] = useState("");
  const [asking, setAsking] = useState<{ id: string; to: Status } | null>(null);
  const [by, setBy] = useState("");
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState("");

  const ordered = inOrder(messages);
  const values = Object.fromEntries(requirements.map((r) => [r.key, r.value]));
  const name = (key: string) => requirements.find((r) => r.key === key)?.name ?? "A removed requirement";
  const list = checklist(decisions, requirements.filter((r) => r.confirmed), scopeSaved);
  const change = (patch: Partial<Draft>) => setDraft((d) => ({ ...(d ?? EMPTY), ...patch }));

  function tick(r: Requirement, on: boolean) {
    const keys = on ? [...draft!.keys, r.key] : draft!.keys.filter((k) => k !== r.key);
    // The first requirement ticked brings its source and a title with it, if those are still empty.
    change({ keys, ...(on && !draft!.title ? { title: `${r.name}: ${r.value || "to decide"}` } : {}), ...(on && !draft!.messageId ? { messageId: r.messageId, words: r.words } : {}) });
  }
  function save(e: FormEvent) {
    e.preventDefault();
    if (!draft?.title.trim()) return setProblem("Give the decision a title.");
    const source = ordered.find((m) => m.id === draft.messageId);
    if (source && draft.words.trim() && !source.text.includes(draft.words.trim())) return setProblem("Those words aren't in that message. Copy them exactly, or leave the box empty.");
    onCreate({ ...draft, words: source ? draft.words.trim() : "" }, replaces);
    setDraft(null);
    setReplaces("");
    setProblem("");
  }
  function start(d: Decision, to: Status) {
    setProblem("");
    setNote("");
    setBy("");
    if (to === "approved" || to === "rejected") return setAsking({ id: d.id, to });
    onMove(d.id, to, "You", "");
  }
  function confirm(e: FormEvent, d: Decision) {
    e.preventDefault();
    const why = refusal(d, { to: asking!.to, by, note, at: "", values });
    if (why) return setProblem(why);
    onMove(d.id, asking!.to, by, note);
    setAsking(null);
  }

  return (
    <div className="sheet page">
      <div className="page-head">
        <h2>Decisions</h2>
        {!draft && <button className="btn" type="button" onClick={() => { setDraft(EMPTY); setReplaces(""); setProblem(""); }}>New decision</button>}
      </div>
      <p className="soft">Only a person can approve a decision. ProofBrief and its AI reader never do. Decisions are kept: to change an approved one, replace it.</p>
      <p role="status">{(Object.keys(STATUS) as Status[]).map((s) => `${decisions.filter((d) => d.status === s).length} ${STATUS[s].toLowerCase()}`).join(", ")}.</p>

      {draft && (
        <form className="ask" onSubmit={save} aria-label="New decision">
          <h3>{replaces ? `Replace ${replaces}` : "New decision"}</h3>
          <label className="field-block">What was decided<input value={draft.title} maxLength={200} autoFocus onChange={(e) => change({ title: e.target.value })} /></label>
          <label className="field-block">Detail (optional)<textarea rows={2} value={draft.detail} maxLength={1000} onChange={(e) => change({ detail: e.target.value })} /></label>
          <fieldset className="ticks"><legend>Requirements it is about</legend>
            {requirements.map((r) => <label key={r.key} className="choice"><input type="checkbox" checked={draft.keys.includes(r.key)} onChange={(e) => tick(r, e.target.checked)} /> {r.id} {r.name}</label>)}
          </fieldset>
          <label className="field-block">Source message
            <select value={draft.messageId} onChange={(e) => change({ messageId: e.target.value, words: "" })}>
              <option value="">None, agreed somewhere else</option>
              {ordered.map((m, i) => <option key={m.id} value={m.id}>Message {i + 1}, {SOURCES[m.source].toLowerCase()}: {m.text.slice(0, 50)}</option>)}
            </select>
          </label>
          {draft.messageId && <label className="field-block">The exact words (optional)<input value={draft.words} maxLength={400} onChange={(e) => change({ words: e.target.value })} /></label>}
          <p className="error" role="alert">{problem}</p>
          <div className="actions">
            <button className="btn" type="submit">Save as proposed</button>
            <button className="btn quiet" type="button" onClick={() => { setDraft(null); setProblem(""); }}>Cancel</button>
          </div>
        </form>
      )}

      {!decisions.length && !draft && <p>No decisions yet.</p>}
      <ul className="records">
        {[...decisions].reverse().map((d) => {
          const why = affected(d, values, changed, name);
          const n = ordered.findIndex((m) => m.id === d.messageId);
          return (
            <li key={d.id} className="record" aria-label={`${d.id} ${d.title}`}>
              <div className="card-head">
                <h3>{d.id}: {d.title}</h3>
                <span className="tag" data-s={d.status}>{STATUS[d.status]}</span>
              </div>
              {d.detail && <p>{d.detail}</p>}
              {d.keys.length > 0 && <p className="soft">About: {d.keys.map(name).join(", ")}</p>}
              {d.words ? <p className="soft">Source: “{d.words}”{n >= 0 && ` (message ${n + 1})`}</p> : n >= 0 && <p className="soft">Source: message {n + 1}</p>}
              {d.status === "approved" && <p className="good">Approved by {d.approvedBy}</p>}
              {d.replaces && <p className="soft">Replaces {d.replaces}</p>}
              {d.replacedBy && <p className="soft">Replaced by {d.replacedBy}</p>}
              {why.length > 0 && <p className="warn"><strong>A scope change affects this.</strong> {why.join(" ")}</p>}
              <ol className="entries">
                {d.events.map((e, i) => <li key={i}><span className="stamp">{e.by}, <time dateTime={e.at}>{when(e.at)}</time></span><span>{STATUS[e.status]}{e.note && `. ${e.note}`}</span></li>)}
              </ol>
              {asking?.id === d.id ? (
                <form className="ask" onSubmit={(e) => confirm(e, d)}>
                  <label className="field-block">Who decided?<input value={by} maxLength={60} autoFocus placeholder="The person's name" onChange={(e) => setBy(e.target.value)} /></label>
                  <label className="field-block">When and how did they tell you?<input value={note} maxLength={300} placeholder="Phone call on 28 December" onChange={(e) => setNote(e.target.value)} /></label>
                  <p className="error" role="alert">{problem}</p>
                  <div className="actions">
                    <button className="btn" type="submit">{VERB[asking.to]}</button>
                    <button className="btn quiet" type="button" onClick={() => setAsking(null)}>Cancel</button>
                  </div>
                </form>
              ) : (
                <div className="actions">
                  {NEXT[d.status].filter((s) => s !== "superseded").map((s) => <button key={s} className="btn quiet" type="button" aria-label={`${VERB[s]} for ${d.id}`} onClick={() => start(d, s)}>{VERB[s]}</button>)}
                  {d.status === "approved" && <button className="link" type="button" aria-label={`Replace ${d.id}`} onClick={() => { setReplaces(d.id); setDraft({ title: d.title, detail: d.detail, keys: d.keys, messageId: "", words: "" }); }}>Replace with a new decision</button>}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <h3>Approval checklist</h3>
      <ul className="ticklist">
        {list.map((x, i) => <li key={i} data-done={x.done}><span aria-hidden="true">{x.done ? "☑" : "☐"}</span> <span className="sr-only">{x.done ? "Done: " : "Not done: "}</span>{x.text}</li>)}
      </ul>
    </div>
  );
}
