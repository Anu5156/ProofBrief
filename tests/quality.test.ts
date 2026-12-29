import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as feedback } from "../app/api/feedback/route";
import { POST as insights } from "../app/api/insights/route";
import { CASES } from "../benchmark/dataset";
import { benchSchema, share } from "../lib/bench-report";
import { buildAnalysis } from "../lib/engine/analyze";
import { aiCandidates, newUsage } from "../lib/engine/gemini";
import { dedupe, impossibleDate, validate } from "../lib/engine/quality";
import type { AnalyzeRequest } from "../lib/schema";
import { count, readMetrics } from "../lib/server/metrics";
import { change, createTeam, readTeam, type View } from "../lib/server/teams";
import firstRun from "../benchmark/report-first-run.json";
import lastRun from "../benchmark/report-rules-only.json";

const request = (...texts: string[]): AnalyzeRequest => ({ messages: texts.map((text, i) => ({ id: `m-${i + 1}`, text })), category: "website", type: "", language: "auto" });
const ctx = { language: "en" as const, category: "website" as const };
let dir = "";
beforeAll(async () => { dir = await mkdtemp(path.join(tmpdir(), "quality-")); process.env.METRICS_DIR = dir; process.env.TEAM_DIR = path.join(dir, "teams"); });
afterAll(async () => { delete process.env.METRICS_DIR; delete process.env.TEAM_DIR; await rm(dir, { recursive: true, force: true }); });

describe("dates and duplicates", () => {
  it.each(["31 February", "30/02/2027", "April 31, 2027", "29 February 2027", "45 March"])("says %s isn't a date", (d) => {
    expect(impossibleDate(`by ${d} please`)).not.toBe("");
  });
  it.each(["29 February 2028", "29 Feb", "1 March 2027", "31/12/2026", "may 3 pages be enough", "5 to 10 days"])("leaves %s alone", (d) => {
    expect(impossibleDate(d)).toBe("");
  });
  it("never confirms an impossible date", () => {
    const p = buildAnalysis(request("I need a website by 31 February 2027."), null).points.find((x) => x.decision === "deadline")!;
    expect(p.status).toBe("unclear");
    expect(p.value).toBe("");
  });
  it("counts the same suggestion once", () => {
    const c = { message: 0, decision: "budget" as const, field: "Budget", value: "₹5", quote: "₹5", clear: true, reason: "", question: "", deliverables: [] };
    expect(dedupe([c, { ...c, quote: " ₹5 " }, { ...c, value: "₹6" }])).toMatchObject({ duplicates: 1 });
  });
});

describe("validating a result", () => {
  const text = "I need a website. Budget is ₹5,000.";
  const good = buildAnalysis(request(text), null).points;
  const messages = [{ id: "m-1", text }];
  it("passes a real result", () => expect(validate(messages, good)).toEqual([]));
  it("catches a wrong quote, source, class and repeat", () => {
    const p = good.find((x) => x.quote)!;
    expect(validate([{ id: "m-1", text: "x" }], [p])[0].problem).toBe("quote");
    expect(validate([], [p])[0].problem).toBe("source");
    expect(validate(messages, [{ ...p, decision: "nonsense" }])[0].problem).toBe("class");
    expect(validate(messages, [p, p]).map((x) => x.problem)).toContain("duplicate");
  });
});

describe("when the AI fails", () => {
  beforeEach(() => { vi.stubEnv("GEMINI_API_KEY", "test"); vi.spyOn(console, "error").mockImplementation(() => {}); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  const answer = (make: () => Response | Promise<Response>) => vi.stubGlobal("fetch", vi.fn(async () => make()));
  const run = async () => { const usage = newUsage(); const result = await aiCandidates(request("Budget ₹5"), ctx, usage); return { result, usage }; };

  it("doesn't hammer a used-up quota", async () => {
    answer(() => new Response("{}", { status: 429, headers: { "retry-after": "60" } }));
    const { result, usage } = await run();
    expect(result).toBeNull();
    expect(usage).toMatchObject({ failure: "quota", attempts: 1 });
  });
  it.each([[403, "key", 1], [500, "server", 2]] as const)("names a %i as %s", async (status, failure, attempts) => {
    answer(() => new Response("{}", { status }));
    expect((await run()).usage).toMatchObject({ failure, attempts });
  });
  it("names a timeout", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new DOMException("late", "TimeoutError"); }));
    expect((await run()).usage.failure).toBe("timeout");
  });
  it("retries once on an unreadable answer", async () => {
    answer(() => Response.json({ candidates: [{ content: { parts: [{ text: "not json" }] } }] }));
    expect((await run()).usage).toMatchObject({ failure: "unreadable", attempts: 2 });
  });
  it("counts tokens and clears the failure after a good retry", async () => {
    let n = 0;
    answer(() => (n++ ? Response.json({ usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20, thoughtsTokenCount: 5 }, candidates: [{ content: { parts: [{ text: '{"points":[]}' }] } }] }) : new Response("{}", { status: 500 })));
    const { usage } = await run();
    expect(usage).toMatchObject({ tokensIn: 100, tokensOut: 25, attempts: 2 });
    expect(usage.failure).toBeUndefined();
  });
});

describe("counts and feedback", () => {
  const post = (url: string, body: unknown) => new Request(`http://app.test${url}`, { method: "POST", headers: { "x-forwarded-for": `${Math.random()}` }, body: JSON.stringify(body) });
  it("doesn't lose counts that arrive together", async () => {
    await Promise.all(Array.from({ length: 25 }, () => count({ analyses: 1 }, "2027-01-01")));
    expect((await readMetrics())["2027-01-01"].analyses).toBe(25);
  });
  it("keeps the numbers closed without the right key", async () => {
    expect((await insights(post("/api/insights", { key: "x" }))).status).toBe(403);
    vi.stubEnv("INSIGHTS_KEY", "right-key");
    expect((await insights(post("/api/insights", { key: "wrong" }))).status).toBe(401);
    expect((await insights(post("/api/insights", { key: "right-key" }))).status).toBe(200);
    vi.unstubAllEnvs();
  });
  it("saves feedback without the phone number in it", async () => {
    expect((await feedback(post("/api/feedback", { rating: 9 }))).status).toBe(400);
    expect((await feedback(post("/api/feedback", { rating: 4, text: "call 9845012345" }))).status).toBe(201);
    vi.stubEnv("INSIGHTS_KEY", "k");
    const body = await (await insights(post("/api/insights", { key: "k" }))).json();
    expect(body.feedback.at(-1).text).toBe("call [PHONE_1]");
    vi.unstubAllEnvs();
  });
});

describe("many people at once", () => {
  it("keeps every change made to one workspace together", async () => {
    const made = (await createTeam("Busy", "Anu"))!;
    const id = made.view.team.id;
    await change(id, made.token, { op: "publish", project: "p", title: "P", items: [] });
    await Promise.all(Array.from({ length: 30 }, (_, i) => change(id, made.token, { op: "task", project: "p", title: `Task ${i}`, detail: "" })));
    expect(((await readTeam(id, made.token)) as View).team.boards[0].items).toHaveLength(30);
  });
});

describe("the benchmark", () => {
  it("has 120 cases with their own ids", () => {
    expect(CASES).toHaveLength(120);
    expect(new Set(CASES.map((c) => c.id)).size).toBe(120);
  });
  it("has readable saved reports", () => {
    for (const r of [firstRun, lastRun]) expect(benchSchema.safeParse(r).success).toBe(true);
    expect(share({ hit: 1, of: 3 })).toBe("33.3% (1 of 3)");
    expect(share({ hit: 0, of: 0 })).toBe("Nothing to measure");
  });
});
