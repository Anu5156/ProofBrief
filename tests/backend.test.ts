import { createHmac } from "node:crypto";
import { buildAnalysis } from "../lib/engine/analyze";
import { requestSchema } from "../lib/schema";
import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as extract } from "../app/api/extract/route";
import { POST as api } from "../app/api/v1/analyze/route";
import { backup, restore } from "../lib/backup";
import { cell } from "../lib/csv";
import { fit, parseChat, parseEmail, read, split, withoutRepeats } from "../lib/ingest";
import { MAX_CHARS, MAX_TOTAL } from "../lib/project";
import { checkZip, fromEml, kindOf, textOf } from "../lib/server/files";
import { notify } from "../lib/server/webhook";

const bytes = (s: string) => new TextEncoder().encode(s);
const fixture = (name: string) => new Uint8Array(readFileSync(path.join(__dirname, "files", name)));
let dir = "";
beforeAll(async () => { dir = await mkdtemp(path.join(tmpdir(), "backend-")); process.env.METRICS_DIR = dir; });
afterAll(async () => { delete process.env.METRICS_DIR; await rm(dir, { recursive: true, force: true }); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("chat exports", () => {
  const android = "12/12/2026, 9:05 pm - Messages and calls are end-to-end encrypted.\n12/12/2026, 9:06 pm - Ravi: I need a website for my shop\nwith a gallery\n12/12/2026, 9:07 pm - Anu: Sure, what budget?\n13/12/2026, 10:00 am - Ravi: <Media omitted>\n13/12/2026, 10:01 am - Ravi: ₹15,000";
  it("finds who said what, and when", () => {
    const parts = parseChat(android);
    expect(parts.map((p) => p.sender)).toEqual(["Ravi", "Anu", "Ravi"]);
    expect(parts[0]).toEqual({ sender: "Ravi", receivedAt: "2026-12-12T21:06", text: "I need a website for my shop\nwith a gallery" });
    expect(parts[2].receivedAt).toBe("2026-12-13T10:01");
  });
  it("reads the iPhone shape", () => {
    expect(parseChat("[12/12/26, 12:05:09 AM] Ravi K: hello\n[12/12/26, 12:06:00 PM] Ravi K: bye").map((p) => p.receivedAt)).toEqual(["2026-12-12T00:05", "2026-12-12T12:06"]);
  });
  it("leaves ordinary text alone", () => expect(read("I need 12 pages by 10:30.").kind).toBe("text"));
});

describe("emails", () => {
  const mail = "From: Ravi Kumar <ravi@example.com>\nSubject: Website\n\nI need a website.\n\n-- \nRavi\nOn Monday you wrote:\n> old words";
  it("keeps only what this email says", () => expect(parseEmail(mail)).toMatchObject({ sender: "Ravi Kumar", text: "I need a website." }));
  it("decodes an .eml file", () => {
    const eml = 'From: a@b.com\nContent-Type: multipart/alternative; boundary="x"\n\n--x\nContent-Type: text/plain\nContent-Transfer-Encoding: quoted-printable\n\nBudget is =E2=82=B9500\n--x\nContent-Type: text/html\n\n<p>no</p>\n--x--';
    expect(fromEml(eml)).toContain("Budget is ₹500");
  });
});

describe("fitting a long conversation", () => {
  const part = (i: number, text = `message number ${i} `.repeat(3)) => ({ sender: "R", receivedAt: `2026-12-01T10:${String(i).padStart(2, "0")}`, text });
  it("skips long repeats but not short answers", () => {
    expect(withoutRepeats([part(1, "yes"), part(2, "yes"), part(3, "please make the site green"), part(4, "Please make the site green")])).toMatchObject({ repeats: 1 });
  });
  it("cuts a very long message without losing words", () => {
    const text = "word ".repeat(3000).trim();
    const pieces = split(text);
    expect(pieces.every((p) => p.length <= MAX_CHARS)).toBe(true);
    expect(pieces.join(" ")).toBe(text);
  });
  it("joins short messages so all fit", () => {
    const done = fit(Array.from({ length: 50 }, (_, i) => part(i)));
    expect(done.parts.length).toBeLessThanOrEqual(20);
    expect(done.leftOut).toBe(0);
  });
  it("says what it left out", () => {
    const done = fit(Array.from({ length: 12 }, (_, i) => part(i, "x".repeat(4000))));
    expect(done.parts.reduce((n, p) => n + p.text.length, 0)).toBeLessThanOrEqual(MAX_TOTAL);
    expect(done.leftOut).toBe(5);
  });
});

describe("files", () => {
  it("reads a PDF, a Word file and text", async () => {
    expect(await textOf("a.pdf", fixture("brief.pdf"))).toContain("Budget is Rs 15000");
    expect(await textOf("a.docx", fixture("brief.docx"))).toContain("logo for my cafe");
    expect(await textOf("a.txt", bytes("hello there"))).toBe("hello there");
  });
  it.each([["a.exe", "hi"], ["a.pdf", "not a pdf"], ["a.docx", "not a zip"], ["a.txt", "MZ program"], ["a.txt", "a\0b"], ["a.txt", ""]])("refuses %s holding %j", (name, body) => {
    expect(() => kindOf(name, bytes(body))).toThrow();
  });
  it("refuses a damaged PDF and macros", async () => {
    await expect(textOf("a.pdf", bytes("%PDF-1.7 broken"))).rejects.toThrow();
    const name = "word/vbaProject.bin";
    const entry = new Uint8Array(46 + name.length);
    const view = new DataView(entry.buffer);
    view.setUint32(0, 0x02014b50, true); view.setUint16(28, name.length, true); entry.set(bytes(name), 46);
    expect(() => checkZip(entry)).toThrow(/macros/);
    view.setUint32(24, 100_000_000, true);
    expect(() => checkZip(entry)).toThrow(/unpacks/);
  });
  it("answers an upload", async () => {
    const form = new FormData();
    form.set("file", new File([fixture("brief.pdf")], "b.pdf"));
    const res = await extract(new Request("http://app.test/api/extract", { method: "POST", body: form }));
    expect((await res.json()).text).toContain("bakery");
  });
});

describe("the API for other tools", () => {
  const call = (auth: string, body: unknown) => api(new Request("http://app.test/api/v1/analyze", { method: "POST", headers: { authorization: auth, "x-forwarded-for": `${Math.random()}` }, body: JSON.stringify(body) }));
  it("is off without a key, and checks it", async () => {
    expect((await call("", {})).status).toBe(403);
    vi.stubEnv("PROOFBRIEF_API_KEY", "a-long-test-key-123456");
    expect((await call("Bearer wrong", { messages: ["x"] })).status).toBe(401);
    expect((await call("Bearer a-long-test-key-123456", {})).status).toBe(400);
    const res = await call("Bearer a-long-test-key-123456", { messages: ["I need a website. Budget is ₹9,000."] });
    const body = await res.json();
    expect(body.mode).toBe("rules-only");
    expect(body.points.some((p: { decision: string }) => p.decision === "budget")).toBe(true);
  });
});

describe("the webhook", () => {
  it("signs what it sends and survives a failure", async () => {
    const sent = vi.fn(async (_url: string, _init: RequestInit) => new Response("ok"));
    vi.stubGlobal("fetch", sent);
    await notify("client_replied", { linkId: "a" });
    expect(sent).not.toHaveBeenCalled();
    vi.stubEnv("WEBHOOK_URL", "https://hooks.test/x"); vi.stubEnv("WEBHOOK_SECRET", "s");
    await notify("client_replied", { linkId: "a" });
    const init = sent.mock.calls[0][1];
    expect((init.headers as Record<string, string>)["X-ProofBrief-Signature"]).toBe(`sha256=${createHmac("sha256", "s").update(init.body as string).digest("hex")}`);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(notify("client_replied", { linkId: "a" })).resolves.toBeUndefined();
  });
});

describe("backup", () => {
  const box = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; } };
  };
  it("refuses other files and damaged projects", () => {
    expect(() => restore(box(), "nonsense")).toThrow(/backup/);
    expect(restore(box(), JSON.stringify({ format: "proofbrief-backup/1", projects: [{ id: "x" }] }))).toEqual({ added: 0, kept: 0, refused: 1 });
    expect(JSON.parse(backup(box(), "now")).projects).toEqual([]);
  });
  it("stops spreadsheet formulas", () => expect(cell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"'));
});

describe("cancelled online payment", () => {
  const gateway = (text: string) => buildAnalysis(requestSchema.parse({ messages: [{ id: "m-1", text }], category: "auto", type: "", language: "auto", ai: false }), null).points.find((p) => p.field === "Razorpay");
  it("is not left confirmed", () => {
    expect(gateway("Customers pay with Razorpay. Actually, we don't need online payment.")).toMatchObject({ status: "unclear", value: "" });
    expect(gateway("Customers pay with Razorpay, or pay at the shop.")).toMatchObject({ status: "confirmed" });
  });
});
