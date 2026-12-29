import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { apply, clientNotes, type Op, type Team } from "../lib/team";
import { change, createTeam, deleteTeam, join, readTeam, recover, signOut, type View } from "../lib/server/teams";
import { snapshotOf } from "../lib/share";
import { POST as door } from "../app/api/team/route";

let dir = "";
beforeAll(async () => { dir = await mkdtemp(path.join(tmpdir(), "teams-")); process.env.TEAM_DIR = dir; });
afterAll(async () => { delete process.env.TEAM_DIR; await rm(dir, { recursive: true, force: true }); });

const ok = <T,>(r: T) => {
  expect(r).not.toHaveProperty("error");
  return r as Exclude<T, { error: string }>;
};
const items = [{ key: "req:pages:Pages", kind: "requirement" as const, title: "Pages", detail: "Home and menu" }];

async function setUp() {
  const made = (await createTeam("Studio", "Anu"))!;
  const id = made.view.team.id;
  const owner = made.token;
  const invite = async (role: "manager" | "member" | "viewer", name: string) => {
    const sent = ok(await change(id, owner, { op: "invite", role, member: "" })) as View & { invite: string };
    const joined = ok(await join(id, sent.invite, name)) as { token: string; view: View };
    return { token: joined.token, id: joined.view.me, invite: sent.invite };
  };
  ok(await change(id, owner, { op: "publish", project: "PB-1", title: "Bakery", items }));
  return { id, owner, recovery: made.recovery, manager: await invite("manager", "Meena"), member: await invite("member", "Ravi"), viewer: await invite("viewer", "Vik") };
}

describe("team workspaces", () => {
  it("keeps no token, invite or recovery key on disk", async () => {
    const t = await setUp();
    const stored = await readFile(path.join(dir, `${t.id}.json`), "utf8");
    for (const secret of [t.owner, t.recovery, t.member.token, t.member.invite]) expect(stored).not.toContain(secret);
  });

  it("uses an invite once", async () => {
    const t = await setUp();
    expect(await join(t.id, t.member.invite, "Thief")).toMatchObject({ status: 404 });
  });

  it("enforces roles", async () => {
    const t = await setUp();
    const target = { project: "PB-1", item: items[0].key };
    const refused = async (who: string, op: Op) => expect(await change(t.id, who, op)).toHaveProperty("error");
    await refused(t.viewer.token, { op: "note", ...target, kind: "comment", text: "hi", client: false });
    await refused(t.member.token, { op: "assign", ...target, member: t.member.id });
    await refused(t.member.token, { op: "publish", project: "PB-2", title: "x", items: [] });
    await refused(t.member.token, { op: "status", ...target, status: "done" }); // not theirs yet
    await refused(t.member.token, { op: "note", ...target, kind: "note", text: "hi", client: true });
    await refused(t.member.token, { op: "invite", role: "viewer", member: "" });
    await refused(t.manager.token, { op: "invite", role: "manager", member: "" });
    await refused(t.manager.token, { op: "remove", member: t.member.id });
    await refused(t.manager.token, { op: "assign", ...target, member: t.viewer.id });
    expect(await deleteTeam(t.id, t.manager.token)).toMatchObject({ status: 403 });

    ok(await change(t.id, t.manager.token, { op: "assign", ...target, member: t.member.id }));
    const after = ok(await change(t.id, t.member.token, { op: "status", ...target, status: "done" })) as View;
    expect(after.team.work["PB-1/req:pages:Pages"]).toEqual({ assignee: t.member.id, status: "done" });
    expect(after.team.audit.map((a) => a.what).join(" | ")).toContain("Gave “Pages” to Ravi");
  });

  it("keeps workspaces apart", async () => {
    const a = await setUp();
    const b = await setUp();
    expect(await readTeam(b.id, a.owner)).toMatchObject({ status: 404 });
    expect(await change(b.id, a.owner, { op: "unpublish", project: "PB-1" })).toMatchObject({ status: 404 });
    expect(await readTeam("../../etc/pw", a.owner)).toMatchObject({ status: 404 });
    expect(await readTeam(a.id, "")).toMatchObject({ status: 404 });
  });

  it("ends access on removal and on sign out, and lets the owner recover", async () => {
    const t = await setUp();
    ok(await change(t.id, t.owner, { op: "remove", member: t.member.id }));
    expect(await readTeam(t.id, t.member.token)).toMatchObject({ status: 404 });
    await signOut(t.id, t.owner);
    expect(await readTeam(t.id, t.owner)).toMatchObject({ status: 404 });
    expect(await recover(t.id, "x".repeat(32))).toMatchObject({ status: 404 });
    ok(await recover(t.id, t.recovery));
  });

  it("keeps hand-made tasks when a project is shared again", async () => {
    const t = await setUp();
    ok(await change(t.id, t.owner, { op: "task", project: "PB-1", title: "Call the client", detail: "" }));
    const v = ok(await change(t.id, t.owner, { op: "publish", project: "PB-1", title: "Bakery", items: [] })) as View;
    expect(v.team.boards[0].items.map((i) => i.title)).toEqual(["Call the client"]);
  });

  it("gives the client only the notes marked for them", () => {
    let team: Team = { id: "t", name: "n", createdAt: "", updatedAt: "", members: [{ id: "o", name: "Anu", role: "owner", joinedAt: "", removed: false }], boards: [], work: {}, notes: [], audit: [] };
    let n = 0;
    const run = (op: Parameters<typeof apply>[2]) => { team = ok(apply(team, "o", op, "2027-01-01", () => `id${n++}`)) as Team; };
    run({ op: "publish", project: "p", title: "P", items: [] });
    run({ op: "note", project: "p", item: "", kind: "note", text: "SECRET margin", client: false });
    run({ op: "note", project: "p", item: "", kind: "comment", text: "SECRET chat", client: true });
    run({ op: "note", project: "p", item: "", kind: "note", text: "We are closed on Sunday", client: true });
    expect(clientNotes(team, "p")).toEqual(["We are closed on Sunday"]);
    const input = { id: "p", title: "P", category: "website", points: [], messages: [], deliverables: [], overview: null, order: [] } as unknown as Parameters<typeof snapshotOf>[0];
    const shot = JSON.stringify(snapshotOf(input, { units: [], open: [], final: [], handover: [], conditions: [] }, [], "", clientNotes(team, "p")));
    expect(shot).not.toContain("SECRET");
    expect(shot).toContain("closed on Sunday");
  });

  it("sets a cookie scripts can't read and other sites can't send", async () => {
    const make = (headers: Record<string, string>) => door(new Request("http://app.test/api/team", { method: "POST", headers: { host: "app.test", ...headers }, body: JSON.stringify({ action: "create", name: "S", you: "A" }) }));
    const res = await make({ origin: "http://app.test" });
    expect(res.headers.get("set-cookie")).toMatch(/HttpOnly; SameSite=Strict/);
    expect(JSON.stringify(await res.json())).not.toMatch(/"(token|secret|hash)"/);
    expect((await make({ origin: "https://evil.test" })).status).toBe(403);
    const secure = await make({ "x-forwarded-proto": "https" });
    expect(secure.headers.get("set-cookie")).toContain("Secure");
  });
});
