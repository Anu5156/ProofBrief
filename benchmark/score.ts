import { buildAnalysis, contextOf } from "../lib/engine/analyze";
import { aiCandidates, newUsage, type Usage } from "../lib/engine/gemini";
import { buildDelivery, NO_WORK } from "../lib/delivery";
import { checkInput } from "../lib/input";
import { deliverablesOf, mergeEdits, toEditable } from "../lib/points";
import { newMessage } from "../lib/project";
import { quotesMatch, requestSchema, type Analysis } from "../lib/schema";
import { findChanges, snapshot } from "../lib/scope";
import { findAmbiguity } from "../lib/translate";
import type { Case } from "./dataset";
import type { BenchReport, Ratio } from "../lib/bench-report";

const set = (s = "") => new Set(s.split(" ").filter(Boolean));
const ratio = (hit: number, of: number): Ratio => ({ hit, of });

async function analyse(texts: string[], ai: boolean, usage: Usage[]) {
  const request = requestSchema.parse({ messages: texts.map((text, i) => ({ id: `m-${i + 1}`, text })), category: "auto", type: "", language: "auto" });
  const one = newUsage();
  const answered = ai ? await aiCandidates(request, contextOf(request), one) : null;
  if (ai) usage.push(one);
  return { request, analysis: buildAnalysis(request, answered), category: contextOf(request).category };
}

const scopeOf = (a: Analysis, category: Parameters<typeof buildDelivery>[0]["category"], points = a.points.map(toEditable)) => {
  const deliverables = deliverablesOf(a.points);
  return { points, deliverables, delivery: buildDelivery({ points, deliverables, category, work: NO_WORK }) };
};

export async function runBenchmark(cases: Case[], ai: boolean, pause = 0): Promise<BenchReport> {
  const usage: Usage[] = [];
  const tally = { found: 0, expected: 0, predicted: 0, confirmed: 0, unsupported: 0, unclearHit: 0, unclearOf: 0, unclearSaid: 0, conflictHit: 0, conflictOf: 0, conflictSaid: 0, quotes: 0, goodQuotes: 0, scopeHit: 0, scopeOf: 0, scopeFalse: 0, scopeSame: 0, open: 0, asked: 0, inputHit: 0, inputOf: 0 };
  const times: number[] = [];
  const misses: BenchReport["misses"] = [];
  let failed = 0;

  for (const c of cases) {
    const started = performance.now();
    try {
      if (c.input) {
        const text = newMessage(c.messages[0]).text;
        const refused = !!checkInput(text) || !requestSchema.safeParse({ messages: [{ id: "m-1", text }], category: "auto", type: "", language: "auto" }).success;
        tally.inputOf++;
        if (refused === (c.input === "refuse")) tally.inputHit++;
        else misses.push({ id: c.id, what: `expected the input to be ${c.input}d` });
        continue;
      }
      if (c.change !== undefined) {
        // Agree on everything but the last message, then see what the last one changes.
        const before = await analyse(c.messages.slice(0, -1), ai, usage);
        const after = await analyse(c.messages, ai, usage);
        const was = scopeOf(before.analysis, before.category);
        const version = { number: 1, at: "", note: "", changes: [], known: before.request.messages.map((x) => x.id), ...snapshot(was) };
        const now = scopeOf(after.analysis, after.category, mergeEdits(was.points, after.analysis.points, after.request.messages));
        const said = findChanges(version, now).length > 0;
        if (c.change) { tally.scopeOf++; if (said) tally.scopeHit++; else misses.push({ id: c.id, what: "missed a scope change" }); }
        else { tally.scopeSame++; if (said) { tally.scopeFalse++; misses.push({ id: c.id, what: "reported a change that isn't one" }); } }
        times.push(performance.now() - started);
        continue;
      }
      const { request, analysis } = await analyse(c.messages, ai, usage);
      times.push(performance.now() - started);
      const x = set(c.x), u = new Set([...set(c.u), ...x]), all = new Set([...set(c.c), ...u]);
      const said = analysis.points.filter((p) => p.status !== "missing");
      const predicted = new Set(said.map((p) => p.decision));
      const confirmed = new Set(said.filter((p) => p.status === "confirmed").map((p) => p.decision));
      const unclear = new Set(said.filter((p) => p.status === "unclear").map((p) => p.decision));
      const conflict = new Set(said.filter((p) => p.conflict).map((p) => p.decision));

      tally.expected += all.size;
      tally.predicted += predicted.size;
      tally.found += [...all].filter((d) => predicted.has(d)).length;
      tally.confirmed += confirmed.size;
      tally.unsupported += [...confirmed].filter((d) => !set(c.c).has(d)).length;
      tally.unclearOf += u.size;
      tally.unclearSaid += unclear.size;
      tally.unclearHit += [...u].filter((d) => unclear.has(d)).length;
      tally.conflictOf += x.size;
      tally.conflictSaid += conflict.size;
      tally.conflictHit += [...x].filter((d) => conflict.has(d)).length;
      const quoted = analysis.points.filter((p) => p.quote);
      tally.quotes += quoted.length;
      tally.goodQuotes += quoted.filter((p) => quotesMatch(request.messages, [p])).length;
      const open = analysis.points.filter((p) => p.status !== "confirmed");
      tally.open += open.length;
      tally.asked += open.filter((p) => p.question.trim()).length;

      const wrong = [
        ...[...all].filter((d) => !predicted.has(d)).map((d) => `missed ${d}`),
        ...[...predicted].filter((d) => !all.has(d)).map((d) => `extra ${d}`),
        ...[...confirmed].filter((d) => u.has(d)).map((d) => `confirmed ${d}, which is open`),
        ...[...x].filter((d) => !conflict.has(d)).map((d) => `missed the contradiction in ${d}`),
      ];
      if (wrong.length) misses.push({ id: c.id, what: wrong.join("; ") });
    } catch (e) {
      failed++;
      misses.push({ id: c.id, what: `failed: ${e instanceof Error ? e.name : "unknown"}` });
    }
    if (ai && pause) await new Promise((r) => setTimeout(r, pause));
  }

  const flagged = cases.filter((c) => c.group === "vague");
  const aiFailed = usage.filter((u) => u.failure).length;
  return {
    mode: ai ? "gemini" : "rules-only",
    at: new Date().toISOString(),
    cases: cases.length,
    metrics: {
      precision: ratio(tally.found, tally.predicted),
      recall: ratio(tally.found, tally.expected),
      quotationAccuracy: ratio(tally.goodQuotes, tally.quotes),
      unsupportedConfirmation: ratio(tally.unsupported, tally.confirmed),
      ambiguityFound: ratio(tally.unclearHit, tally.unclearOf),
      ambiguityCorrect: ratio(tally.unclearHit, tally.unclearSaid),
      wordWarnings: ratio(flagged.filter((c) => findAmbiguity(c.messages.map((text) => ({ text }))).length).length, flagged.length),
      contradictionFound: ratio(tally.conflictHit, tally.conflictOf),
      contradictionCorrect: ratio(tally.conflictHit, tally.conflictSaid),
      scopeFound: ratio(tally.scopeHit, tally.scopeOf),
      scopeFalseAlarms: ratio(tally.scopeFalse, tally.scopeSame),
      openPointsWithQuestion: ratio(tally.asked, tally.open),
      inputHandling: ratio(tally.inputHit, tally.inputOf),
      failures: ratio(failed + aiFailed, cases.length - tally.inputOf),
    },
    averageMs: Math.round(times.reduce((a, b) => a + b, 0) / Math.max(times.length, 1)),
    tokens: { in: usage.reduce((n, u) => n + u.tokensIn, 0), out: usage.reduce((n, u) => n + u.tokensOut, 0) },
    misses,
  };
}
