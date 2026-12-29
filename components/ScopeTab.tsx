import { useId, useState } from "react";
import { printAs } from "@/lib/print";
import { inOrder, when, type Message } from "@/lib/project";
import {
  AREAS, changeQuestion, changeRequest, KINDS, NOTICE, reportText, scopeReport, standing, STANDINGS,
  type Answer, type Change, type Scope, type Version,
} from "@/lib/scope";
import type { Language } from "@/lib/language";
import { CopyButton } from "./CopyButton";
import { PasteBox } from "./PasteBox";
import { Simulator, type SimulatorProps } from "./Simulator";

type Props = {
  scope: Scope;
  changes: Change[];
  title: string;
  language: Language;
  messages: Message[];
  busy: boolean;
  /** What would go into version 1. */
  ready: { confirmed: string[]; open: string[] };
  onApproveScope: (note: string) => void;
  onAnswer: (c: Change, patch: Answer, text: string, who: "You" | "Client") => void;
  onVersion: () => void;
  onMessage: (text: string) => Promise<void>;
  onShow: (pointId: string) => void;
  simulator: SimulatorProps;
};
type View = "changes" | "simulator" | "versions" | "report";

export function ScopeTab(props: Props) {
  const { scope, changes, title, ready, onApproveScope } = props;
  const [view, setView] = useState<View>("changes");
  const [note, setNote] = useState("");

  const saved = scope.versions.length > 0;
  const head = (
    <div className="page-head brief-tools">
      <h2>ScopeGuard</h2>
      <div className="switch" role="group" aria-label="ScopeGuard view">
        {(saved ? [["changes", "Changes"], ["simulator", "Simulator"], ["versions", "Versions"], ["report", "Report"]] as const : [["changes", "Scope"], ["simulator", "Simulator"]] as const).map(([id, name]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{name}</button>)}
      </div>
    </div>
  );
  return (
    <div className="sheet page">
      {head}
      {view === "simulator" && <Simulator {...props.simulator} />}
      {view === "changes" && !saved && (
        <>
          <p>First save the scope that you and the client agreed on. After that, ScopeGuard compares every new message with it and shows what is different.</p>
          {ready.confirmed.length === 0 ? <p className="warn">Nothing is confirmed yet, so there is no scope to save.</p> : (
            <form className="answer" aria-label="Approve the scope" onSubmit={(e) => { e.preventDefault(); if (note.trim()) onApproveScope(note.trim()); }}>
              <p><strong>{ready.confirmed.length} confirmed {ready.confirmed.length === 1 ? "requirement goes" : "requirements go"} into version 1:</strong> {ready.confirmed.join(", ")}.</p>
              {ready.open.length > 0 && <p className="warn">{ready.open.length} {ready.open.length === 1 ? "decision is" : "decisions are"} still open: {ready.open.join(", ")}. Settle them first if you can. An answer that comes later is marked “Was still open”.</p>}
              <label htmlFor="scope-note">When and how did the client approve this scope?</label>
              <input id="scope-note" required maxLength={300} value={note} placeholder="For example: email from Asha, 29 December" onChange={(e) => setNote(e.target.value)} />
              <button className="btn" type="submit">Save the approved scope</button>
            </form>
          )}
        </>
      )}
      {view === "changes" && saved && <Changes {...props} />}
      {view === "versions" && <Versions list={scope.versions} />}
      {view === "report" && <Report {...{ scope, changes, title }} />}
    </div>
  );
}

function Changes({ scope, changes, language, messages, busy, onAnswer, onVersion, onMessage, onShow }: Props) {
  const last = scope.versions.at(-1)!;
  const of = (c: Change) => standing(c, scope.answers[c.id]);
  const approved = changes.filter((c) => of(c) === "approved").length;
  const signs = changes.filter((c) => c.mayAdd && of(c) !== "declined").length;
  const message = changeRequest(changes, scope.answers, language);
  const order = ["new", "unclear", "asked", "waiting", "approved", "declined"];
  const sorted = [...changes].sort((a, b) => order.indexOf(of(a)) - order.indexOf(of(b)));
  return (
    <>
      <PasteBox id="new-request" label="Paste a new request from the client" placeholder="For example: Can you also add a live chat?" action="Compare with the scope" busy={busy} onSend={onMessage} />
      <p className="latest" role="status">
        {changes.length === 0 ? `Everything matches version ${last.number} of the scope.` : `${changes.length} ${changes.length === 1 ? "difference" : "differences"} from version ${last.number}. ${signs ? `${signs} may add work.` : "None shows a sign of extra work."}`}
      </p>
      {changes.length > 0 && <p className="soft">{NOTICE.replace("This report", "ScopeGuard")} You and the client decide.</p>}
      {approved > 0 && <button className="btn" type="button" onClick={onVersion}>Save version {last.number + 1} with {approved} approved {approved === 1 ? "change" : "changes"}</button>}
      <ol className="changes">
        {sorted.map((c) => <ChangeCard key={c.id} c={c} answer={scope.answers[c.id] ?? {}} version={last.number} number={inOrder(messages).findIndex((m) => m.id === c.messageId) + 1} {...{ language, onAnswer, onShow }} />)}
      </ol>
      {message && (
        <section className="letter" aria-label="Change request">
          <h3>Change request for the client</h3>
          <pre className="request">{message}</pre>
          <div className="exports"><CopyButton label="Copy change request" text={message} /></div>
        </section>
      )}
    </>
  );
}

function ChangeCard({ c, answer: a, version, number, language, onAnswer, onShow }: { c: Change; answer: Answer; version: number; number: number; language: Language } & Pick<Props, "onAnswer" | "onShow">) {
  const [form, setForm] = useState<"approved" | "rejected" | "no" | null>(null);
  const [note, setNote] = useState("");
  const id = useId();
  const now = standing(c, a);
  const say = (patch: Answer, text: string, who: "You" | "Client" = "You") => { setForm(null); setNote(""); onAnswer(c, patch, text, who); };
  return (
    <li className={`change ${now}`} aria-label={`${KINDS[c.kind]}: ${c.field}`}>
      <p className="answer-head"><strong>{c.field}</strong> <span className={`outcome is-${now}`}>{STANDINGS[now]}</span></p>
      <p className="soft">{KINDS[c.kind]}. {AREAS[c.area]}.{c.by === "you" ? " Changed by you, not by a new message." : ""}</p>
      <dl className="versus">
        <div><dt>Approved scope, version {version}</dt><dd>{c.before || (c.kind === "settled" ? "Still open" : "Not in the scope")}</dd></div>
        <div><dt>Now</dt><dd>{c.after}</dd></div>
      </dl>
      {c.words && <p><button className="link" type="button" disabled={!c.point || c.point.removed} onClick={() => c.point && onShow(c.point.id)}>“{c.words}”</button> <span className="soft">message {number}</span></p>}
      {c.mayAdd && <p className="warn">May add work: {c.mayAdd}</p>}
      {(c.deliverables.length > 0 || c.dependents.length > 0) && (
        <p className="soft">May affect:{c.deliverables.length > 0 && ` deliverables (${c.deliverables.join(", ")})`}{c.deliverables.length > 0 && c.dependents.length > 0 && ";"}{c.dependents.length > 0 && ` ${[...new Set(c.dependents)].join(", ")}`}.</p>
      )}
      <p className="soft">Question: {changeQuestion(c, language)} <CopyButton small label="Copy" name={`Copy the question about ${c.field}`} text={changeQuestion(c, language)} /></p>
      <label className="effect" htmlFor={`${id}e`}>What it means for time or price, if you want to tell the client</label>
      <input id={`${id}e`} maxLength={200} value={a.effect ?? ""} placeholder="Only you fill this in" onChange={(e) => onAnswer(c, { effect: e.target.value }, "", "You")} />
      {(a.yourNote || a.clientNote) && <p className="soft">{a.yourNote && `You: ${a.yourNote}. `}{a.clientNote && `Client: ${a.clientNote}.`}</p>}
      {!form ? (
        <div className="origins" role="group" aria-label={`Decide about ${c.field}`}>
          {!a.you && c.kind !== "unclear" && <button className="btn quiet" type="button" onClick={() => say({ you: "accepted" }, "you accepted it")}>Accept</button>}
          {(!a.you || a.you === "asked") && a.client !== "rejected" && <button className="btn quiet" type="button" onClick={() => setForm("no")}>Reject</button>}
          {!a.you && <button className="btn quiet" type="button" onClick={() => say({ you: "asked" }, "you asked the client about it")}>Ask the client</button>}
          {a.you && a.you !== "rejected" && !a.client && c.kind !== "unclear" && (
            <>
              <button className="btn quiet" type="button" onClick={() => setForm("approved")}>Client approved</button>
              <button className="btn quiet" type="button" onClick={() => setForm("rejected")}>Client rejected</button>
            </>
          )}
          {a.you === "asked" && a.client === "approved" && <button className="btn quiet" type="button" onClick={() => say({ you: "accepted" }, "you accepted it")}>Accept</button>}
          {(a.you || a.client) && <button className="link" type="button" aria-label={`Start again with ${c.field}`} onClick={() => say({ you: undefined, client: undefined, yourNote: "", clientNote: "" }, "the answers were cleared")}>Start again</button>}
        </div>
      ) : (
        <form className="answer" onSubmit={(e) => {
          e.preventDefault();
          if (!note.trim()) return;
          if (form === "no") say({ you: "rejected", yourNote: note.trim() }, `you rejected it. Reason: ${note.trim()}`);
          else say({ client: form, clientNote: note.trim() }, `${form} it. ${note.trim()}`, "Client");
        }}>
          <label htmlFor={`${id}n`}>{form === "no" ? "Why isn't it part of this project?" : "When and how did the client answer?"}</label>
          <input id={`${id}n`} autoFocus required maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="actions">
            <button className="btn" type="submit">Save</button>
            <button className="btn quiet" type="button" onClick={() => setForm(null)}>Cancel</button>
          </div>
        </form>
      )}
    </li>
  );
}

function Versions({ list }: { list: Version[] }) {
  return (
    <>
      <p className="soft">Earlier versions never change.</p>
      {[...list].reverse().map((v, i) => (
        <section key={v.number} className="round" aria-label={`Version ${v.number}`}>
          <h3>Version {v.number} <span>{when(v.at)}</span></h3>
          <p>Approved: {v.note}</p>
          {v.changes.length > 0 && <ul className="lost">{v.changes.map((c) => <li key={c}>{c}</li>)}</ul>}
          <details open={i === 0}>
            <summary>Everything in version {v.number} ({v.items.length})</summary>
            <ul className="items">{v.items.map((x) => <li key={x.key}><strong>{x.field}:</strong> {x.value}{x.criteria.length > 0 && <span className="soft"> Done when: {x.criteria.join("; ")}.</span>}</li>)}</ul>
          </details>
        </section>
      ))}
    </>
  );
}

function Report({ scope, changes, title }: Pick<Props, "scope" | "changes" | "title">) {
  const r = scopeReport(scope, changes, title, when);
  return (
    <>
      <div className="exports brief-tools">
        <CopyButton label="Copy report" text={reportText(r)} />
        <button className="btn quiet" type="button" onClick={() => printAs(`${title} - scope report`)}>Save as PDF</button>
      </div>
      <article className="paper" aria-label="Scope report">
        <h1>{r.title}</h1>
        {r.sections.map((s) => <section key={s.title}><h2>{s.title}</h2><ul>{s.lines.map((l, i) => <li key={i}>{l}</li>)}</ul></section>)}
      </article>
    </>
  );
}
