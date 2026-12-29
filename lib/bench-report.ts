import { z } from "zod";

export type Ratio = { hit: number; of: number };
const ratio = z.object({ hit: z.number(), of: z.number() });

export const METRICS = {
  precision: "Requirement precision: of the requirements found, how many were really there",
  recall: "Requirement recall: of the requirements there, how many were found",
  quotationAccuracy: "Quotes that match their message exactly",
  unsupportedConfirmation: "Unsupported confirmations: Confirmed when it shouldn't be (lower is better)",
  ambiguityFound: "Open wording that was marked Unclear",
  ambiguityCorrect: "Unclear marks that were right",
  wordWarnings: "Vague messages that also got a word warning (Hindi, Kannada and mixed words only)",
  contradictionFound: "Contradictions found",
  contradictionCorrect: "Contradictions reported that were real",
  scopeFound: "Scope changes found",
  scopeFalseAlarms: "Scope false alarms (lower is better)",
  openPointsWithQuestion: "Open points that came with a question",
  inputHandling: "Empty, long and broken inputs handled as expected",
  failures: "Failed analyses (lower is better)",
} as const;
export type Metric = keyof typeof METRICS;

export const benchSchema = z.object({
  mode: z.enum(["rules-only", "gemini"]),
  at: z.string(),
  cases: z.number(),
  metrics: z.record(z.enum(Object.keys(METRICS) as [Metric, ...Metric[]]), ratio),
  averageMs: z.number(),
  tokens: z.object({ in: z.number(), out: z.number() }),
  misses: z.array(z.object({ id: z.string(), what: z.string() })),
});
export type BenchReport = z.infer<typeof benchSchema>;

export const share = (r: Ratio): string => (r.of ? `${Math.round((r.hit / r.of) * 1000) / 10}% (${r.hit} of ${r.of})` : "Nothing to measure");

export const reportText = (r: BenchReport): string =>
  [
    `ProofBrief benchmark, ${r.mode}, ${r.cases} made-up cases, ${r.at.slice(0, 10)}`,
    ...(Object.keys(METRICS) as Metric[]).map((k) => `${METRICS[k]}: ${share(r.metrics[k])}`),
    `Average time per case: ${r.averageMs} ms`,
    `Tokens: ${r.tokens.in} in, ${r.tokens.out} out`,
  ].join("\n");
