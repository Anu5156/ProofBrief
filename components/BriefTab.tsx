import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import { flushSync } from "react-dom";
import {
  briefText, buildBrief, CAN_ADD, move, pointsIn, SECTIONS, writeOverview,
  type BriefInput, type NewRequirement, type SectionId,
} from "@/lib/brief";
import { agreed, openQuestions, ORIGINS, TO_BE_CONFIRMED, type Deliverable, type EditablePoint, type Relabel } from "@/lib/points";
import { printAs } from "@/lib/print";
import { AddRequirement } from "./AddRequirement";
import { BriefPaper } from "./BriefPaper";
import { CopyButton } from "./CopyButton";
import { Gem } from "./Gem";
import { Labels } from "./PointDetail";
import { Value } from "./Value";

type Props = BriefInput & {
  onDownload: () => void;
  onEdit: (id: string, text: string) => void;
  onRelabel: (id: string, change: Relabel) => void;
  onQuestion: (id: string, text: string) => void;
  onRemoved: (id: string, removed: boolean) => void;
  onAdd: (r: NewRequirement) => void;
  onOverview: (text: string | null) => void;
  onOrder: (order: SectionId[]) => void;
  onDeliverables: Dispatch<SetStateAction<Deliverable[]>>;
  /** Opens the point beside the client's words. */
  onShow: (id: string) => void;
};

export function BriefTab(props: Props) {
  const { points, deliverables, overview, order, title } = props;
  const [preview, setPreview] = useState(false);
  const [sources, setSources] = useState(true);
  const [adding, setAdding] = useState<SectionId | null>(null);
  /** The point whose options are open. */
  const [openId, setOpenId] = useState("");
  /** Its "Put back" button takes the focus, because the row that had it is gone. */
  const [justRemoved, setJustRemoved] = useState("");
  const page = useRef<HTMLDivElement>(null);

  const brief = buildBrief(props);
  const live = points.filter((p) => !p.removed);
  const generated = writeOverview(live);
  const dropped = points.filter((p) => p.removed && p.quote);

  function print() {
    flushSync(() => setPreview(true));
    printAs(`${title} - project brief`);
  }

  function shift(id: SectionId, by: 1 | -1) {
    props.onOrder(move(order, id, by));
    requestAnimationFrame(() => {
      const button = page.current?.querySelector<HTMLElement>(`[data-section="${id}"] [data-move="${by}"]`);
      button?.focus({ preventScroll: true });
      button?.scrollIntoView({ block: "center" });
    });
  }

  const editLabel = (id: string, patch: Partial<Deliverable>) =>
    props.onDeliverables((all) => all.map((d) => (d.id === id ? { ...d, ...patch } : d)));

  const item = (d: Deliverable) => (
    <li key={d.id}>
      <input type="checkbox" checked={d.done} aria-label={`${d.label || "Item"} is done`} onChange={(e) => editLabel(d.id, { done: e.target.checked })} />
      <input value={d.label} maxLength={120} aria-label="Deliverable" placeholder="Describe the item" onChange={(e) => editLabel(d.id, { label: e.target.value })} />
      <span className="by">{!agreed(d) && d.label.trim() && "Our change, not agreed"}</span>
      <button className="link" type="button" aria-label={`Remove ${d.label || "item"}`} onClick={() => props.onDeliverables((all) => all.filter((x) => x.id !== d.id))}>Remove</button>
    </li>
  );

  const row = (p: EditablePoint) => {
    if (p.removed) {
      return (
        <div className="field gone" key={p.id}>
          <span>{p.field} is removed from the brief.</span>
          <button className="link" type="button" autoFocus={justRemoved === p.id} onClick={() => props.onRemoved(p.id, false)}>Put {p.field} back</button>
        </div>
      );
    }
    const open = p.status !== "confirmed";
    const options = openId === p.id;
    return (
      <div className="field" key={p.id}>
        <Gem status={p.status} size={16} />
        <label htmlFor={`brief-${p.id}`}>{p.field}</label>
        <Value id={`brief-${p.id}`} key={`${p.status}-${p.value}-${p.proposal}`} open={open} text={open ? p.proposal : p.value} onSave={(t) => props.onEdit(p.id, t)} />
        <button className="link" type="button" aria-expanded={options} aria-label={`Options for ${p.field}`} onClick={() => setOpenId(options ? "" : p.id)}>Options</button>
        <p className="origins">
          {open ? p.proposal && <span>Our suggestion, not agreed yet</span> : p.origin !== "client" && <span>{ORIGINS[p.origin]}: {p.note}</span>}
          {p.quote && (
            <button className="link" type="button" onClick={() => props.onShow(p.id)}>
              <span className="sr-only">Show the client&apos;s words for {p.field}: </span>“{p.quote.text}”
            </button>
          )}
        </p>
        {options && (
          <div className="options">
            <Labels point={p} onRelabel={(c) => props.onRelabel(p.id, c)} />
            <button className="link" type="button" onClick={() => { setOpenId(""); setJustRemoved(p.id); props.onRemoved(p.id, true); }}>Remove from the brief</button>
          </div>
        )}
      </div>
    );
  };

  function content(id: SectionId) {
    if (id === "overview") {
      return (
        <>
          <Value id="brief-overview" label="Overview" key={overview ?? generated} text={overview ?? generated} max={1500}
            onSave={(t) => props.onOverview(!t.trim() || t.trim() === generated ? null : t.trim())} />
          {overview === null
            ? <p className="soft">Written from the confirmed details. It updates when they change.</p>
            : <p className="soft">You wrote this, so it won&apos;t update by itself. <button className="link" type="button" onClick={() => props.onOverview(null)}>Use the generated overview</button></p>}
        </>
      );
    }
    if (id === "assumptions") {
      const ideas = live.filter((p) => p.status !== "confirmed" && p.proposal);
      const changed = deliverables.filter((d) => d.label.trim() && !agreed(d));
      return (
        <>
          <p className="soft">{ideas.length + changed.length ? "Our own ideas. They stay here until the client agrees." : "None. Our own ideas appear here until the client agrees."}</p>
          {ideas.map((p) => (
            <div className="field" key={p.id}>
              <Gem status={p.status} size={16} />
              <label htmlFor={`idea-${p.id}`}>{p.field}</label>
              <Value id={`idea-${p.id}`} label={`Our idea for ${p.field}`} key={p.proposal} text={p.proposal} onSave={(t) => props.onEdit(p.id, t)} />
            </div>
          ))}
          <ul className="checklist">{changed.map((d) => <li key={d.id}><span>Deliverable: {d.label}</span></li>)}</ul>
        </>
      );
    }
    if (id === "unresolved") {
      const list = openQuestions(live);
      if (!list.length) return <p className="soft">None. Every decision is confirmed.</p>;
      return list.map((p) => (
        <div className="field" key={p.id}>
          <Gem status={p.status} size={16} />
          <label htmlFor={`ask-${p.id}`}>{p.field}</label>
          <Value id={`ask-${p.id}`} label={`Question about ${p.field}`} key={p.question} open text={p.question} onSave={(t) => props.onQuestion(p.id, t)} />
        </div>
      ));
    }
    const mine = pointsIn(id, points, deliverables);
    const items = id === "deliverables" ? deliverables : [];
    const empty = !mine.length && !items.length;
    return (
      <>
        {items.length > 0 && <ul className="checklist">{items.map(item)}</ul>}
        {mine.map(row)}
        {empty && <p className="soft">{id === "outOfScope" ? "The client hasn't ruled anything out, so this section stays out of the brief." : TO_BE_CONFIRMED}</p>}
      </>
    );
  }

  return (
    <div className="sheet page" ref={page}>
      <div className="brief-tools">
        <div className="page-head">
          <h2>Project brief</h2>
          <div className="switch" role="group" aria-label="Brief view">
            <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)}>Edit</button>
            <button type="button" aria-pressed={preview} onClick={() => setPreview(true)}>Preview</button>
          </div>
        </div>
        <div className="exports">
          <CopyButton label="Copy brief" text={briefText(brief)} />
          <button className="btn quiet" type="button" onClick={print}>Save as PDF</button>
          <button className="btn quiet" type="button" onClick={props.onDownload}>Download JSON</button>
        </div>
      </div>

      {!!props.pending?.length && <p className="warn brief-tools">{props.pending.length} {props.pending.length === 1 ? "difference" : "differences"} from the approved scope: {props.pending.map((x) => x.name).join(", ")}. The brief lists them at the end. Decide about them in the Scope tab.</p>}
      {preview ? (
        <>
          <div className="brief-tools">
            <label className="choice"><input type="checkbox" checked={sources} onChange={(e) => setSources(e.target.checked)} /> Show where each detail came from</label>
            <p className="soft">To save a PDF, choose “Save as PDF” as the printer.</p>
            {dropped.length > 0 && (
              <p className="warn">You removed {dropped.length === 1 ? "something" : `${dropped.length} things`} the client wrote about: {dropped.map((p) => p.field).join(", ")}. The brief won&apos;t mention {dropped.length === 1 ? "it" : "them"}.</p>
            )}
          </div>
          <BriefPaper brief={brief} sources={sources} />
        </>
      ) : (
        <>
          <p className="soft">
            Click any text to edit it. If you type something the client didn&apos;t say, it moves to Assumptions until they agree.
          </p>
          {order.map((id, i) => (
            <section className="fields" key={id} data-section={id} aria-labelledby={`section-${id}`}>
              <div className="section-head">
                <h3 id={`section-${id}`}>{SECTIONS[id]}</h3>
                {CAN_ADD.includes(id) && <button className="link" type="button" aria-label={`Add to ${SECTIONS[id]}`} onClick={() => setAdding(id)}>Add</button>}
                <Arrow by={-1} name={SECTIONS[id]} off={i === 0} onMove={() => shift(id, -1)} />
                <Arrow by={1} name={SECTIONS[id]} off={i === order.length - 1} onMove={() => shift(id, 1)} />
              </div>
              {content(id)}
              {adding === id && <AddRequirement section={id} onCancel={() => setAdding(null)} onAdd={(r) => { setAdding(null); props.onAdd(r); }} />}
            </section>
          ))}
        </>
      )}
    </div>
  );
}

function Arrow({ by, name, off, onMove }: { by: 1 | -1; name: string; off: boolean; onMove: () => void }) {
  return (
    // Not "disabled", so the keyboard keeps its place at either end.
    <button className="arrow" type="button" data-move={by} aria-disabled={off} aria-label={`Move ${name} ${by < 0 ? "up" : "down"}`} onClick={() => !off && onMove()}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d={by < 0 ? "M8 13V3M3.500 7.500L8 3l4.500 4.500" : "M8 3v10M3.500 8.500L8 13l4.500-4.500"} /></svg>
    </button>
  );
}
