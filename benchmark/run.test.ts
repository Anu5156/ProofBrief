import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { reportText } from "../lib/bench-report";
import { CASES } from "./dataset";
import { runBenchmark } from "./score";

// `npm run benchmark` uses our rules only. `npm run benchmark:ai` calls Gemini with the key in .env.local.
const ai = import.meta.env.MODE === "ai";

it("scores the test cases", async () => {
  if (ai && existsSync(".env.local")) {
    for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
      const found = /^\s*(GEMINI_\w+)\s*=\s*(.*?)\s*$/.exec(line);
      if (found?.[2]) process.env[found[1]] ??= found[2];
    }
  }
  if (ai) expect(process.env.GEMINI_API_KEY, "Put GEMINI_API_KEY in .env.local first").toBeTruthy();
  const cases = CASES.slice(0, Number(process.env.BENCH_LIMIT) || CASES.length);
  // A pause between calls keeps within a free plan's per-minute limit.
  const report = await runBenchmark(cases, ai, Number(process.env.BENCH_PAUSE_MS ?? 5000));
  writeFileSync(`benchmark/report-${report.mode}.json`, `${JSON.stringify(report, null, 2)}\n`);
  console.log(reportText(report));
  expect(report.metrics.quotationAccuracy.hit).toBe(report.metrics.quotationAccuracy.of);
  expect(report.metrics.inputHandling.hit).toBeGreaterThan(0);
}, 3_600_000);
