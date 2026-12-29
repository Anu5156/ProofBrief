import { useId, useState } from "react";
import { isLeftOut } from "@/lib/brief";
import type { Language } from "@/lib/language";
import { reqId, type Ids } from "@/lib/graph";
import { keyOf, type EditablePoint } from "@/lib/points";
import { when } from "@/lib/project";
import { addedKey, longDate, outdated, proposal, readPages, REQUEST_STATES, rowText, withOp, type CriterionLine, type Op, type Request, type Simulation } from "@/lib/simulate";
import { CopyButton } from "./CopyButton";

export type SimulatorProps = {
  points: EditablePoint[];
  ids: Ids;
  language: Language;
  ops: Op[];
  effect: string;
  simulation: Simulation | null;
  requests: Request[];
  onOps: (ops: Op[]) => void;
  onEffect: (text: string) => void;
  onDiscard: () => void;
  onConvert: () => void;
  onRequest: (id: string, status: Request["status"], note: string) => void;
  /** Puts an approved request into the project. */
  onApply: (id: string) => void;
};

const WHAT = {
  feature: "We add a feature", deliverable: "We add a deliverable", remove: "We take something out", pages: "We change the pages", deadline: "We move the deadline", change: "We change another requirement",
} as const;
type What = keyof typeof WHAT;
/** Every project needs these, so they can change but not go. */
const STAYS = ["project", "deadline", "budget", "done", "approval"];

export function Simulator(props: SimulatorProps) {
  const { points, ids, language, ops, effect, simulation: s, requests, onOps, onEffect, onDiscard, onConvert, onRequest, onApply } = props;
  const id = useId();
  const vague = s?.rows.filter((r) => r.unclear) ?? [];
  const name = (key: string) => (ids[key] ? `${reqId(ids[key])} ` : "");
  return (
    <>
      <p>Try a change before you ask for it. This is a copy, so your project, your scope and your brief stay as they are.</p>
      <Form points={points} ops={ops} onAdd={(op) => onOps(withOp(ops, op))} />

      {s && s.rows.length > 0 && (
        <div className="sim" role="region" aria-label="Simulation">
          <p className="sim-flag"><strong>Simulation.</strong> Nothing in your project has changed. It shows what would happen if the client agreed in writing.</p>

          <ul className="sim-rows">
            {s.rows.map((r) => (
              <li key={r.key} className="change">
                <p className="answer-head"><strong>{name(r.key)}{r.name}</strong>
                  <button className="link" type="button" aria-label={`Remove from the simulation: ${r.name}`} onClick={() => onOps(ops.filter((o) => addedKey(o) !== r.key))}>Remove</button></p>
                <dl className="versus">
                  <div><dt>Before</dt><dd>{r.isNew ? "Not in the project" : r.before}</dd></div>
                  <div><dt>After</dt><dd>{r.gone ? "Taken out" : r.after}</dd></div>
                </dl>
                {r.unclear && <p className="warn"><strong>Not clear yet.</strong> {r.unclear}</p>}
                {r.mayAdd && <p className="warn">May add work: {r.mayAdd}</p>}
              </li>
            ))}
          </ul>

          <section className="fields" aria-label="Before and after">
            <div className="section-head"><h3>Before and after</h3></div>
            <table className="sim-table"><thead><tr><th /><th>Before</th><th>After</th></tr></thead>
              <tbody>{s.numbers.map((n) => <tr key={n.name} className={n.before !== n.after ? "moved-row" : ""}><td>{n.name}</td><td>{n.before}</td><td>{n.after}</td></tr>)}</tbody></table>
            <p className="soft">The numbers in bold would change. ProofBrief can&apos;t say how many days or how much money a change costs.</p>
            <Lines name="New risks" list={s.risks.added} />
            <Lines name="Risks that would go away" list={s.risks.gone} />
          </section>

          <section className="fields" aria-label="Affected requirements">
            <div className="section-head"><h3>Affected requirements ({s.affected.length})</h3></div>
            {s.affected.length === 0 ? <p>None that we know of.</p> : <ul className="sim-list">{s.affected.map((a) => <li key={a.key}><strong>{name(a.key)}{a.name}</strong> <span className="soft">{a.why}</span></li>)}</ul>}
          </section>

          <section className="fields" aria-label="Affected dependencies">
            <div className="section-head"><h3>Affected dependencies</h3></div>
            {Object.values(s.links).every((x) => x.length === 0) && <p>No link changes.</p>}
            <Lines name="New links" list={s.links.added} />
            <Lines name="Links that would go away" list={s.links.gone} />
            <Lines name="Would be blocked" list={s.links.blocked} />
            <Lines name="No longer blocked" list={s.links.freed} />
            <Lines name="You would need this first" list={s.links.ready} />
          </section>

          <section className="fields" aria-label="Affected acceptance criteria">
            <div className="section-head"><h3>Affected acceptance criteria</h3></div>
            {Object.values(s.criteria).every((x) => x.length === 0) && <p>None.</p>}
            <Lines name="New, not agreed yet" list={s.criteria.added.map(criterion)} />
            <Lines name="Would go away" list={s.criteria.gone.map(criterion)} />
            <Lines name="Check these again" list={s.criteria.again.map(criterion)} />
          </section>

          <section className="fields" aria-label="Affected scope items">
            <div className="section-head"><h3>Affected scope items</h3></div>
            {!s.scope ? <p>You haven&apos;t saved an approved scope yet, so there is nothing to compare with.</p>
              : <><p className="soft">Compared with version {s.scope.version}, which stays as it is.</p><ul className="sim-list">{s.scope.items.map((i) => <li key={i.name + i.what}><strong>{i.what}:</strong> {i.name}, “{i.value}”</li>)}</ul></>}
          </section>

          <section className="letter" aria-label="Proposed change">
            <h3>Questions and summary for the client</h3>
            <label htmlFor={`${id}e`}>What it means for time or price, if you want to say it</label>
            <input id={`${id}e`} className="sim-effect" maxLength={200} value={effect} placeholder="Only you fill this in" onChange={(e) => onEffect(e.target.value)} />
            <pre className="request">{proposal(s, effect, language)}</pre>
            {vague.length > 0 && <p className="warn">Make {vague.map((r) => r.name).join(", ")} clear first. Then you can turn this into a change request.</p>}
            <div className="origins sim-actions">
              <button className="btn" type="button" disabled={vague.length > 0} onClick={onConvert}>Turn into a change request</button>
              <CopyButton label="Copy summary" text={proposal(s, effect, language)} />
              <button className="btn quiet" type="button" onClick={onDiscard}>Discard</button>
            </div>
          </section>
        </div>
      )}

      {requests.length > 0 && (
        <section className="fields" aria-label="Change requests">
          <div className="section-head"><h3>Change requests</h3></div>
          <ol className="changes">{[...requests].reverse().map((r) => <Card key={r.id} r={r} stale={r.appliedAt ? [] : outdated(r, points)} onRequest={onRequest} onApply={onApply} />)}</ol>
        </section>
      )}
    </>
  );
}

const criterion = (c: CriterionLine) => `${c.name}: ${c.text} (${c.agreed ? "agreed" : "proposed"})`;
function Lines({ name, list }: { name: string; list: string[] }) {
  return list.length ? <div className="sim-group"><h4>{name}</h4><ul>{[...new Set(list)].map((x) => <li key={x}>{x}</li>)}</ul></div> : null;
}

function Form({ points, ops, onAdd }: { points: EditablePoint[]; ops: Op[]; onAdd: (op: Op) => void }) {
  const live = points.filter((p) => !p.removed && !isLeftOut(p));
  const pages = live.filter((p) => p.decision === "pages");
  const deadline = live.find((p) => p.decision === "deadline");
  const can = (Object.keys(WHAT) as What[]).filter((w) => (w === "pages" ? pages.length : w === "deadline" ? deadline : true));
  const [what, setWhat] = useState<What>("feature");
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const id = useId();
  const list = what === "pages" ? pages : what === "remove" ? live.filter((p) => !STAYS.includes(p.decision)) : what === "change" ? live.filter((p) => !["pages", "deadline"].includes(p.decision)) : [];
  const chosen = list.find((p) => keyOf(p.original) === key) ?? list[0];
  const start = (w: What) => { setWhat(w); setKey(""); setError(""); setValue(w === "pages" ? pages[0].deliverables.join(", ") || pages[0].value : ""); };
  const submit = () => {
    const text = value.trim();
    const target = chosen ? keyOf(chosen.original) : "";
    const op = `${Date.now()}`;
    const go = (x: Op) => { onAdd(x); setValue(""); setError(""); };
    if (what === "remove") return target ? go({ id: op, do: "remove", key: target }) : undefined;
    if (!text) return setError("Write what would change.");
    if (what === "feature" || what === "deliverable") {
      const kind = what === "feature" ? "features" : "deliverables";
      if ([...live.map((p) => p.value || p.field), ...ops.flatMap((o) => (o.do === "add" ? [o.value] : []))].some((x) => x.trim().toLowerCase() === text.toLowerCase())) return setError("The project already has this.");
      return go({ id: op, do: "add", what: kind, value: text });
    }
    if (what === "deadline") {
      const date = longDate(text);
      return date && deadline ? go({ id: op, do: "change", key: keyOf(deadline.original), value: date }) : setError("Pick a date.");
    }
    if (!chosen) return;
    const next = what === "pages" ? readPages(text, chosen.deliverables) : { value: text, items: undefined };
    if (!next) return setError("Write the page names, or a number.");
    if (next.value.toLowerCase() === (chosen.status === "confirmed" ? chosen.value : "").toLowerCase()) return setError("This is the same as now.");
    go({ id: op, do: "change", key: target, value: next.value, ...(next.items ? { items: next.items } : {}) });
  };
  return (
    <form className="answer" aria-label="What if" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <label htmlFor={`${id}w`}>What if…</label>
      <select id={`${id}w`} value={what} onChange={(e) => start(e.target.value as What)}>{can.map((w) => <option key={w} value={w}>{WHAT[w]}</option>)}</select>
      {list.length > 0 && (what !== "pages" || list.length > 1) && (
        <>
          <label htmlFor={`${id}k`}>Which requirement?</label>
          <select id={`${id}k`} value={chosen ? keyOf(chosen.original) : ""} onChange={(e) => setKey(e.target.value)}>{list.map((p) => <option key={p.id} value={keyOf(p.original)}>{p.field}{p.status === "confirmed" ? `: ${p.value}`.slice(0, 70) : " (still open)"}</option>)}</select>
        </>
      )}
      {what !== "remove" && (
        <>
          <label htmlFor={`${id}v`}>{{ feature: "What should people be able to do?", deliverable: "What would you hand over?", pages: "Page names with commas, or only a number", deadline: "New date", change: "What would it say?", remove: "" }[what]}</label>
          <input id={`${id}v`} type={what === "deadline" ? "date" : "text"} maxLength={300} value={value} placeholder={{ feature: "For example: See a photo gallery", deliverable: "For example: Business cards", pages: "For example: Home, Menu, Gallery", deadline: "", change: "", remove: "" }[what]} onChange={(e) => setValue(e.target.value)} />
        </>
      )}
      <p className="error" role="alert">{error}</p>
      <button className="btn" type="submit">{ops.length ? "Add to the simulation" : "Simulate"}</button>
    </form>
  );
}

function Card({ r, stale, onRequest, onApply }: { r: Request; stale: string[] } & Pick<SimulatorProps, "onRequest" | "onApply">) {
  const [form, setForm] = useState<"approved" | "rejected" | null>(null);
  const [note, setNote] = useState("");
  const id = useId();
  return (
    <li className="change" aria-label={`Change request ${r.id}`}>
      <p className="answer-head"><strong>{r.id}</strong> <span className={`outcome ${r.status === "approved" ? "is-approved" : r.status === "rejected" ? "is-declined" : "is-waiting"}`}>{r.appliedAt ? "In the project" : REQUEST_STATES[r.status]}</span></p>
      <ul>{r.rows.map((x) => <li key={x.key}>{rowText(x)}</li>)}</ul>
      <p className="soft">Written {when(r.at)}.{r.affected.length > 0 && ` May affect ${[...new Set(r.affected)].join(", ")}.`}{r.effect && ` Your note: ${r.effect}.`}{r.note && ` Client: ${r.note}.`}</p>
      {stale.length > 0 && r.status !== "rejected" && <p className="warn">{stale.join(", ")} {stale.length === 1 ? "has" : "have"} changed since you wrote this. Simulate it again.</p>}
      {!form ? (
        <div className="origins" role="group" aria-label={`Decide about ${r.id}`}>
          {(r.status === "draft" || r.status === "sent") && <CopyButton label="Copy message" text={r.message} />}
          {r.status === "draft" && <button className="btn quiet" type="button" onClick={() => onRequest(r.id, "sent", "")}>I sent it</button>}
          {r.status === "sent" && <><button className="btn quiet" type="button" onClick={() => setForm("approved")}>Client approved</button><button className="btn quiet" type="button" onClick={() => setForm("rejected")}>Client rejected</button></>}
          {r.status === "approved" && !r.appliedAt && <button className="btn" type="button" disabled={stale.length > 0} onClick={() => onApply(r.id)}>Put it in the project</button>}
        </div>
      ) : (
        <form className="answer" onSubmit={(e) => { e.preventDefault(); if (note.trim()) { onRequest(r.id, form, note.trim()); setForm(null); setNote(""); } }}>
          <label htmlFor={id}>When and how did the client answer?</label>
          <input id={id} autoFocus required maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="actions"><button className="btn" type="submit">Save</button><button className="btn quiet" type="button" onClick={() => setForm(null)}>Cancel</button></div>
        </form>
      )}
    </li>
  );
}
