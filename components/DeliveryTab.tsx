import { useId, useState } from "react";
import {
  add, agree, approvalText, deliveryText, putBack, remove, setDone, setResult, setText, STANDING, undoText,
  type Criterion, type Delivery, type State, type Step, type Unit, type Work,
} from "@/lib/delivery";
import { CopyButton } from "./CopyButton";
import { Gem } from "./Gem";
import { Value } from "./Value";

type Props = {
  title: string;
  delivery: Delivery;
  onWork: (change: (w: Work) => Work) => void;
  onLog: (text: string, pointKey: string) => void;
  onDeliverable: (id: string, done: boolean) => void;
  onShow: (pointId: string) => void;
  /** Usual for this project type, and not in the project yet. */
  usual: string[];
  typeName: string;
  onSuggest: (name: string) => void;
};
type View = "criteria" | "tests" | "handover";
const VIEWS: [View, string][] = [["criteria", "Criteria"], ["tests", "Tests"], ["handover", "Handover"]];
const NEEDS: Record<State, string> = {
  none: "No criterion yet",
  unclear: "Not clear enough to check",
  proposed: "Waiting for the client",
  agreed: "Agreed",
};

export function DeliveryTab({ title, delivery: d, onWork, onLog, onDeliverable, onShow, usual, typeName, onSuggest }: Props) {
  const [view, setView] = useState<View>("criteria");
  const [only, setOnly] = useState<State | "all">("all");
  const met = d.conditions.filter((c) => c.met).length;
  const count = (s: State) => d.units.filter((u) => u.state === s).length;
  // A filter that has just become empty would hide everything.
  const filter = only !== "all" && count(only) === 0 ? "all" : only;
  const units = d.units.filter((u) => filter === "all" || u.state === filter);
  const tests = d.units.flatMap((u) => u.criteria.map((c) => ({ u, c })));

  return (
    <div className="sheet page delivery">
      <div className="page-head">
        <h2>Delivery</h2>
        <div className="switch" role="group" aria-label="Delivery view">
          {VIEWS.map(([id, name]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{name}</button>)}
        </div>
      </div>
      <div className="exports">
        <CopyButton label="Copy criteria for the client" text={approvalText(d)} />
        <CopyButton label="Copy delivery plan" text={deliveryText(d, title)} />
      </div>

      <section className="done" aria-labelledby="done-title">
        <h3 id="done-title">The project is done when</h3>
        <p className="soft" role="status">{met} of {d.conditions.length} conditions met</p>
        <ul>
          {d.conditions.map((c) => (
            <li key={c.text} className={c.met ? "met" : undefined}>
              <span>{c.text}<span className="sr-only">{c.met ? ", met" : ", not met"}</span></span>
              <progress max={c.of || 1} value={c.have} aria-hidden="true" />
              <span className="by">{c.have} of {c.of}</span>
            </li>
          ))}
        </ul>
      </section>

      {view === "criteria" && (
        <>
          <p className="soft">A proposed criterion is our idea. It counts only when the client agrees.</p>
          <div className="filters" role="group" aria-label="Show only">
            {([["all", "All", d.units.length], ...(["none", "unclear", "proposed", "agreed"] as const).map((s) => [s, NEEDS[s], count(s)] as const)] as const)
              .filter(([id, , n]) => id === "all" || n > 0)
              .map(([id, name, n]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setOnly(id)}>{name} <span>{n}</span></button>)}
          </div>
          {units.map((u) => <UnitCard key={u.id} unit={u} {...{ onWork, onLog, onDeliverable, onShow }} />)}
          {!d.units.length && <p className="soft">Nothing is confirmed yet, so there is nothing to check.</p>}
          {usual.length > 0 && filter === "all" && (
            <section className="fields" aria-label="Usual deliverables">
              <div className="section-head"><h3>Usual for this project type</h3></div>
              <p className="soft">Clients often expect these in a project such as “{typeName}”. Nobody has asked for them yet. If you suggest one, it becomes a question for the client.</p>
              <ul className="usual">{usual.map((x) => <li key={x}><span>{x}</span><button className="link" type="button" aria-label={`Suggest to the client: ${x}`} onClick={() => onSuggest(x)}>Suggest</button></li>)}</ul>
            </section>
          )}
          {d.open.length > 0 && filter === "all" && (
            <section className="fields" aria-labelledby="open-title">
              <div className="section-head"><h3 id="open-title">Can&apos;t be checked yet</h3></div>
              <p className="soft">These points are still open, so nobody can say when they are finished.</p>
              <ul className="checklist">
                {d.open.map((p) => (
                  <li key={p.id}><Gem status={p.status} size={16} /><span className="grow">{p.field}</span><button className="link" type="button" onClick={() => onShow(p.id)}>Settle {p.field}</button></li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {view === "tests" && (
        <>
          <p className="soft">One test for each criterion. Do the steps, then record what happened.</p>
          {!tests.length && <p className="soft">There are no criteria to test yet.</p>}
          <ol className="tests">
            {tests.map(({ u, c }) => (
              <li key={c.id}>
                <h3>{u.name}</h3>
                <p><strong>Start:</strong> {c.test.start}</p>
                <p><strong>Do:</strong> {c.test.act}</p>
                <p><strong>Expect:</strong> {c.text}</p>
                {c.unclear && <p className="warn">{c.unclear} Edit the criterion before you test it.</p>}
                <div className="labels" role="group" aria-label={`Result for ${u.name}: ${c.text}`}>
                  {([["pass", "Passed"], ["fail", "Failed"]] as const).map(([id, name]) => (
                    <button key={id} type="button" className={id} disabled={!!c.unclear} aria-pressed={c.result === id}
                      onClick={() => {
                        onWork((w) => setResult(w, c, c.result === id ? null : id));
                        onLog(c.result === id ? `Test result cleared: ${c.text}` : `Test ${name.toLowerCase()}: ${c.text}`, u.pointKey);
                      }}>{name}</button>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        </>
      )}

      {view === "handover" && (
        <>
          <Steps to="final" name="Final delivery" steps={d.final} kind="step" onWork={onWork} />
          <Steps to="handover" name="Client handover" steps={d.handover} kind="step" onWork={onWork} />
        </>
      )}
    </div>
  );
}

function UnitCard({ unit: u, onWork, onLog, onDeliverable, onShow }: { unit: Unit } & Pick<Props, "onWork" | "onLog" | "onDeliverable" | "onShow">) {
  const left = u.criteria.filter((c) => c.result !== "pass").length;
  const item = u.deliverable;
  return (
    <section className="fields unit" aria-label={u.name}>
      <div className="section-head">
        <h3>{u.name}</h3>
        <span className={`state is-${u.state}`}>{NEEDS[u.state]}</span>
      </div>
      <p className="soft">
        {u.detail && u.detail !== u.name ? `${u.detail}. ` : ""}{u.progress}.{" "}
        <button className="link" type="button" aria-label={`Show the requirement for ${u.name}`} onClick={() => onShow(u.pointId)}>Show the requirement</button>
      </p>
      {u.state === "none" && <p className="warn">Nobody can say when this is finished. Ask the client how they will judge it, then add a criterion.</p>}
      <ul className="criteria">
        {u.criteria.map((c) => <CriterionRow key={c.id} c={c} unit={u} onWork={onWork} onLog={onLog} />)}
      </ul>
      <AddLine label="Add a criterion" field={`New criterion for ${u.name}`} onAdd={(text) => onWork((w) => add(w, u.id, "criterion", text, `${Date.now()}`))} />
      {u.gone.length > 0 && (
        <button className="link add-line" type="button" onClick={() => {
          onWork((w) => putBack(w, u.gone));
          onLog("Removed criteria were put back.", u.pointKey);
        }}>Put back what I removed ({u.gone.length})</button>
      )}
      {item && (
        <label className="choice"><input type="checkbox" checked={item.done} onChange={(e) => onDeliverable(item.id, e.target.checked)} /> {u.name} is done</label>
      )}
      {item?.done && left > 0 && <p className="warn">Marked done, but {left} {left === 1 ? "criterion hasn't" : "criteria haven't"} passed yet.</p>}
      <details>
        <summary>Our tasks ({u.tasks.filter((t) => t.done).length} of {u.tasks.length})</summary>
        <Steps to={u.id} name={`Tasks for ${u.name}`} steps={u.tasks} kind="task" onWork={onWork} bare />
      </details>
    </section>
  );
}

function CriterionRow({ c, unit, onWork, onLog }: { c: Criterion; unit: Unit } & Pick<Props, "onWork" | "onLog">) {
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const id = useId();
  return (
    <li>
      <Value id={id} label={`Criterion for ${unit.name}`} key={c.text} text={c.text} onSave={(t) => {
        if (!t.trim()) return;
        onWork((w) => setText(w, c.id, t));
        onLog(`Criterion changed from “${c.text}” to “${t.trim()}”.`, unit.pointKey);
      }} />
      <p className="origins">
        <span className={`stand ${c.standing}`}>{STANDING[c.standing]}{c.note && `: ${c.note}`}</span>
        {c.result && <span>{c.result === "pass" ? "Test passed" : "Test failed"}</span>}
        {c.standing === "proposed" && !c.unclear && !asking && <button className="link" type="button" onClick={() => setAsking(true)}>The client agreed</button>}
        {c.changed && <button className="link" type="button" onClick={() => onWork((w) => undoText(w, c.id))}>Undo my change</button>}
        <button className="link" type="button" aria-label={`Remove criterion: ${c.text}`} onClick={() => {
          onWork((w) => remove(w, c.id));
          onLog(`Criterion removed: ${c.text}`, unit.pointKey);
        }}>Remove</button>
      </p>
      {c.unclear && <p className="warn">{c.unclear} Use a number, or something anyone can see.</p>}
      {asking && c.standing === "proposed" && (
        <form className="answer" onSubmit={(e) => {
          e.preventDefault();
          if (!note.trim()) return;
          onWork((w) => agree(w, c, note));
          onLog(`The client agreed to “${c.text}”. Reason: ${note.trim()}`, unit.pointKey);
          setAsking(false);
        }}>
          <label htmlFor={`${id}n`}>When and how did they agree?</label>
          <input id={`${id}n`} autoFocus required maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="actions">
            <button className="btn" type="submit">Save agreement</button>
            <button className="btn quiet" type="button" onClick={() => setAsking(false)}>Cancel</button>
          </div>
        </form>
      )}
    </li>
  );
}

function Steps({ to, name, steps, kind, bare, onWork }: { to: string; name: string; steps: Step[]; kind: "task" | "step"; bare?: boolean } & Pick<Props, "onWork">) {
  return (
    <section className={bare ? undefined : "fields"} aria-label={name}>
      {!bare && <div className="section-head"><h3>{name}</h3><span className="by">{steps.filter((s) => s.done).length} of {steps.length}</span></div>}
      <ul className="checklist">
        {steps.map((s) => (
          <li key={s.id}>
            <input type="checkbox" checked={s.done} aria-label={`${s.text} is done`} onChange={(e) => onWork((w) => setDone(w, s.id, e.target.checked))} />
            <Value id={`step-${s.id}`} label={`${name} step`} key={s.text} text={s.text} onSave={(t) => onWork((w) => setText(w, s.id, t))} />
            <span className="by">{s.fromBrief && "From the brief"}</span>
            <button className="link" type="button" aria-label={`Remove ${s.text}`} onClick={() => onWork((w) => remove(w, s.id))}>Remove</button>
          </li>
        ))}
      </ul>
      <AddLine label={kind === "task" ? "Add a task" : "Add a step"} field={`New step for ${name}`} onAdd={(text) => onWork((w) => add(w, to, kind, text, `${Date.now()}`))} />
    </section>
  );
}

function AddLine({ label, field, onAdd }: { label: string; field: string; onAdd: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  if (!open) return <button className="link add-line" type="button" aria-label={`${label}: ${field}`} onClick={() => setOpen(true)}>{label}</button>;
  return (
    <form className="answer" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { onAdd(text); setText(""); setOpen(false); } }}>
      <input autoFocus required maxLength={300} aria-label={field} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="actions">
        <button className="btn" type="submit">Add</button>
        <button className="btn quiet" type="button" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}
