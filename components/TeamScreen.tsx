"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { changeTeam, eraseTeam, forget, inviteLink, known, leaveTeam, loadTeam, openTeam, remember, type Known, type View } from "@/lib/team-client";
import { when } from "@/lib/project";
import { can, ROLES, type Role } from "@/lib/team";
import { Confirm } from "./Confirm";
import { CopyButton } from "./CopyButton";
import { toast } from "./Toasts";
import { Logo } from "./Logo";
import { TeamBoard } from "./TeamBoard";

const why = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

export function TeamScreen() {
  const [list, setList] = useState<Known[]>([]);
  const [view, setView] = useState<View | null>(null);
  const [invited, setInvited] = useState<{ id: string; token: string } | null>(null);
  const [recovery, setRecovery] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  const open = useCallback(async (id: string) => {
    setProblem("");
    try {
      const v = await loadTeam(id);
      remember(v.team);
      setView(v);
    } catch (e) {
      setProblem(why(e));
      setView(null);
    }
    setList(known());
  }, []);

  useEffect(() => {
    const read = () => {
      const [id, token] = (/^#join=(.+)$/.exec(window.location.hash)?.[1] ?? "").split(".");
      setList(known());
      if (id && token) {
        setInvited({ id, token });
        // The invite shouldn't stay in the address bar or the history.
        window.history.replaceState(null, "", window.location.pathname);
      } else if (known()[0]) void open(known()[0].id);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [open]);

  async function door(e: FormEvent<HTMLFormElement>, action: "create" | "join" | "recover") {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true);
    setProblem("");
    try {
      const made = await openTeam(
        action === "create" ? { action, name: f.name, you: f.you }
          : action === "join" ? { action, id: invited!.id, token: invited!.token, you: f.you }
            : { action, id: f.id.trim(), key: f.key.trim() },
      );
      remember(made.view.team);
      setList(known());
      setView(made.view);
      setInvited(null);
      setRecovery(made.recovery ?? "");
    } catch (error) {
      setProblem(why(error));
    }
    setBusy(false);
  }

  /** Every change goes to the server, which checks the role and sends back the workspace as it now is. */
  async function send(op: Record<string, unknown>): Promise<(View & { invite?: string }) | null> {
    if (!view) return null;
    setBusy(true);
    setProblem("");
    try {
      const next = await changeTeam(view.team.id, op);
      setView(next);
      return next;
    } catch (error) {
      setProblem(why(error));
      return null;
    } finally {
      setBusy(false);
    }
  }

  function closed(id: string) {
    forget(id);
    setView(null);
    setList(known());
  }

  return (
    <>
      <header className="bar">
        <Logo />
        <a className="btn ghost" href="/">Your projects</a>
      </header>
      <main className="team">
        <h1>{view ? view.team.name : "Team"}</h1>
        <p className="error" role="alert">{problem}</p>

        {invited && (
          <form className="sheet page" onSubmit={(e) => door(e, "join")}>
            <h2>Join the workspace</h2>
            <label className="field-block">Your name<input name="you" required maxLength={60} autoComplete="name" /></label>
            <p className="soft">Your team will see this name next to what you do. Your own projects are not shared.</p>
            <div className="actions"><button className="btn" type="submit" disabled={busy}>Join</button></div>
          </form>
        )}

        {recovery && view && (
          <div className="sheet page" role="status">
            <h2>Save your recovery key now</h2>
            <p>It is shown only once. It is how you get back in as owner from another browser.</p>
            <p><b>Workspace ID:</b> <code>{view.team.id}</code><br /><b>Recovery key:</b> <code>{recovery}</code></p>
            <div className="actions">
              <CopyButton label="Copy both" text={`Workspace ID: ${view.team.id}\nRecovery key: ${recovery}`} />
              <button className="btn quiet" type="button" onClick={() => setRecovery("")}>I saved it</button>
            </div>
          </div>
        )}

        {!invited && view && (
          <>
            {list.length > 1 && (
              <label className="field-block">Workspace
                <select value={view.team.id} onChange={(e) => void open(e.target.value)}>
                  {list.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
                </select>
              </label>
            )}
            <TeamBoard view={view} busy={busy} send={send} />
            <Members view={view} busy={busy} send={send} />
            <section className="sheet page" aria-label="Team activity">
              <h2>Team activity</h2>
              <ol className="plain">
                {view.team.audit.slice(-8).reverse().map((a, i) => <li key={i}><b>{a.by}</b>: {a.what} <span className="soft">{when(a.at)}</span></li>)}
              </ol>
              <details>
                <summary>Full audit history ({view.team.audit.length})</summary>
                <ol className="plain">
                  {[...view.team.audit].reverse().map((a, i) => <li key={i}>{when(a.at)}: <b>{a.by}</b> {a.what}</li>)}
                </ol>
              </details>
            </section>
            <p className="actions">
              <button className="link" type="button" onClick={() => void open(view.team.id)}>Refresh</button>
              <button className="link" type="button" onClick={() => void leaveTeam(view.team.id).then(() => closed(view.team.id), (e) => setProblem(why(e)))}>Sign out of this workspace</button>
              {can(view.team.members.find((m) => m.id === view.me)!.role, "delete") && (
                <Confirm label="Delete this workspace…" title={`Delete “${view.team.name}” for everyone?`} yes="Delete the workspace" onYes={() => void eraseTeam(view.team.id).then(() => { closed(view.team.id); toast("Workspace deleted."); }, (e) => setProblem(why(e)))}>
                  Its board, notes and history go. You can&apos;t undo it.
                </Confirm>
              )}
            </p>
          </>
        )}

        {!invited && (
          <details className="sheet page" open={!view}>
            <summary>{view ? "Make or recover another workspace" : "Make a workspace"}</summary>
            <form onSubmit={(e) => door(e, "create")}>
              <label className="field-block">Workspace name<input name="name" required maxLength={60} /></label>
              <label className="field-block">Your name<input name="you" required maxLength={60} autoComplete="name" /></label>
              <p className="soft">A workspace is saved on this app&apos;s server. No password is needed. Teammates join by a private invite link.</p>
              <div className="actions"><button className="btn" type="submit" disabled={busy}>Make workspace</button></div>
            </form>
            <details>
              <summary>I own a workspace and have its recovery key</summary>
              <form onSubmit={(e) => door(e, "recover")}>
                <label className="field-block">Workspace ID<input name="id" required maxLength={20} /></label>
                <label className="field-block">Recovery key<input name="key" required maxLength={80} autoComplete="off" /></label>
                <div className="actions"><button className="btn quiet" type="submit" disabled={busy}>Get back in</button></div>
              </form>
            </details>
          </details>
        )}
      </main>
    </>
  );
}

type Send = (op: Record<string, unknown>) => Promise<(View & { invite?: string }) | null>;

function Members({ view, busy, send }: { view: View; busy: boolean; send: Send }) {
  const [role, setRole] = useState<Role>("member");
  const [link, setLink] = useState<{ url: string; who: string } | null>(null);
  const mine = view.team.members.find((m) => m.id === view.me)!.role;
  const people = view.team.members.filter((m) => !m.removed);

  async function invite(member: string, who: string, as: Role) {
    const made = await send({ op: "invite", role: as === "owner" ? "member" : as, member });
    if (made?.invite) setLink({ url: inviteLink(view.team.id, made.invite, window.location.origin), who });
  }

  return (
    <section className="sheet page" aria-label="People">
      <h2>People</h2>
      <ul className="records">
        {people.map((m) => (
          <li key={m.id} className="record">
            <b>{m.name}</b>{m.id === view.me && " (you)"} <span className="tag">{ROLES[m.role]}</span>
            {can(mine, "members") && m.role !== "owner" && (
              <span className="tools">
                <select aria-label={`Role of ${m.name}`} value={m.role} disabled={busy} onChange={(e) => void send({ op: "role", member: m.id, role: e.target.value })}>
                  {(["manager", "member", "viewer"] as const).map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}
                </select>
                <button className="link" type="button" onClick={() => void invite(m.id, m.name, m.role)}>Sign-in link</button>
                <Confirm label="Remove" title={`Remove ${m.name}?`} yes="Remove them" onYes={() => void send({ op: "remove", member: m.id }).then((ok) => ok && toast(`${m.name} was removed.`))}>Their work becomes unassigned, and they lose access.</Confirm>
              </span>
            )}
          </li>
        ))}
      </ul>
      {can(mine, "invite") && (
        <>
          <h3>Invite someone</h3>
          <label className="field-block">Their role
            <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {(mine === "owner" ? (["manager", "member", "viewer"] as const) : (["member", "viewer"] as const)).map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}
            </select>
          </label>
          <p className="soft">Manager: shares projects, assigns work and invites. Member: updates their own work and writes comments and notes. Viewer: reads only.</p>
          <div className="actions"><button className="btn" type="button" disabled={busy} onClick={() => void invite("", "one new person", role)}>Make invite link</button></div>
        </>
      )}
      {link && (
        <div role="status">
          <p>Send this to <b>{link.who}</b> yourself. It works once, for 7 days. Anyone who has it can use it.</p>
          <p className="break"><code>{link.url}</code></p>
          <CopyButton label="Copy link" text={link.url} />
        </div>
      )}
    </section>
  );
}
