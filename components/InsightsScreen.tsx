"use client";

import { useEffect, useState, type FormEvent } from "react";
import first from "@/benchmark/report-first-run.json";
import rules from "@/benchmark/report-rules-only.json";
import { benchSchema, METRICS, reportText, share, type BenchReport, type Metric } from "@/lib/bench-report";
import { average, projectNumbers, ratings, tasks } from "@/lib/usage";
import { all } from "@/lib/workspace";
import { CopyButton } from "./CopyButton";
import { Logo } from "./Logo";

type Server = {
  metrics: Record<string, Record<string, number>>;
  feedback: { at: string; rating: number; text: string }[];
  prices: { input: number; output: number };
};

const percent = (hit: number, of: number) => share({ hit, of });
const seconds = (ms: number | null) => (ms === null ? "Nothing to measure" : ms < 100 ? "Under 0.1 s" : `${Math.round(ms / 100) / 10} s`);

export function InsightsScreen() {
  const [opened, setOpened] = useState<BenchReport | null>(null);
  const [problem, setProblem] = useState("");
  const [local, setLocal] = useState<ReturnType<typeof readLocal> | null>(null);
  const [server, setServer] = useState<Server | null>(null);
  useEffect(() => setLocal(readLocal()), []);

  const report = opened ?? (rules as BenchReport);

  async function open(file: File | undefined) {
    if (!file) return;
    let data: unknown = null;
    try { data = JSON.parse(await file.text()); } catch { /* Refused below. */ }
    const parsed = benchSchema.safeParse(data);
    setProblem(parsed.success ? "" : "That isn't a benchmark report.");
    if (parsed.success) setOpened(parsed.data);
  }

  async function load(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const key = String(new FormData(e.currentTarget).get("key") ?? "");
    const response = await fetch("/api/insights", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }) }).catch(() => null);
    const body = await response?.json().catch(() => null);
    setProblem(response?.ok ? "" : ((body as { error?: string } | null)?.error ?? "We couldn't reach the server."));
    setServer(response?.ok ? (body as Server) : null);
  }

  return (
    <>
      <header className="bar">
        <Logo />
        <a className="btn ghost" href="/">Your projects</a>
      </header>
      <main className="team">
        <h1>Insights</h1>
        <p className="error" role="alert">{problem}</p>

        <section className="sheet page" aria-label="Benchmark">
          <h2>Test benchmark</h2>
          <p className="notice">
            <strong>{report.cases} made-up requests, labelled by the builders.</strong> These scores describe these cases only.
            They are not the app&apos;s accuracy on real client messages.
          </p>
          <p className="soft">
            {report.mode === "gemini" ? "Run with Gemini" : "Run with our rules only, without the AI"} on {report.at.slice(0, 10)}.
            {!opened && ` The first run is shown beside it. Some rules were then fixed using these cases, so the newer numbers are on the hopeful side.`}
          </p>
          <div className="report">
            <table>
              <thead><tr><th>Measure</th>{!opened && <th>First run</th>}<th>{opened ? "Score" : "Now"}</th></tr></thead>
              <tbody>
                {(Object.keys(METRICS) as Metric[]).map((k) => (
                  <tr key={k}><th scope="row">{METRICS[k]}</th>{!opened && <td>{share((first as BenchReport).metrics[k])}</td>}<td>{share(report.metrics[k])}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <details>
            <summary>Cases that were not fully right ({report.misses.length})</summary>
            <ul className="plain">{report.misses.map((x) => <li key={x.id}><b>{x.id}</b>: {x.what}</li>)}</ul>
          </details>
          <div className="actions"><CopyButton label="Copy report" text={reportText(report)} /></div>
          <label className="field-block">Open another report file<input type="file" accept="application/json" onChange={(e) => void open(e.target.files?.[0])} /></label>
        </section>

        {local && (
          <section className="sheet page" aria-label="Your work">
            <h2>Your work in this browser</h2>
            <dl className="facts">
              <div><dt>Human correction rate</dt><dd>{percent(local.corrected, local.points)} points changed or removed</dd></div>
              <div><dt>Questions rated useful</dt><dd>{percent(local.useful, local.rated)}</dd></div>
              <div><dt>Average analysis time</dt><dd>{seconds(local.analysis)}</dd></div>
              <div><dt>Time from check to first copy</dt><dd>{seconds(local.task)}</dd></div>
            </dl>
            <h3>Readiness changes</h3>
            {local.readiness.length ? <ul className="plain">{local.readiness.map((r, i) => <li key={i}>{r.title}: {r.first} at first, {r.now} now</li>)}</ul> : <p>No projects yet.</p>}
          </section>
        )}

        <section className="sheet page" aria-label="Server">
          <h2>Server usage</h2>
          <form onSubmit={load}>
            <label className="field-block">Insights key<input name="key" type="password" autoComplete="off" /></label>
            <div className="actions"><button className="btn" type="submit">Show server numbers</button></div>
          </form>
          {server && <Usage {...server} />}
        </section>
      </main>
    </>
  );
}

function readLocal() {
  const rated = Object.values(ratings());
  const done = tasks();
  let saved: ReturnType<typeof all> = [];
  try { saved = all(localStorage); } catch { /* Nothing to count. */ }
  return {
    ...projectNumbers(saved),
    rated: rated.length,
    useful: rated.filter(Boolean).length,
    analysis: average(done.map((t) => t.analysisMs)),
    task: average(done.filter((t) => t.finished).map((t) => t.finished! - t.started)),
  };
}

function Usage({ metrics, feedback, prices }: Server) {
  const total: Record<string, number> = {};
  for (const day of Object.values(metrics)) for (const [k, n] of Object.entries(day)) total[k] = (total[k] ?? 0) + n;
  const n = (k: string) => total[k] ?? 0;
  const failed = Object.keys(total).filter((k) => k.startsWith("fail_") && !k.startsWith("fail_step_"));
  const cost = (n("tokensIn") * prices.input + n("tokensOut") * prices.output) / 1_000_000;
  const rated = feedback.length ? feedback.reduce((a, f) => a + f.rating, 0) / feedback.length : 0;
  return (
    <>
      <dl className="facts">
        <div><dt>Analyses</dt><dd>{n("analyses")}</dd></div>
        <div><dt>Average time</dt><dd>{seconds(n("analyses") ? n("ms") / n("analyses") : null)}</dd></div>
        <div><dt>AI calls</dt><dd>{n("aiCalls")}</dd></div>
        <div><dt>Tokens</dt><dd>{n("tokensIn")} in, {n("tokensOut")} out</dd></div>
        <div><dt>Estimated cost</dt><dd>{prices.input || prices.output ? `US$${cost.toFixed(4)}` : "Set the token prices on the server to see this"}</dd></div>
        <div><dt>AI failure rate</dt><dd>{percent(failed.reduce((a, k) => a + n(k), 0), n("aiAsked"))}{failed.length > 0 && ` (${failed.map((k) => `${k.slice(5)} ${n(k)}`).join(", ")})`}</dd></div>
        <div><dt>System failure rate</dt><dd>{percent(n("errors"), n("analyses") + n("errors"))}</dd></div>
        <div><dt>Invented quotes rejected</dt><dd>{n("rejected")}</dd></div>
        <div><dt>Duplicate results removed</dt><dd>{n("duplicates")}</dd></div>
        <div><dt>Average time per step</dt><dd>AI {seconds(n("analyses") ? n("ms_step_ai") / n("analyses") : null)}, evidence check {seconds(n("analyses") ? n("ms_step_check") / n("analyses") : null)}</dd></div>
      </dl>
      <h3>Feedback ({feedback.length})</h3>
      {feedback.length > 0 && <p>Average ease: {rated.toFixed(1)} of 5</p>}
      <ul className="plain">{[...feedback].reverse().slice(0, 50).map((f, i) => <li key={i}><b>{f.rating}/5</b> {f.text} <span className="soft">{f.at.slice(0, 10)}</span></li>)}</ul>
    </>
  );
}
