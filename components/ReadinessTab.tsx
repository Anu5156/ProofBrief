import { useState } from "react";
import { printAs } from "@/lib/print";
import { when } from "@/lib/project";
import { BANDS, costText, LIMITS, NOT_CHECKED, PART_IDS, PARTS, POINT_SCORES, READINESS_NOTICE, readinessReport, sum, WEIGHTS, type Item, type Move, type Readiness } from "@/lib/readiness";
import type { Score } from "@/lib/scores";
import { fixLabel, type Fix } from "@/lib/risks";
import { reportText } from "@/lib/scope";
import { CopyButton } from "./CopyButton";

type Props = { readiness: Readiness; moves: Move[]; title: string; onFix: (f: Fix) => void; others: Score[] };
type View = "score" | "formula" | "report";
const SHOWN = 5;

export function ReadinessTab({ readiness: r, moves, title, onFix, others }: Props) {
  const [view, setView] = useState<View>("score");
  const [all, setAll] = useState(false);
  const report = readinessReport(r, moves, title, when);
  const last = moves.at(-1);
  const before = moves.at(-2);
  return (
    <div className="sheet page">
      <div className="page-head brief-tools">
        <h2>Readiness</h2>
        <div className="switch" role="group" aria-label="Readiness view">
          {([["score", "Score"], ["formula", "Formula"], ["report", "Report"]] as const).map(([id, name]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{name}</button>)}
        </div>
      </div>

      {view === "score" && (
        <>
          <div className="score-top">
            <p className="score-number" role="status"><span>{r.score}</span> of 100</p>
            <div>
              <p><strong>{r.band}</strong></p>
              {last && before && <p className="soft">{last.cause}: {before.score === last.score ? `still ${last.score}` : `from ${before.score} to ${last.score}`}.</p>}
              {r.limit && <p className="soft">The average is {r.average}, but the score can&apos;t go above {r.limit.max} yet. {r.limit.why}</p>}
            </div>
          </div>
          <p className="score-notice">{READINESS_NOTICE}</p>

          <section className="fields" aria-label="Score of each part">
            <div className="section-head"><h3>Each part</h3></div>
            <ul className="meters">
              {r.parts.map((p) => (
                <li key={p.id}>
                  <span>{PARTS[p.id].name}</span>
                  <span className="track" aria-hidden="true">{p.score !== null && <i style={{ width: `${p.score}%` }} />}</span>
                  {p.score === null ? <span className="soft">Not in this project</span> : <strong>{p.score}</strong>}
                </li>
              ))}
            </ul>
          </section>

          <section className="fields" aria-label="What lowers the score">
            <div className="section-head"><h3>What lowers the score, and what to do</h3></div>
            {r.factors.length === 0 ? <p>Nothing that this score measures.</p> : (
              <ol className="factors">{(all ? r.factors : r.factors.slice(0, SHOWN)).map((f) => <Factor key={f.id} f={f} onFix={onFix} />)}</ol>
            )}
            {r.factors.length > SHOWN && <button className="link" type="button" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show less" : `Show all ${r.factors.length}`}</button>}
          </section>

          <section className="fields" aria-label="Other measures">
            <div className="section-head"><h3>Other measures</h3></div>
            <ul className="plain">{others.map((o) => <li key={o.name}><strong>{o.name}: {o.value === null ? "nothing to measure yet" : `${o.value}%`}</strong> <span className="soft">{o.how}</span></li>)}</ul>
          </section>

          <section className="fields" aria-label="What this score doesn't check">
            <div className="section-head"><h3>What this score doesn&apos;t check</h3></div>
            <p>ProofBrief doesn&apos;t look at {NOT_CHECKED.slice(0, -1).join(", ")}, or {NOT_CHECKED.at(-1)}. For a contract, ask somebody who knows the law.</p>
            {r.removed.length > 0 && <p className="soft">You removed {r.removed.join(", ")}, so {r.removed.length === 1 ? "it isn't" : "they aren't"} counted.</p>}
          </section>

          <section className="fields" aria-label="How the score moved">
            <div className="section-head"><h3>How the score moved</h3></div>
            <ol className="moves">
              {[...moves].reverse().map((m, i) => <li key={moves.length - i}><strong>{m.score}</strong><span>{m.cause} <span className="soft">{when(m.at)}</span>{m.parts.length > 0 && <span className="soft moved">{m.parts.join("; ")}</span>}</span></li>)}
            </ol>
          </section>
        </>
      )}

      {view === "formula" && (
        <div className="formula">
          <p>The score is plain arithmetic. No AI is involved, and the same project always gets the same score.</p>
          <ol>
            <li>Every part gets its own score from 0 to 100.</li>
            <li>The score is the average of the parts, each with its share. A part that this project doesn&apos;t have is left out, and the others grow to fill the gap.</li>
            <li>The result is rounded down, and then the limits below apply.</li>
          </ol>
          <h3>Your score now</h3>
          <p className="working">{sum(r)}</p>
          <p>Rounded down, this is <strong>{r.average}</strong>. {r.limit ? <>A limit applies, so the score is <strong>{r.score}</strong>. {r.limit.why}</> : "No limit lowers it."} Shares and part scores are shown rounded, so your own sum can differ by one or two.</p>
          <h3>Parts</h3>
          <table><thead><tr><th>Part</th><th>Share</th><th>How it is counted</th></tr></thead><tbody>{PART_IDS.map((id) => <tr key={id}><td>{PARTS[id].name}</td><td>{PARTS[id].share}%</td><td>{PARTS[id].how}</td></tr>)}</tbody></table>
          <h3>One point</h3>
          <table><tbody>{POINT_SCORES.map(([name, n]) => <tr key={name}><td>{name}</td><td>{n}</td></tr>)}</tbody></table>
          <p>Inside a part, a critical decision counts {WEIGHTS.critical} times, an important one {WEIGHTS.important} times and an optional one once.</p>
          <h3>Limits</h3>
          <p>With an open contradiction, or requirements that wait for each other, the score can&apos;t go above {LIMITS.conflict}. With an open critical decision, it can&apos;t go above {LIMITS.critical}. A good average must not hide something that stops the project.</p>
          <h3>What the numbers mean</h3>
          <table><tbody>{BANDS.map((b, i) => <tr key={b.from}><td>{b.from} to {i ? BANDS[i - 1].from - 1 : 100}</td><td>{b.name}</td></tr>)}</tbody></table>
          <p className="soft">We chose these shares, points and limits ourselves. They were not measured on real projects, so use the score to find what is open, not to compare clients.</p>
        </div>
      )}

      {view === "report" && (
        <>
          <div className="exports brief-tools">
            <CopyButton label="Copy report" text={reportText(report)} />
            <button className="btn quiet" type="button" onClick={() => printAs(`${title} - readiness report`)}>Save as PDF</button>
          </div>
          <article className="paper" aria-label="Readiness report">
            <h1>{report.title}</h1>
            {report.sections.map((s) => <section key={s.title}><h2>{s.title}</h2><ul>{s.lines.map((l, i) => <li key={i}>{l}</li>)}</ul></section>)}
          </article>
        </>
      )}
    </div>
  );
}

function Factor({ f, onFix }: { f: Item; onFix: (f: Fix) => void }) {
  return (
    <li>
      <span className="cost"><strong>−{costText(f.costs)}</strong></span>
      <span className="grow"><strong>{f.name}</strong> {f.name !== PARTS[f.part].name && <span className="soft">{PARTS[f.part].name}</span>}<span className="reason">{f.why} {f.action}</span></span>
      {f.fix && <button className="link" type="button" aria-label={`${fixLabel(f.fix)}: ${f.name}, ${PARTS[f.part].name}`} onClick={() => onFix(f.fix!)}>{fixLabel(f.fix)}</button>}
    </li>
  );
}
