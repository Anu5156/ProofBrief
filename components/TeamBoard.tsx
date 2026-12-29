import { useState, type FormEvent } from "react";
import { when } from "@/lib/project";
import { Confirm } from "./Confirm";
import { can, KINDS, STATUSES, workKey, type Board, type Item, type Kind, type Status } from "@/lib/team";
import type { View } from "@/lib/team-client";

type Send = (op: Record<string, unknown>) => Promise<View | null>;

export function TeamBoard({ view, busy, send }: { view: View; busy: boolean; send: Send }) {
  const [chosen, setChosen] = useState("");
  const [onlyMine, setOnlyMine] = useState(false);
  const { team, me } = view;
  const role = team.members.find((m) => m.id === me)!.role;
  const board: Board | undefined = team.boards.find((b) => b.id === chosen) ?? team.boards[0];
  const people = team.members.filter((m) => !m.removed);
  const nameOf = (id: string) => people.find((m) => m.id === id)?.name ?? "";

  if (!board) {
    return (
      <section className="sheet page" aria-label="Board">
        <h2>Board</h2>
        <p>No project is shared yet. {can(role, "publish") ? "Open a project, go to its Team tab, and press Share with the team." : "The owner or a manager shares projects."}</p>
      </section>
    );
  }
  const items = board.items.filter((i) => !onlyMine || team.work[workKey(board.id, i.key)]?.assignee === me);
  const owned = people.map((m) => ({ m, n: board.items.filter((i) => team.work[workKey(board.id, i.key)]?.assignee === m.id).length }));
  const unowned = board.items.filter((i) => i.kind !== "task" && !nameOf(team.work[workKey(board.id, i.key)]?.assignee ?? "")).length;

  async function addTask(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const title = String(new FormData(form).get("title") ?? "").trim();
    if (title && (await send({ op: "task", project: board!.id, title }))) form.reset();
  }

  return (
    <section className="sheet page" aria-label="Board">
      <h2>Board</h2>
      <label className="field-block">Project
        <select value={board.id} onChange={(e) => setChosen(e.target.value)}>
          {team.boards.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
        </select>
      </label>
      <p className="soft">Shared {when(board.updatedAt)}. Who owns what: {owned.filter((o) => o.n).map((o) => `${o.m.name} ${o.n}`).join(", ") || "nobody yet"}. {unowned} without an owner.</p>
      <label className="choice"><input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> Show only my work</label>

      {(Object.keys(KINDS) as Kind[]).map((kind) => (
        <div key={kind}>
          <h3>{KINDS[kind]}</h3>
          <ul className="records">
            {items.filter((i) => i.kind === kind).map((i) => <Row key={`${board.id}/${i.key}`} board={board} item={i} view={view} busy={busy} send={send} />)}
          </ul>
          {items.every((i) => i.kind !== kind) && <p className="soft">None.</p>}
        </div>
      ))}
      {can(role, "task") && (
        <form onSubmit={addTask} className="field-block">
          <label className="field-block">New clarification task<input name="title" maxLength={300} placeholder="For example: ask which payment method they want" /></label>
          <div className="actions"><button className="btn quiet" type="submit" disabled={busy}>Add task</button></div>
        </form>
      )}
      <Talk board={board} item="" view={view} busy={busy} send={send} />
      {can(role, "publish") && (
        <p><Confirm label="Take this project off the board…" title={`Take “${board.title}” off the board?`} yes="Take it off" onYes={() => void send({ op: "unpublish", project: board.id })}>Its assignments and notes are deleted.</Confirm></p>
      )}
    </section>
  );
}

function Row({ board, item, view, busy, send }: { board: Board; item: Item; view: View; busy: boolean; send: Send }) {
  const { team, me } = view;
  const role = team.members.find((m) => m.id === me)!.role;
  const work = team.work[workKey(board.id, item.key)] ?? { assignee: "", status: "todo" as Status };
  const mayStatus = can(role, "status") && (role !== "member" || work.assignee === me);
  const people = team.members.filter((m) => !m.removed && m.role !== "viewer");

  return (
    <li className="record">
      <b>{item.title}</b>
      {item.detail && <p>{item.detail}</p>}
      <div className="tools">
        <label>Owner
          <select value={work.assignee} disabled={busy || !can(role, "assign")} onChange={(e) => void send({ op: "assign", project: board.id, item: item.key, member: e.target.value })}>
            <option value="">Nobody</option>
            {people.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        <label>Status
          <select value={work.status} disabled={busy || !mayStatus} onChange={(e) => void send({ op: "status", project: board.id, item: item.key, status: e.target.value })}>
            {Object.entries(STATUSES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </div>
      <Talk board={board} item={item.key} view={view} busy={busy} send={send} />
    </li>
  );
}

function Talk({ board, item, view, busy, send }: { board: Board; item: string; view: View; busy: boolean; send: Send }) {
  const role = view.team.members.find((m) => m.id === view.me)!.role;
  const [kind, setKind] = useState<"comment" | "note">("comment");
  const [client, setClient] = useState(false);
  const [text, setText] = useState("");
  const notes = view.team.notes.filter((n) => n.project === board.id && n.item === item);

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    if (await send({ op: "note", project: board.id, item, kind, text, client: kind === "note" && client })) {
      setText("");
      setClient(false);
    }
  }

  return (
    <details>
      <summary>{item ? "Comments and notes" : "Comments and notes on the whole project"} ({notes.length})</summary>
      <ul className="plain">
        {notes.map((n) => (
          <li key={n.id} className={n.client ? "shared-note" : undefined}>
            <b>{n.by}</b> <span className="soft">{when(n.at)}</span>{" "}
            <span className="tag">{n.client ? "Client can see this" : n.kind === "note" ? "Internal note" : "Internal comment"}</span>
            <p>{n.text}</p>
            {n.kind === "note" && can(role, "shareNote") && (
              <button className="link" type="button" onClick={() => void send({ op: "visibility", note: n.id, client: !n.client })}>{n.client ? "Make internal" : "Let the client see it"}</button>
            )}
          </li>
        ))}
      </ul>
      {can(role, "write") && (
        <form onSubmit={add}>
          <label className="field-block">Write
            <textarea value={text} maxLength={2000} rows={2} onChange={(e) => setText(e.target.value)} />
          </label>
          <label className="field-block">As
            <select value={kind} onChange={(e) => setKind(e.target.value as "comment" | "note")}>
              <option value="comment">Internal comment</option>
              <option value="note">Note</option>
            </select>
          </label>
          {kind === "note" && can(role, "shareNote") && (
            <label className="choice"><input type="checkbox" checked={client} onChange={(e) => setClient(e.target.checked)} /> The client can see this note in review links</label>
          )}
          <div className="actions"><button className="btn quiet" type="submit" disabled={busy || !text.trim()}>Add</button></div>
        </form>
      )}
    </details>
  );
}
