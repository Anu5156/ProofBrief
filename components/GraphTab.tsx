import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { download } from "@/lib/export";
import { COLUMNS, graphCsv, graphText, LINKS, PICKS, pickTraces, summary, traceRows, type Graph, type LinkKind, type Problem, type Subset, type Trace } from "@/lib/graph";
import { printAs } from "@/lib/print";
import { CopyButton } from "./CopyButton";
import { DependencyView, type DependencyProps } from "./DependencyView";
import { Gem } from "./Gem";
import { Entries } from "./HistoryTab";
import { NAMES } from "./names";

type Props = { graph: Graph; title: string; projectId: string; onShow: (pointId: string) => void; onGo: (where: Problem["where"], key: string) => void; dependencies: DependencyProps };
type View = "graph" | "dependencies" | "problems" | "report";

export function GraphTab({ graph, title, projectId, onShow, onGo, dependencies }: Props) {
  const [view, setView] = useState<View>("graph");
  const [pick, setPick] = useState<Subset>("all");
  const [key, setKey] = useState(graph.traces[0]?.key ?? "");
  const s = summary(graph);
  const list = pickTraces(graph, pick);
  const trace = list.find((t) => t.key === key) ?? list[0];
  return (
    <div className="sheet page wide">
      <div className="page-head brief-tools">
        <h2>ProofGraph</h2>
        <div className="switch" role="group" aria-label="ProofGraph view">
          {([["graph", "Graph"], ["dependencies", "Dependencies"], ["problems", `Problems (${graph.problems.length})`], ["report", "Report"]] as const).map(([id, name]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{name}</button>)}
        </div>
      </div>
      {view === "graph" && (
        <>
          <p className="latest" role="status">{s.total} requirements: {s.proven} proven by the client&apos;s words, {s.orphans} without them, {s.open} still open. {s.broken === 0 ? "No broken links." : `${s.broken} broken ${s.broken === 1 ? "link" : "links"}.`}</p>
          <div className="filters" role="group" aria-label="Show only">
            {(Object.keys(PICKS) as Subset[]).map((p) => [p, pickTraces(graph, p).length] as const).filter(([p, n]) => p === "all" || n > 0 || p === pick)
              .map(([p, n]) => <button key={p} type="button" aria-pressed={pick === p} onClick={() => setPick(p)}>{PICKS[p]} <span>{n}</span></button>)}
          </div>
          {!trace ? <p>Nothing here. That&apos;s good.</p> : (
            <>
              <Picture graph={graph} list={list} selected={trace.key} onSelect={setKey} />
              <Inspector trace={trace} graph={graph} onSelect={(k) => { if (!list.some((t) => t.key === k)) setPick("all"); setKey(k); }} onShow={onShow} />
            </>
          )}
        </>
      )}
      {view === "dependencies" && <DependencyView {...dependencies} />}
      {view === "problems" && <Problems graph={graph} onGo={onGo} />}
      {view === "report" && (
        <>
          <div className="exports brief-tools">
            <CopyButton label="Copy report" text={graphText(graph, title)} />
            <button className="btn quiet" type="button" onClick={() => printAs(`${title} - traceability report`)}>Save as PDF</button>
            <button className="btn quiet" type="button" onClick={() => download(`${projectId}-traceability.csv`, graphCsv(graph), "text/csv")}>Download CSV</button>
          </div>
          <Report graph={graph} title={title} />
        </>
      )}
    </div>
  );
}

const ROW = 40; // One link on the right.
const GAP = 14;
const COLS = { message: 0, req: 246, link: 584 };
const WIDTH = { message: 180, req: 262, link: 366 };
const TOTAL = COLS.link + WIDTH.link;
const SHOWN: LinkKind[] = ["question", "decision", "deliverable", "criterion", "change", "approval"];
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Messages on the left, requirements in the middle, and what hangs on them on the right. */
function Picture({ graph, list, selected, onSelect }: { graph: Graph; list: Trace[]; selected: string; onSelect: (key: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const plan = useMemo(() => {
    let y = 0;
    const rows = list.map((t) => {
      const links = t.links.filter((l) => SHOWN.includes(l.kind));
      const height = Math.max(56, links.length * ROW - (ROW - 32));
      const row = { t, links, y, height, mid: y + height / 2 };
      y += height + GAP;
      return row;
    });
    // Each message sits near the requirements it proves, in the order it was written.
    let free = 0;
    const messages = graph.messages.flatMap((m) => {
      const to = rows.filter((r) => r.t.links.some((l) => l.kind === "evidence" && l.messageId === m.id));
      if (!to.length) return [];
      const want = to.reduce((n, r) => n + r.mid, 0) / to.length - 28;
      const at = Math.max(free, want);
      free = at + 56 + GAP;
      return [{ m, y: at, mid: at + 28, to }];
    });
    return { rows, messages, height: Math.max(y, free) };
  }, [graph, list]);
  const chosen = plan.rows.find((r) => r.t.key === selected);
  const curve = (x1: number, y1: number, x2: number, y2: number) => `M${x1} ${y1} C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`;

  function onKey(e: KeyboardEvent, i: number) {
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: plan.rows.length - 1 }[e.key];
    const next = to === undefined ? undefined : plan.rows[to];
    if (to === undefined) return;
    e.preventDefault();
    if (!next) return;
    onSelect(next.t.key);
    box.current?.querySelectorAll<HTMLElement>(".node.req")[to]?.focus();
  }
  return (
    <div className="graph" ref={box} role="group" aria-label="Requirements graph">
      <div style={{ width: TOTAL, height: plan.height }}>
        <svg width={TOTAL} height={plan.height} aria-hidden="true">
          {plan.messages.flatMap(({ m, mid, to }) => to.map((r) => (
            <path key={`${m.id}-${r.t.key}`} className={r === chosen ? "on" : undefined} d={curve(COLS.message + WIDTH.message, mid, COLS.req, r.mid)} />
          )))}
          {plan.rows.flatMap((r) => r.links.map((l, i) => (
            <path key={l.id} className={`${r === chosen ? "on" : ""} ${l.broken ? "bad" : ""}`} d={curve(COLS.req + WIDTH.req, r.mid, COLS.link, r.y + i * ROW + 16)} />
          )))}
          {/* What the chosen requirement depends on, and what depends on it. */}
          {chosen && plan.rows.filter((r) => chosen.t.needs.includes(r.t.key) || chosen.t.neededBy.includes(r.t.key)).map((r) => (
            <path key={`d-${r.t.key}`} className="needs" d={`M${COLS.req + WIDTH.req} ${chosen.mid} C${COLS.req + WIDTH.req + 54} ${chosen.mid} ${COLS.req + WIDTH.req + 54} ${r.mid} ${COLS.req + WIDTH.req} ${r.mid}`} />
          ))}
        </svg>
        {plan.messages.map(({ m, y, to }) => (
          <div key={m.id} className={`node message ${to.includes(chosen!) ? "on" : ""}`} style={{ left: COLS.message, top: y, width: WIDTH.message, height: 56 }} title={m.text}>
            <strong>{m.label}</strong>
            <span>{m.text}</span>
          </div>
        ))}
        {plan.rows.map((r, i) => (
          <button key={r.t.key} type="button" className={`node req ${r.t.status} ${r.t.affected}`} style={{ left: COLS.req, top: r.mid - 28, width: WIDTH.req, height: 56 }}
            aria-pressed={r === chosen} tabIndex={r === chosen ? 0 : -1} onClick={() => onSelect(r.t.key)} onKeyDown={(e) => onKey(e, i)}
            aria-label={`${r.t.id}, ${r.t.name}, ${NAMES[r.t.status]}${r.t.orphan ? ", without the client's words" : ""}${r.t.affected ? ", affected by a change" : ""}`}>
            <Gem status={r.t.status} size={16} />
            <span><strong>{r.t.id}{r.t.affected && <em>{r.t.affected === "changed" ? "Changed" : "May be affected"}</em>}{r.t.orphan && <em>No client&apos;s words</em>}</strong>{r.t.name}{r.t.value && `: ${r.t.value}`}</span>
          </button>
        ))}
        {plan.rows.flatMap((r) => r.links.map((l, i) => (
          <button key={l.id} type="button" tabIndex={-1} className={`node link-node ${l.kind} ${l.broken ? "bad" : ""} ${r === chosen ? "on" : ""}`} style={{ left: COLS.link, top: r.y + i * ROW, width: WIDTH.link, height: 32 }} title={`${l.text}${l.note ? ` (${l.note})` : ""}`} aria-label={`${LINKS[l.kind]} of ${r.t.id}: ${cut(l.text, 80)}`} onClick={() => onSelect(r.t.key)}>
            <b>{l.kind === "criterion" ? "Criterion" : l.kind === "change" ? "Change" : LINKS[l.kind]}</b> <span>{l.text}</span>
          </button>
        )))}
      </div>
    </div>
  );
}

function Inspector({ trace: t, graph, onSelect, onShow }: { trace: Trace; graph: Graph; onSelect: (key: string) => void; onShow: (pointId: string) => void }) {
  const by = new Map(graph.traces.map((x) => [x.key, x]));
  const mine = graph.problems.filter((p) => p.key === t.key);
  const group = (kind: LinkKind) => t.links.filter((l) => l.kind === kind);
  const near = (keys: string[]) => keys.map((k, i) => <button key={k} className="link" type="button" onClick={() => onSelect(k)}>{by.get(k)!.id} {by.get(k)!.name}{i < keys.length - 1 && ","}</button>);
  return (
    <section className="inspector" aria-label="Requirement details">
      <div className="section-head">
        <h3>{t.id} {t.name}</h3>
        <button className="link" type="button" onClick={() => onShow(t.pointId)}>Open in the review</button>
      </div>
      <p><Gem status={t.status} size={16} /> <strong>{NAMES[t.status]}{t.value && `: ${t.value}`}</strong> <span className="soft">{t.why}</span></p>
      {mine.map((p) => <p key={p.text} className="warn"><strong>{p.level === "broken" ? "Broken link: " : "Gap: "}</strong>{p.text} {p.fix}</p>)}
      <dl>
        <dt>Evidence</dt>
        <dd>{group("evidence").length ? <ul>{group("evidence").map((l) => <li key={l.id}>“{l.text}” <span className="soft">{l.note}{l.broken ? ", not found" : ""}</span></li>)}</ul> : <span className="soft">None. The client hasn&apos;t written about this.</span>}</dd>
        {(["question", "decision", "deliverable", "criterion", "change", "approval"] as const).filter((k) => group(k).length).map((k) => (
          <div key={k}><dt>{LINKS[k]}{group(k).length > 1 && (k === "criterion" ? "" : "s")}</dt><dd><ul>{group(k).map((l) => <li key={l.id}>{l.text} {l.note && <span className="soft">{l.note}</span>}</li>)}</ul></dd></div>
        ))}
        {t.needs.length > 0 && <div><dt>Depends on</dt><dd className="origins">{near(t.needs)}</dd></div>}
        {t.neededBy.length > 0 && <div><dt>Needed by</dt><dd className="origins">{near(t.neededBy)}</dd></div>}
      </dl>
      <details><summary>History of {t.id} ({t.history.length})</summary><Entries entries={t.history} /></details>
    </section>
  );
}

const WHERE: Record<Problem["where"], string> = { review: "Open the review", delivery: "Open Delivery", scope: "Open ScopeGuard", questions: "Open Questions" };
function Problems({ graph, onGo }: Pick<Props, "graph" | "onGo">) {
  const by = new Map(graph.traces.map((t) => [t.key, t]));
  if (!graph.problems.length) return <p>No broken links and no gaps. Requirements that are still open are in the graph, under Unresolved.</p>;
  return (
    <>
      {(["broken", "gap"] as const).map((level) => {
        const list = graph.problems.filter((p) => p.level === level);
        return (
          <section key={level} className="fields" aria-label={level === "broken" ? "Broken links" : "Gaps"}>
            <div className="section-head"><h3>{level === "broken" ? "Broken links" : "Gaps"}</h3><span className="by">{list.length}</span></div>
            <p className="soft">{level === "broken" ? "These lead to nothing, or to something that says something else." : "Nothing is wrong here, but a piece of the chain is missing."}</p>
            {list.length === 0 && <p>None.</p>}
            <ul className="problems">
              {list.map((p, i) => (
                <li key={i}><p><strong>{by.get(p.key) ? `${by.get(p.key)!.id} ${by.get(p.key)!.name}. ` : ""}</strong>{p.text}</p><p className="soft">{p.fix} <button className="link" type="button" aria-label={`${WHERE[p.where]}${by.get(p.key) ? ` for ${by.get(p.key)!.id}` : ""}`} onClick={() => onGo(p.where, p.key)}>{WHERE[p.where]}</button></p></li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}
function Report({ graph, title }: { graph: Graph; title: string }) {
  const s = summary(graph);
  const others = graph.problems.filter((p) => !graph.traces.some((t) => t.key === p.key));
  return (
    <article className="paper" aria-label="Traceability report">
      <h1>Traceability report: {title}</h1>
      <p className="soft">{s.total} requirements. {s.proven} proven by the client&apos;s words, {s.orphans} without them, {s.open} still open. {s.broken} broken {s.broken === 1 ? "link" : "links"}.</p>
      {traceRows(graph).map((r) => (
        <section key={r[0]}>
          <h2>{r[0]} {r[1]}</h2>
          <dl className="trace">
            {COLUMNS.slice(2).map((c, i) => r[i + 2] && <div key={c}><dt>{c}</dt><dd>{r[i + 2]}</dd></div>)}
          </dl>
        </section>
      ))}
      {others.length > 0 && <section><h2>Other broken links</h2><ul>{others.map((p) => <li key={p.text}>{p.text}</li>)}</ul></section>}
    </article>
  );
}
