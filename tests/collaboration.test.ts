import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { affected, checklist, create, move, NEXT, refusal, STATUS, type Status } from "../lib/decisions";
import { addVersion, compareVersions, MOST_VERSIONS, trackRequirement, type Content, type Version } from "../lib/versions";
import { toText, type Report } from "../lib/report";
import { docx } from "../lib/docx";
import { answerSchema, createSchema, itemKey, itemsOf, snapshotSchema, type Snapshot } from "../lib/review";
import { answer, close, createLink, forOwner, MOST_RESPONSES, MOST_TRIES, view } from "../lib/server/reviews";
import { outdated, outdatedDecision, refreshed, type Share } from "../lib/share";

const AT = "2026-12-01T10:00";
const draft = { title: "Five pages", detail: "", keys: ["pages"], messageId: "m1", words: "five pages" };
const approve = { to: "approved" as const, by: "Meera", note: "Call on 1 December", at: AT, values: { pages: "5" } };

describe("decisions", () => {
  const one = create([], draft, AT);
  const approved = move(one, "DEC-001", approve);

  it("starts as proposed, with a number that only grows", () => {
    expect(one[0]).toMatchObject({ id: "DEC-001", status: "proposed", approvedBy: "" });
    expect(create(one, draft, AT)[1].id).toBe("DEC-002");
    expect(create(one, { ...draft, title: "  " }, AT)).toBe(one);
  });
  it("records who approved it and when", () => {
    expect(approved[0]).toMatchObject({ status: "approved", approvedBy: "Meera", basis: { pages: "5" } });
    expect(approved[0].events.map((e) => [e.status, e.by, e.at])).toEqual([["proposed", "You", AT], ["approved", "Meera", AT]]);
  });
  it.each(["", "  ", "AI", "a.i.", "ProofBrief", "Gemini", "system", "Assistant"])("won't let %j approve", (by) => {
    expect(refusal(one[0], { ...approve, by })).not.toBe("");
    expect(move(one, "DEC-001", { ...approve, by })).toBe(one);
  });
  it("needs how they said it", () => expect(move(one, "DEC-001", { ...approve, note: " " })).toBe(one));
  it("can't reach approved by creating a decision", () => expect(create([], draft, AT)[0].status).toBe("proposed"));
  it.each(Object.keys(STATUS) as Status[])("allows only the listed moves from %s", (from) => {
    for (const to of Object.keys(STATUS) as Status[]) expect(refusal({ ...one[0], status: from }, { ...approve, to }) === "").toBe(NEXT[from].includes(to));
  });
  it("keeps the old decision until its replacement is approved", () => {
    const two = create(approved, { ...draft, title: "Seven pages" }, AT, "DEC-001");
    expect(two[0].status).toBe("approved");
    const done = move(two, "DEC-002", approve);
    expect(done[0]).toMatchObject({ status: "superseded", replacedBy: "DEC-002" });
    expect(done[0].events).toHaveLength(3);
    expect(done).toHaveLength(2);
  });
  it("says which decisions a scope change touches", () => {
    expect(affected(approved[0], { pages: "5" }, new Set(), () => "Pages")).toEqual([]);
    expect(affected(approved[0], { pages: "7" }, new Set(), () => "Pages")[0]).toContain("now says “7”");
    expect(affected(approved[0], { pages: "5" }, new Set(["pages"]), () => "Pages")).toHaveLength(1);
    expect(affected(one[0], { pages: "7" }, new Set(["pages"]), () => "Pages")).toEqual([]);
  });
  it("lists what still needs approval", () => {
    const list = checklist(approved, [{ key: "pages", name: "Pages", value: "5" }, { key: "budget", name: "Budget", value: "₹20,000" }], false);
    expect(list.map((x) => x.done)).toEqual([true, false, false]);
    expect(list[1].text).toContain("Budget");
  });
});

const content = (value: string, extra: Partial<Content> = {}): Content => ({
  title: "Site", lines: [{ key: "pages", text: `Pages: ${value}` }], requirements: [{ key: "pages", id: "REQ-001", field: "Pages", value, status: "confirmed", origin: "client" }],
  messages: [], criteria: [], scope: [], decisions: [], ...extra,
});
const version = (c: Content, auto = false): Omit<Version, "n"> => ({ at: AT, by: "You", note: "n", auto, upto: 0, content: c, restore: null });

describe("versions", () => {
  it("numbers versions and skips an automatic one with nothing new", () => {
    const a = addVersion([], version(content("5"), true));
    expect(addVersion(a, version(content("5"), true))).toBe(a);
    expect(addVersion(a, version(content("5")))).toHaveLength(2);
    expect(addVersion(a, version(content("7"), true))[1].n).toBe(2);
  });
  it("shows added, removed and modified", () => {
    const parts = compareVersions(content("5", { criteria: [{ key: "a", text: "old" }] }), content("7", { decisions: [{ key: "DEC-001", text: "new" }] }));
    const of = (p: string) => parts.find((x) => x.part === p)?.diff;
    expect(of("requirements")?.changed[0]).toEqual({ name: "REQ-001 Pages", before: "5", after: "7" });
    expect(of("criteria")?.removed).toEqual(["old"]);
    expect(of("decisions")?.added).toEqual(["new"]);
    expect(of("classifications")).toBeUndefined();
    expect(compareVersions(content("5"), content("5"))).toEqual([]);
  });
  it("tracks a change of label", () => {
    const b = content("5");
    b.requirements[0] = { ...b.requirements[0], status: "unclear" };
    expect(compareVersions(content("5"), b).map((x) => x.part)).toEqual(["classifications"]);
  });
  it("follows one requirement", () => {
    let list: Version[] = [];
    for (const v of ["5", "5", "7"]) list = addVersion(list, version(content(v)));
    expect(trackRequirement(list, "pages").map((x) => [x.n, x.text])).toEqual([[1, "confirmed: 5"], [3, "confirmed: 7"]]);
  });
  it("keeps a limited number, and the ones you saved", () => {
    let list: Version[] = addVersion([], version(content("0")));
    for (let i = 1; i < 40; i++) list = addVersion(list, version(content(String(i)), i % 2 === 1));
    expect(list).toHaveLength(MOST_VERSIONS);
    expect(list[0].n).toBe(1);
    expect(list.at(-1)!.n).toBe(40);
    expect(list.filter((v) => !v.auto).length).toBeGreaterThan(MOST_VERSIONS / 2);
  });
});

const report: Report = {
  title: "Project brief: <A & B>", project: "A & B", projectId: "PB-1", date: "1 December 2026", version: "saved version 1",
  sections: [{ title: "Scope", blocks: [{ p: "हिन्दी ಕನ್ನಡ ₹" }, { list: ["one\ntwo"] }, { checks: [{ text: "done", done: true }] }, { table: { head: ["A", "B"], rows: [["x", "y"]] } }] }],
};

describe("documents", () => {
  it("puts name, date and version in the text", () => {
    const text = toText(report);
    for (const x of ["Project: A & B (PB-1)", "Date: 1 December 2026", "Version: saved version 1", "[x] done", "x | y"]) expect(text).toContain(x);
  });
  it("makes a zip with escaped XML", () => {
    const bytes = docx(report);
    const text = new TextDecoder().decode(bytes);
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 3, 4]);
    expect(text).toContain("A &amp; B");
    expect(text).toContain("&lt;A &amp; B&gt;");
    expect(text).toContain("word/document.xml");
  });
});

const snapshot: Snapshot = {
  title: "Site", from: "Anu", sections: [], questions: [{ id: "budget", text: "What is the budget?" }],
  requirements: [{ id: "pages", name: "Pages", value: "5", proposed: false }], deliverables: [{ id: "d1", name: "Home page", done: false }], approvals: [{ id: "DEC-001", title: "Colour", detail: "" }], notes: [],
};
const reply = answerSchema.parse({ name: "Meera", answers: { budget: "₹20,000" }, requirements: { pages: { verdict: "correct", text: "7" } }, approvals: { "DEC-001": { verdict: "approve", text: "" } }, change: "Add a blog" });

describe("review replies", () => {
  it("turns a reply into items, only for things that were sent", () => {
    const items = itemsOf({ ...reply, at: AT, answers: { ...reply.answers, made_up: "x" } }, snapshot);
    expect(items.map((i) => i.kind)).toEqual(["answer", "requirement", "approval", "change"]);
    expect(new Set(items.map((i) => itemKey(AT, i))).size).toBe(4);
  });
  it("refuses a reply without a name, or too long", () => {
    expect(answerSchema.safeParse({ name: " " }).success).toBe(false);
    expect(answerSchema.safeParse({ name: "M", change: "x".repeat(3001) }).success).toBe(false);
  });
  it("takes only known fields into a snapshot", () => {
    expect(snapshotSchema.parse({ ...snapshot, risks: ["secret"] })).not.toHaveProperty("risks");
    expect(createSchema.safeParse({ snapshot, days: 31 }).success).toBe(false);
    expect(createSchema.safeParse({ snapshot, days: 7, code: "12" }).success).toBe(false);
  });
  it("refuses an approval of something that changed", () => {
    expect(outdated("5", "5")).toBe("");
    expect(outdated("5", "7")).toContain("7");
    const [d] = move(create([], draft, AT), "DEC-001", { ...approve, to: "awaiting" });
    expect(outdatedDecision(d, { pages: "5" })).toBe("");
    expect(outdatedDecision(d, { pages: "7" })).not.toBe("");
    expect(outdatedDecision(undefined, {})).not.toBe("");
  });
  it("returns the same link when there is no news", () => {
    const s = { openedAt: "", revoked: false, locked: false, responses: [] } as unknown as Share;
    const news = { openedAt: "", revoked: false, locked: false, responses: [], expiresAt: AT };
    expect(refreshed(s, news)).toBe(s);
    expect(refreshed(s, { ...news, openedAt: AT })).not.toBe(s);
  });
});

describe("review links on the server", () => {
  let folder = "";
  const NOW = Date.parse("2026-12-01T00:00:00Z");
  beforeAll(async () => { folder = await mkdtemp(path.join(os.tmpdir(), "reviews-")); process.env.REVIEW_DIR = folder; });
  afterAll(async () => { delete process.env.REVIEW_DIR; await rm(folder, { recursive: true, force: true }); });
  const make = async (code = "") => (await createLink(snapshot, 7, code, NOW))!;

  it("opens only with the right key, and stores no key or code", async () => {
    const l = await make("river-42");
    expect(await view(l.id, "wrong", "river-42", NOW)).toBe("missing");
    expect(await view("../../etc/passwd", l.key, "", NOW)).toBe("missing");
    expect(await view(l.id, l.key, "", NOW)).toBe("code");
    expect(await view(l.id, l.key, "river-42", NOW)).toMatchObject({ snapshot: { title: "Site" } });
    const stored = await readFile(path.join(folder, `${l.id}.json`), "utf8");
    for (const secret of [l.key, l.ownerKey, "river-42"]) expect(stored).not.toContain(secret);
  });
  it("locks after too many wrong codes", async () => {
    const l = await make("river-42");
    for (let i = 0; i < MOST_TRIES; i++) expect(await view(l.id, l.key, "nope", NOW)).toBe("code");
    expect(await view(l.id, l.key, "river-42", NOW)).toBe("locked");
  });
  it("expires", async () => {
    const l = await make();
    expect(await view(l.id, l.key, "", NOW + 8 * 86_400_000)).toBe("gone");
    expect(await answer(l.id, l.key, "", reply, NOW + 8 * 86_400_000)).toBe("gone");
  });
  it("records replies for the owner only, and keeps all of two sent together", async () => {
    const l = await make();
    await Promise.all([answer(l.id, l.key, "", reply, NOW + 1), answer(l.id, l.key, "", reply, NOW + 2)]);
    expect((await forOwner(l.id, l.ownerKey))!.responses).toHaveLength(2);
    expect(await forOwner(l.id, l.key)).toBeNull();
  });
  it("takes a limited number of replies", async () => {
    const l = await make();
    for (let i = 0; i < MOST_RESPONSES; i++) await answer(l.id, l.key, "", reply, NOW);
    expect(await answer(l.id, l.key, "", reply, NOW)).toBe("full");
  });
  it("can be closed and erased by the owner only", async () => {
    const l = await make();
    expect(await close(l.id, l.key, false)).toBe(false);
    expect(await close(l.id, l.ownerKey, false)).toBe(true);
    expect(await view(l.id, l.key, "", NOW)).toBe("gone");
    expect(await close(l.id, l.ownerKey, true)).toBe(true);
    expect(await view(l.id, l.key, "", NOW)).toBe("missing");
  });
  it("removes old links when a new one is made", async () => {
    await createLink(snapshot, 1, "", NOW + 100 * 86_400_000);
    expect((await readdir(folder)).filter((f) => f.endsWith(".json"))).toHaveLength(1);
  });
});

