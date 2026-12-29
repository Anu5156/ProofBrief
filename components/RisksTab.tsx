import { useId, useState } from "react";
import { printAs } from "@/lib/print";
import { inOrder, when, type Message } from "@/lib/project";
import { CATEGORIES, RISK_NOTICE, riskReport, SEVERITIES, STATES, type Category, type Choice, type Fix, type Listed, type Risk, type State } from "@/lib/risks";
import { reportText } from "@/lib/scope";
import { CopyButton } from "./CopyButton";

type Props = {
  list: Listed[];
  title: string;
  messages: Message[];
  onChoose: (r: Risk, to: Choice["to"], note: string) => void;
  onReopen: (r: Risk) => void;
  onFix: (f: Fix) => void;
  onShow: (pointId: string) => void;
};

const FIX = (f: Fix): string => (f.do === "ask" ? "Ask the client" : f.do === "ready" ? "It's ready now" : f.do === "review" ? "Open in the review" : `Open ${f.tab}`);

export function RisksTab(props: Props) {
  const { list, title, messages } = props;
  const [view, setView] = useState<"risks" | "report">("risks");
  const [state, setState] = useState<State>("open");
  const [kind, setKind] = useState<Category | "all">("all");
  const count = (s: State) => list.filter((x) => x.state === s).length;
  const open = list.filter((x) => x.state === "open");
  const high = open.filter((x) => x.risk.severity === "high").length;
  const kinds = (Object.keys(CATEGORIES) as Category[]).filter((c) => c === kind || list.some((x) => x.state === state && x.risk.category === c));
  const shown = list.filter((x) => x.state === state && (kind === "all" || x.risk.category === kind));
  const ordered = inOrder(messages);
  const report = riskReport(list, title, ordered, when);
  return (
    <div className="sheet page">
      <div className="page-head brief-tools">
        <h2>Risks</h2>
        <div className="switch" role="group" aria-label="Risks view">
          {([["risks", "Risks"], ["report", "Report"]] as const).map(([id, name]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{name}</button>)}
        </div>
      </div>
      {view === "risks" ? (
        <>
          <p className="latest" role="status">{open.length === 0 ? "No open risks." : `${open.length} open ${open.length === 1 ? "risk" : "risks"}. ${high ? `Start with the ${high === 1 ? "high one" : `${high} high ones`}.` : "None of them is high."}`}</p>
          <p className="soft">{RISK_NOTICE}</p>
          <div className="risk-tools">
            <div className="filters" role="group" aria-label="Show risks that are">
              {(Object.keys(STATES) as State[]).map((s) => <button key={s} type="button" aria-pressed={state === s} onClick={() => setState(s)}>{STATES[s]} <span>{count(s)}</span></button>)}
            </div>
            <label>Kind <select value={kind} onChange={(e) => setKind(e.target.value as Category | "all")}>
              <option value="all">All kinds</option>
              {kinds.map((c) => <option key={c} value={c}>{CATEGORIES[c]}</option>)}
            </select></label>
          </div>
          {shown.length === 0 ? <p>{list.length ? "Nothing here." : "We found no risks."}</p> : (
            <ol className="risk-list">{shown.map((x) => <Card key={x.risk.id} x={x} {...props} numberOf={(id) => ordered.findIndex((m) => m.id === id) + 1} />)}</ol>
          )}
        </>
      ) : (
        <>
          <div className="exports brief-tools">
            <CopyButton label="Copy report" text={reportText(report)} />
            <button className="btn quiet" type="button" onClick={() => printAs(`${title} - risk report`)}>Save as PDF</button>
          </div>
          <article className="paper" aria-label="Risk report">
            <h1>{report.title}</h1>
            {report.sections.map((s) => <section key={s.title}><h2>{s.title}</h2><ul>{s.lines.map((l, i) => <li key={i}>{l}</li>)}</ul></section>)}
          </article>
        </>
      )}
    </div>
  );
}

function Card({ x, numberOf, onChoose, onReopen, onFix, onShow }: Props & { x: Listed; numberOf: (messageId: string) => number }) {
  const { risk: r, state } = x;
  const [form, setForm] = useState<Choice["to"] | null>(null);
  const [note, setNote] = useState("");
  const id = useId();
  return (
    <li className={`risk-card ${state}`} aria-label={r.title}>
      <p className="risk-top"><strong className={`severity ${r.severity}`}>{SEVERITIES[r.severity]}</strong> <span className="soft">{CATEGORIES[r.category]}</span></p>
      <h3>{r.title}</h3>
      {x.reopened && <p className="warn">You had decided about this, but something has changed since. Please look again.</p>}
      <p>{r.why}</p>
      <dl>
        <div><dt>Evidence</dt><dd>{r.evidence.map((e, i) => (e.messageId && numberOf(e.messageId) > 0 && r.pointId && state !== "resolved"
          ? <span key={i}><button className="link" type="button" onClick={() => onShow(r.pointId)}>“{e.text}”</button> <span className="soft">message {numberOf(e.messageId)}</span></span>
          : <span key={i}>{e.messageId ? `“${e.text}”` : e.text}</span>))}</dd></div>
        <div><dt>Why {SEVERITIES[r.severity].toLowerCase()}</dt><dd>{r.because}</dd></div>
        {state !== "resolved" && <div><dt>What to do</dt><dd>{r.actions.join(" ")}</dd></div>}
        {(state === "accepted" || state === "dismissed") && <div><dt>{STATES[state]}</dt><dd>{x.note}</dd></div>}
        {state === "resolved" && <div><dt>Resolved</dt><dd>{x.how} <span className="soft">{when(x.resolvedAt)}</span></dd></div>}
      </dl>
      {state === "open" && !form && (
        <div className="origins" role="group" aria-label={`Decide about: ${r.title}`}>
          <button className="btn" type="button" onClick={() => onFix(r.fix)}>{FIX(r.fix)}</button>
          <button className="btn quiet" type="button" onClick={() => setForm("accepted")}>Accept the risk</button>
          <button className="btn quiet" type="button" onClick={() => setForm("dismissed")}>Dismiss</button>
        </div>
      )}
      {(state === "accepted" || state === "dismissed") && <button className="link" type="button" aria-label={`Open again: ${r.title}`} onClick={() => onReopen(r)}>Open it again</button>}
      {state === "open" && form && (
        <form className="answer" aria-label={form === "accepted" ? "Accept the risk" : "Dismiss the risk"} onSubmit={(e) => { e.preventDefault(); if (note.trim()) { setForm(null); setNote(""); onChoose(r, form, note.trim()); } }}>
          <label htmlFor={id}>{form === "accepted" ? "Why do you go on with this risk?" : "Why isn't this a risk here?"}</label>
          <input id={id} autoFocus required maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="actions">
            <button className="btn" type="submit">{form === "accepted" ? "Accept" : "Dismiss"}</button>
            <button className="btn quiet" type="button" onClick={() => setForm(null)}>Cancel</button>
          </div>
        </form>
      )}
    </li>
  );
}
