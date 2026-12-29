import { useCallback, useEffect, useState } from "react";
import { changeTeam, known, loadTeam, type Known, type View } from "@/lib/team-client";
import { can, clientNotes, STATUSES, workKey, type Item } from "@/lib/team";

type Props = {
  projectId: string;
  title: string;
  items: Item[];
  /** Notes the client may see. They go into the next review link. */
  notes: string[];
  onNotes: (notes: string[]) => void;
};

export function TeamTab({ projectId, title, items, notes, onNotes }: Props) {
  const [list, setList] = useState<Known[]>([]);
  const [id, setId] = useState("");
  const [view, setView] = useState<View | null>(null);
  const [problem, setProblem] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const found = known();
    setList(found);
    setId(found[0]?.id ?? "");
  }, []);

  const take = useCallback((v: View) => {
    setView(v);
    const next = clientNotes(v.team, projectId);
    if (v.team.boards.some((b) => b.id === projectId) && JSON.stringify(next) !== JSON.stringify(notes)) onNotes(next);
  }, [projectId, notes, onNotes]);

  useEffect(() => {
    if (!id) return;
    setProblem("");
    loadTeam(id).then(take, (e: Error) => { setView(null); setProblem(e.message); });
    // Load again only when another workspace is chosen.
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const role = view?.team.members.find((m) => m.id === view.me)?.role;
  const board = view?.team.boards.find((b) => b.id === projectId);

  async function share() {
    setBusy(true);
    setProblem("");
    setDone("");
    try {
      take(await changeTeam(id, { op: "publish", project: projectId, title: title.slice(0, 200) || "Project", items }));
      setDone("The team can see it now.");
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "We couldn't share it.");
    }
    setBusy(false);
  }

  if (!list.length) {
    return (
      <div className="sheet page">
        <h2>Team</h2>
        <p>Make or join a workspace first. Then you can share this project with your team.</p>
        <p><a className="btn" href="/team">Open Team</a></p>
      </div>
    );
  }

  return (
    <div className="sheet page">
      <h2>Team</h2>
      <label className="field-block">Workspace
        <select value={id} onChange={(e) => setId(e.target.value)}>{list.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select>
      </label>
      <p className="error" role="alert">{problem}</p>
      {view && (
        <>
          <p className="soft">
            Sharing sends this project&apos;s title, requirements, deliverables and open questions to the server.
            The client&apos;s messages and your risks stay in this browser. Teammates can&apos;t edit your brief.
          </p>
          {role && can(role, "publish")
            ? <div className="actions"><button className="btn" type="button" disabled={busy} onClick={() => void share()}>{board ? "Update the team board" : "Share with the team"}</button></div>
            : <p className="notice">Only the owner or a manager can share a project.</p>}
          <p role="status">{done}</p>
          {board && (
            <>
              <h3>On the board</h3>
              <ul className="plain">
                {board.items.map((i) => {
                  const work = view.team.work[workKey(projectId, i.key)];
                  return <li key={i.key}>{i.title}: {view.team.members.find((m) => m.id === work?.assignee)?.name ?? "no owner"}, {STATUSES[work?.status ?? "todo"].toLowerCase()}</li>;
                })}
              </ul>
              <p>{notes.length ? `${notes.length} ${notes.length === 1 ? "note" : "notes"} marked for the client will go into your next review link.` : "No notes are marked for the client."}</p>
            </>
          )}
          <p><a href="/team">Assign work and write notes</a></p>
        </>
      )}
    </div>
  );
}
