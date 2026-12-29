import { useId, useMemo, useRef, useState } from "react";
import { IMPACTS, KINDS, type Dependencies, type Edge, type Edits, type Kind, type Node } from "@/lib/dependencies";
import { reqId, type Ids } from "@/lib/graph";
import { Gem } from "./Gem";
import { NAMES } from "./names";

export type DependencyProps = {
  dependencies: Dependencies;
  ids: Ids;
  removed: string[];
  onAdd: (link: Edits["added"][number]) => void;
  onRemove: (e: Edge) => void;
  onPutBack: (id: string) => void;
  onReady: (id: string, ready: boolean) => void;
  /** Puts the first open decisions into the next message. */
  onAsk: (keys: string[]) => void;
  onShow: (pointId: string) => void;
};

export function DependencyView(props: DependencyProps) {
  const { dependencies: d, ids, onAsk, onRemove, onReady } = props;
  const by = useMemo(() => new Map(d.nodes.map((n) => [n.key, n])), [d]);
  const [key, setKey] = useState(d.order[0]?.key ?? d.nodes[0]?.key ?? "");
  const node = by.get(key) ?? d.nodes[0];
  const name = (k: string) => `${reqId(ids[k])} ${by.get(k)?.point.field ?? ""}`;
  const blocked = d.nodes.filter((n) => n.blockedBy.length);
  const blocking = d.order.filter((s) => s.unblocks.length);
  const needs = d.nodes.flatMap((n) => n.needs);
  if (!node) return <p>There are no requirements yet.</p>;
  return (
    <>
      <p className="latest" role="status">
        {blocked.length === 0 ? "Nothing is blocked." : `${blocked.length} ${blocked.length === 1 ? "requirement waits" : "requirements wait"} for ${blocking.length} open ${blocking.length === 1 ? "decision" : "decisions"}.`}
        {d.circles.length > 0 && ` ${d.circles.length} ${d.circles.length === 1 ? "circle" : "circles"} found.`}
      </p>
      <p className="soft">These links show what usually depends on what in a project like this. Change any that don&apos;t fit.</p>

      {d.circles.map((c) => (
        <section key={c.join()} className="conflict" aria-label="Circle">
          <h3>These wait for each other</h3>
          <p>{[...c, c[0]].map(name).join(" → ")}. Nobody can start. Remove one of these links:</p>
          <p className="origins">{c.map((from, i) => {
            const e = d.edges.find((x) => x.from === from && x.to === c[(i + 1) % c.length]);
            return e && <button key={e.id} className="link" type="button" onClick={() => onRemove(e)}>{by.get(e.from)!.point.field} needs {by.get(e.to)!.point.field}</button>;
          })}</p>
        </section>
      ))}

      {d.order.length > 0 && (
        <section className="fields" aria-label="Settle these first">
          <div className="section-head"><h3>Settle these first</h3></div>
          <ol className="sequence">
            {d.order.map((s, i) => (
              <li key={s.key}>
                <span className="place" aria-hidden="true">{i + 1}</span>
                <span className="grow">
                  <button className="link" type="button" onClick={() => setKey(s.key)}>{name(s.key)}</button>
                  {s.unblocks.length > 0 && <strong className="holds"> Holds up {s.unblocks.map((k) => by.get(k)!.point.field).join(", ")}</strong>}
                  <span className="soft">{s.why}</span>
                </span>
              </li>
            ))}
          </ol>
          <button className="btn" type="button" onClick={() => onAsk(d.order.slice(0, 5).map((s) => s.key))}>Ask the client the first {Math.min(5, d.order.length)}</button>
        </section>
      )}

      {needs.length > 0 && (
        <section className="fields" aria-label="Have these ready">
          <div className="section-head"><h3>Have these ready before you start</h3></div>
          {needs.map((x) => <label key={x.id} className="choice"><input type="checkbox" checked={x.ready} onChange={(e) => onReady(x.id, e.target.checked)} /> <span>{x.text} <span className="soft">{KINDS[x.kind]}</span></span></label>)}
        </section>
      )}

      <section className="fields" aria-label="Dependency graph">
        <div className="section-head"><h3>What depends on what</h3></div>
        <p className="soft">Left comes before right. Pick one: blue shows what it needs, orange shows what a change can reach. On a dotted line the work can go ahead, but may change later.</p>
        <Picture d={d} ids={ids} chosen={node} onSelect={setKey} />
      </section>
      <Details {...props} node={node} by={by} name={name} onSelect={setKey} />
    </>
  );
}

const BOX = { w: 168, h: 52, across: 200, down: 64 };

function Picture({ d, ids, chosen, onSelect }: { d: Dependencies; ids: Ids; chosen: Node; onSelect: (key: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const plan = useMemo(() => {
    const columns: Node[][] = [];
    for (const n of d.nodes) (columns[n.column] ??= []).push(n);
    const used = columns.filter(Boolean);
    const high = Math.max(...used.map((c) => c.length));
    const at = new Map<string, { x: number; y: number }>();
    // Each column is centred, so the lines stay short.
    used.forEach((c, i) => c.forEach((n, j) => at.set(n.key, { x: i * BOX.across, y: ((high - c.length) / 2 + j) * BOX.down })));
    return { at, nodes: used.flat(), width: used.length * BOX.across - (BOX.across - BOX.w), height: high * BOX.down - (BOX.down - BOX.h) };
  }, [d]);
  const side = (k: string) => (k === chosen.key ? "self" : chosen.allUp.has(k) ? "up" : chosen.allDown.has(k) ? "down" : "off");
  return (
    <div className="graph" ref={box} role="group" aria-label="Dependencies between requirements">
      <div style={{ width: plan.width, height: plan.height }}>
        <svg width={plan.width} height={plan.height} aria-hidden="true">
          {d.edges.map((e) => {
            const [a, b] = [plan.at.get(e.to)!, plan.at.get(e.from)!];
            const on = (k: string, set: Map<string, number>) => k === chosen.key || set.has(k);
            const mark = on(e.from, chosen.allUp) && on(e.to, chosen.allUp) ? "up" : on(e.from, chosen.allDown) && on(e.to, chosen.allDown) ? "down" : "";
            const [x1, y1, x2, y2] = [a.x + BOX.w, a.y + BOX.h / 2, b.x, b.y + BOX.h / 2];
            const bend = Math.max(26, Math.abs(x2 - x1) / 2);
            return <path key={e.id} className={`${mark} ${e.blocks ? "" : "loose"}`} d={`M${x1} ${y1} C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`} />;
          })}
        </svg>
        {plan.nodes.map((n, i) => {
          const { x, y } = plan.at.get(n.key)!;
          return (
            <button key={n.key} type="button" className={`node dep ${n.point.status} ${side(n.key)}`} style={{ left: x, top: y, width: BOX.w, height: BOX.h }}
              aria-pressed={n === chosen} tabIndex={n === chosen ? 0 : -1} onClick={() => onSelect(n.key)}
              aria-label={`${reqId(ids[n.key])}, ${n.point.field}, ${NAMES[n.point.status]}${n.blockedBy.length ? ", blocked" : ""}, ${IMPACTS[n.impact]}`}
              onKeyDown={(e) => {
                const to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: plan.nodes.length - 1 }[e.key];
                if (to === undefined) return;
                e.preventDefault();
                if (!plan.nodes[to]) return;
                onSelect(plan.nodes[to].key);
                box.current?.querySelectorAll<HTMLElement>(".node.dep")[to]?.focus();
              }}>
              <Gem status={n.point.status} size={14} />
              <span><strong>{reqId(ids[n.key])}{n.blockedBy.length > 0 && <em>Blocked</em>}</strong>{n.point.field}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Details({ node: n, by, name, dependencies: d, removed, onAdd, onRemove, onPutBack, onSelect, onShow }: DependencyProps & { node: Node; by: Map<string, Node>; name: (k: string) => string; onSelect: (key: string) => void }) {
  const far = (all: Map<string, number>) => [...all].filter(([, steps]) => steps > 1).map(([k]) => k);
  const links = (list: Edge[], end: "from" | "to") => (
    <ul className="links">
      {list.map((e) => (
        <li key={e.id}>
          <span className="grow"><button className="link" type="button" onClick={() => onSelect(e[end])}>{name(e[end])}</button> <span className="soft">{KINDS[e.kind]}{e.blocks ? "" : ", may change"}{e.by === "you" ? ", added by you" : ""}. {e.why}</span></span>
          <button className="link" type="button" aria-label={`Remove the link: ${by.get(e.from)!.point.field} needs ${by.get(e.to)!.point.field}`} onClick={() => onRemove(e)}>Remove</button>
        </li>
      ))}
    </ul>
  );
  const others = (keys: string[]) => keys.length > 0 && <p className="soft">Further away: {keys.map((k) => by.get(k)!.point.field).join(", ")}.</p>;
  const back = removed.filter((id) => id.split(">").every((k) => by.has(k)));
  return (
    <section className="inspector" aria-label="Dependency details">
      <div className="section-head">
        <h3>{name(n.key)}</h3>
        <button className="link" type="button" onClick={() => onShow(n.point.id)}>Open in the review</button>
      </div>
      <p><strong className={`impact ${n.impact}`}>{IMPACTS[n.impact]}.</strong>{" "}
        {n.allDown.size > 0
          ? `If this changes, ${n.allDown.size} of ${d.nodes.length - 1} other requirements may change${n.allDown.size > n.down.length ? `: ${n.down.length} directly and ${n.allDown.size - n.down.length} further away` : ""}.`
          : "If this changes, no other requirement has to."}
        {n.deliverables.length > 0 && ` Check these deliverables: ${n.deliverables.join(", ")}.`}{n.criteria > 0 && ` Acceptance criteria to check again: ${n.criteria}.`}
      </p>
      {n.blockedBy.length > 0 && <p className="warn"><strong>Blocked.</strong> Settle {n.blockedBy.map((k) => by.get(k)!.point.field).join(", ")} first.</p>}
      {n.needs.some((x) => !x.ready) && <p className="warn"><strong>Not ready yet:</strong> {n.needs.filter((x) => !x.ready).map((x) => x.text).join(", ")}.</p>}
      <h4>It depends on</h4>
      {n.up.length ? links(n.up, "to") : <p className="soft">Nothing. It can be settled now.</p>}
      {others(far(n.allUp))}
      <h4>These depend on it</h4>
      {n.down.length ? links(n.down, "from") : <p className="soft">Nothing.</p>}
      {others(far(n.allDown))}
      <AddLink key={n.key} node={n} nodes={d.nodes} name={name} onAdd={onAdd} />
      {back.length > 0 && (
        <details>
          <summary>Links you removed ({back.length})</summary>
          <ul className="links">{back.map((id) => { const [from, to] = id.split(">"); return <li key={id}><span className="grow">{by.get(from)!.point.field} needs {by.get(to)!.point.field}</span><button className="link" type="button" onClick={() => onPutBack(id)}>Put back</button></li>; })}</ul>
        </details>
      )}
    </section>
  );
}

function AddLink({ node, nodes, name, onAdd }: { node: Node; nodes: Node[]; name: (k: string) => string; onAdd: DependencyProps["onAdd"] }) {
  const free = nodes.filter((x) => x.key !== node.key && !node.up.some((e) => e.to === x.key));
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState(free[0]?.key ?? "");
  const [kind, setKind] = useState<Kind>("technical");
  const [why, setWhy] = useState("");
  const id = useId();
  if (!free.length) return null;
  if (!open) return <button className="link add-line" type="button" onClick={() => setOpen(true)}>Add something it depends on</button>;
  return (
    <form className="answer" aria-label="New dependency" onSubmit={(e) => {
      e.preventDefault();
      if (!why.trim()) return;
      onAdd({ from: node.key, to, kind, why: why.trim() });
      setOpen(false);
      setWhy("");
    }}>
      <label htmlFor={`${id}t`}>{node.point.field} depends on</label>
      <select id={`${id}t`} autoFocus value={to} onChange={(e) => setTo(e.target.value)}>{free.map((x) => <option key={x.key} value={x.key}>{name(x.key)}</option>)}</select>
      <label htmlFor={`${id}k`}>Kind</label>
      <select id={`${id}k`} value={kind} onChange={(e) => setKind(e.target.value as Kind)}>{Object.entries(KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
      <label htmlFor={`${id}w`}>Why?</label>
      <input id={`${id}w`} required maxLength={200} value={why} onChange={(e) => setWhy(e.target.value)} />
      <div className="actions">
        <button className="btn" type="submit">Add dependency</button>
        <button className="btn quiet" type="button" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}
