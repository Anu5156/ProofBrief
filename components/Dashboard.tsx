import { useEffect, useState } from "react";
import { checkShare, type Share } from "@/lib/share";
import { when } from "@/lib/project";
import { arrange, percent, SORTS, STATUSES, type Filter, type Saved, type Sort, type Status } from "@/lib/workspace";
import { Backup } from "./Backup";
import { Dialog } from "./Dialog";
import { Feedback } from "./Feedback";
import { toast } from "./Toasts";
import { Privacy } from "./Privacy";
import { Logo } from "./Logo";

type Props = {
  projects: Saved[];
  onOpen: (id: string) => void;
  onNew: () => void;
  onArchive: (id: string, archived: boolean) => void;
  onDelete: (id: string) => void;
  onEverything: () => void;
  onTeam: () => void;
};

const GROUPS = [
  ["questions", "Unresolved questions"], ["confirmed", "Confirmed requirements"], ["unclear", "Unclear requirements"], ["missing", "Missing requirements"],
  ["approvals", "Pending approvals"], ["replies", "Client replies to look at"], ["changes", "New scope changes"], ["contradictions", "Unresolved contradictions"],
] as const;
const TOTALS = [["questions", "Unresolved questions"], ["approvals", "Pending approvals"], ["changes", "New scope changes"], ["contradictions", "Contradictions"]] as const;

export function Dashboard({ projects, onOpen, onNew, onArchive, onDelete, onEverything, onTeam }: Props) {
  const [privacy, setPrivacy] = useState(false);
  const [f, setFilter] = useState<Filter>({ search: "", status: "all", type: "", shelf: "active", sort: "recent" });
  const [deleting, setDeleting] = useState<Saved | null>(null);
  /** Projects whose review link has replies that haven't been opened yet. */
  const [arrived, setArrived] = useState<Record<string, number>>({});
  useEffect(() => {
    let gone = false;
    for (const p of projects.filter((x) => !x.archived)) {
      for (const link of (p.state as { links?: Share[] }).links ?? []) {
        if (Date.parse(link.expiresAt) + 7 * 86_400_000 < Date.now()) continue;
        checkShare(link).then((v) => {
          const more = v.responses.length - link.responses.length;
          if (!gone && more > 0) setArrived((a) => ({ ...a, [link.id]: more }));
        }, () => { /* Offline, or removed from the server. */ });
      }
    }
    return () => { gone = true; };
  }, [projects]);
  const fresh = (p: Saved) => ((p.state as { links?: Share[] }).links ?? []).reduce((n, l) => n + (arrived[l.id] ?? 0), 0);
  const set = (patch: Partial<Filter>) => setFilter((x) => ({ ...x, ...patch }));

  const active = projects.filter((p) => !p.archived);
  const archived = projects.length - active.length;
  const shown = arrange(projects, f);
  const types = [...new Set(projects.map((p) => p.summary.type))].sort();
  const recent = active.flatMap((p) => p.summary.activity.map((a) => ({ ...a, id: p.id, title: p.summary.title }))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8);

  return (
    <>
      <header className="bar">
        <Logo />
        <span className="bar-actions">
          <button className="btn ghost" type="button" onClick={onTeam}>Team</button>
          <a className="btn ghost" href="/insights">Insights</a>
          <button className="btn ghost" type="button" onClick={() => setPrivacy(true)}>Privacy</button>
          <button className="btn" type="button" onClick={onNew}>New project</button>
        </span>
      </header>
      <main className="dash">
        <h1>Your projects</h1>
        <p className="soft">Saved in this browser. A copy goes to the server only when you make a review link or share with a team. On a shared computer, delete projects when you finish.</p>

        {projects.length === 0 ? (
          <div className="sheet page">
            <h2>No projects yet</h2>
            <p>Paste a client&apos;s message to make your first one.</p>
            <div className="actions"><button className="btn" type="button" onClick={onNew}>New project</button></div>
          </div>
        ) : (
          <>
            <ul className="totals" aria-label="Totals for active projects">
              <li><b>{active.length}</b> Active {active.length === 1 ? "project" : "projects"}</li>
              {TOTALS.map(([key, label]) => <li key={key}><b>{active.reduce((n, p) => n + (p.summary[key]?.length ?? 0), 0)}</b> {label}</li>)}
            </ul>

            <form className="sheet dash-filters" role="search" onSubmit={(e) => e.preventDefault()}>
              <label>Search<input type="search" value={f.search} placeholder="Name, id or client's words" onChange={(e) => set({ search: e.target.value })} /></label>
              <label>Status<select value={f.status} onChange={(e) => set({ status: e.target.value as Status | "all" })}>
                <option value="all">Any status</option>
                {Object.entries(STATUSES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select></label>
              <label>Type<select value={f.type} onChange={(e) => set({ type: e.target.value })}>
                <option value="">Any type</option>
                {types.map((t) => <option key={t} value={t}>{t}</option>)}
              </select></label>
              <label>Sort by<select value={f.sort} onChange={(e) => set({ sort: e.target.value as Sort })}>
                {Object.entries(SORTS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select></label>
              <div className="switch" role="group" aria-label="Shelf">
                <button type="button" aria-pressed={f.shelf === "active"} onClick={() => set({ shelf: "active" })}>Active ({active.length})</button>
                <button type="button" aria-pressed={f.shelf === "archived"} onClick={() => set({ shelf: "archived" })}>Archived ({archived})</button>
              </div>
            </form>

            <p className="soft" role="status">{shown.length} {shown.length === 1 ? "project" : "projects"} shown</p>

            <ul className="projects">
              {shown.map((p) => {
                const s = p.summary;
                const done = percent(s.work);
                return (
                  <li key={p.id} className="sheet card">
                    <div className="card-head">
                      <h2><button type="button" onClick={() => onOpen(p.id)}>{s.title}</button></h2>
                      <span className="state" data-s={s.status}>{STATUSES[s.status]}</span>
                    </div>
                    <p className="soft">{s.type} · {p.id} · changed <time dateTime={p.updatedAt}>{when(p.updatedAt)}</time></p>
                    {fresh(p) > 0 && <p className="good" role="status">New reply from your client. Open the project to read it.</p>}
                    <dl className="facts">
                      <div><dt>Readiness</dt><dd>{s.readiness} of 100</dd></div>
                      <div><dt>Progress</dt><dd>{s.work.of ? <><progress max={100} value={done} aria-label={`Progress of ${s.title}`} /> {s.work.done} of {s.work.of} done</> : "No work listed yet"}</dd></div>
                      <div><dt>Requirements</dt><dd>{s.confirmed.length} confirmed, {s.unclear.length} unclear, {s.missing.length} missing</dd></div>
                      <div><dt>Waiting</dt><dd>{s.questions.length} questions, {s.approvals.length} approvals{!!s.replies?.length && `, ${s.replies.length} replies to look at`}</dd></div>
                      <div><dt>Changes</dt><dd>{s.changes.length} scope {s.changes.length === 1 ? "change" : "changes"}, {s.contradictions.length} {s.contradictions.length === 1 ? "contradiction" : "contradictions"}</dd></div>
                      <div><dt>Risks</dt><dd>{s.risks.high} high, {s.risks.medium} medium, {s.risks.low} low</dd></div>
                    </dl>
                    <details>
                      <summary>See what is open and settled</summary>
                      {GROUPS.map(([key, label]) => (s[key]?.length ?? 0) > 0 && (
                        <section key={key}>
                          <h3>{label} ({s[key]!.length})</h3>
                          <ul>{s[key]!.map((x, i) => <li key={i}>{x}</li>)}</ul>
                        </section>
                      ))}
                      {s.risks.top.length > 0 && <section><h3>Biggest risks</h3><ul>{s.risks.top.map((x, i) => <li key={i}>{x}</li>)}</ul></section>}
                    </details>
                    <div className="actions">
                      <button className="btn" type="button" aria-label={`Open ${s.title}`} onClick={() => onOpen(p.id)}>Open</button>
                      <button className="btn quiet" type="button" aria-label={`${p.archived ? "Restore" : "Archive"} ${s.title}`} onClick={() => { onArchive(p.id, !p.archived); toast(p.archived ? "Project restored." : "Project archived."); }}>{p.archived ? "Restore" : "Archive"}</button>
                      <button className="link" type="button" aria-label={`Delete ${s.title}`} onClick={() => setDeleting(p)}>Delete</button>
                    </div>
                  </li>
                );
              })}
            </ul>

            {f.shelf === "active" && recent.length > 0 && (
              <section className="sheet page recent" aria-labelledby="recent">
                <h2 id="recent">Recent activity</h2>
                <ul>
                  {recent.map((a, i) => (
                    <li key={i}>
                      <time dateTime={a.at}>{when(a.at)}</time>
                      <span><button className="link" type="button" onClick={() => onOpen(a.id)}>{a.title}</button> {a.text}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
      <footer className="foot"><Backup /><Feedback /></footer>

      {privacy && <Privacy projects={projects} onExpire={(ids) => ids.forEach(onDelete)} onEverything={() => { setPrivacy(false); onEverything(); }} onClose={() => setPrivacy(false)} />}

      {deleting && (
        <Dialog title="Delete this project?" onClose={() => setDeleting(null)}>
          <p><strong>{deleting.summary.title}</strong> and its messages, brief and history will be deleted from this browser. You can&apos;t undo this.</p>
          {!deleting.archived && <p className="soft">To keep it out of the way instead, archive it.</p>}
          <div className="actions">
            <button className="btn" type="button" onClick={() => { onDelete(deleting.id); setDeleting(null); toast("Project deleted."); }}>Delete for good</button>
            <button className="btn quiet" type="button" onClick={() => setDeleting(null)}>Keep it</button>
          </div>
        </Dialog>
      )}
    </>
  );
}
