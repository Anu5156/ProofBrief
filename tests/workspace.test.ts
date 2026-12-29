import { describe, expect, it } from "vitest";
import { all, arrange, load, PREFIX, remove, save, setArchived, statusOf, type Filter, type Summary } from "../lib/workspace";

function box() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; } };
}
const summary = (patch: Partial<Summary> = {}): Summary => ({
  title: "Cake shop", type: "Website", readiness: 40, questions: [], confirmed: [], unclear: [], missing: [], approvals: [], changes: [], contradictions: [],
  risks: { high: 0, medium: 0, low: 0, top: [] }, work: { done: 0, of: 2 }, status: "clarifying", activity: [], words: "I need cakes", ...patch,
});
const state = (id: string) => ({ project: { id, messages: [{ id: "m", text: "I need cakes" }] }, analysis: { mode: "full", rejected: [], points: [] }, points: [], deliverables: [], history: [] });
const filter: Filter = { search: "", status: "all", type: "", shelf: "active", sort: "recent" };

describe("saved projects", () => {
  it("saves, keeps the first date, and moves the time only on a change", () => {
    const b = box();
    save(b, "PB-1", state("PB-1"), summary(), "2026-12-01T10:00");
    save(b, "PB-1", state("PB-1"), summary(), "2026-12-02T10:00");
    expect(load(b, "PB-1")?.updatedAt).toBe("2026-12-01T10:00");
    save(b, "PB-1", state("PB-1"), summary({ readiness: 50 }), "2026-12-03T10:00");
    expect(load(b, "PB-1")).toMatchObject({ createdAt: "2026-12-01T10:00", updatedAt: "2026-12-03T10:00" });
  });
  it("archives, deletes, and skips damaged entries without deleting them", () => {
    const b = box();
    save(b, "PB-1", state("PB-1"), summary(), "2026-12-01T10:00");
    b.setItem(`${PREFIX}PB-2`, "{broken");
    b.setItem("something.else", "x");
    expect(all(b).map((p) => p.id)).toEqual(["PB-1"]);
    setArchived(b, "PB-1", true);
    expect(load(b, "PB-1")?.archived).toBe(true);
    remove(b, "PB-1");
    expect(all(b)).toEqual([]);
    expect(b.getItem(`${PREFIX}PB-2`)).toBe("{broken");
  });
  it("searches, filters and sorts", () => {
    const b = box();
    save(b, "PB-1", state("PB-1"), summary(), "2026-12-01T10:00");
    save(b, "PB-2", state("PB-2"), summary({ title: "Apple logo", type: "Logo design", readiness: 10, words: "a logo", status: "done" }), "2026-12-02T10:00");
    const ids = (f: Partial<Filter>) => arrange(all(b), { ...filter, ...f }).map((p) => p.id);
    expect(ids({})).toEqual(["PB-2", "PB-1"]);
    expect(ids({ sort: "name" })).toEqual(["PB-2", "PB-1"]);
    expect(ids({ search: "CAKES" })).toEqual(["PB-1"]);
    expect(ids({ type: "Logo design" })).toEqual(["PB-2"]);
    expect(ids({ status: "done" })).toEqual(["PB-2"]);
    expect(ids({ shelf: "archived" })).toEqual([]);
  });
  it("names the status from what is open", () => {
    const s = summary({ work: { done: 2, of: 2 } });
    expect(statusOf(s, false, false)).toBe("done");
    expect(statusOf({ ...s, work: { done: 1, of: 2 } }, false, true)).toBe("progress");
    expect(statusOf({ ...s, work: { done: 0, of: 0 } }, false, false)).toBe("ready");
    expect(statusOf({ ...s, missing: ["Deadline"] }, true, false)).toBe("answers");
    expect(statusOf({ ...s, changes: ["x"] }, true, true)).toBe("changed");
  });
});
