import { useState } from "react";
import { aiAllowed, expired, KEEP_DAYS, keepDays, setAi, setKeepDays } from "@/lib/consent";
import type { Saved } from "@/lib/workspace";
import { Dialog } from "./Dialog";

type Props = { projects: Saved[]; onExpire: (ids: string[]) => void; onEverything: () => void; onClose: () => void };

export function Privacy({ projects, onExpire, onEverything, onClose }: Props) {
  const [ai, setAiChoice] = useState(aiAllowed);
  const [days, setDays] = useState(keepDays);
  const [asking, setAsking] = useState<"" | "keep" | "all">("");
  const old = expired(projects, days);

  function save(next: number) {
    setKeepDays(next);
    setDays(next);
    setAsking("");
  }
  function choose(next: number) {
    // Choosing a shorter time can delete projects at once, so say how many first.
    if (expired(projects, next).length) {
      setDays(next);
      setAsking("keep");
    } else save(next);
  }

  return (
    <Dialog title="Privacy and data" onClose={onClose}>
      <label className="choice"><input type="checkbox" checked={ai} onChange={(e) => { setAiChoice(e.target.checked); setAi(e.target.checked); }} /> Let Google&apos;s Gemini AI read text and translate</label>
      <ul>
        <li>Projects stay in this browser.</li>
        <li>With the AI on, message text goes to Google. Phone numbers, email addresses, ID and card numbers and keys are hidden first. Names are not.</li>
        <li>A review link or a team board puts a copy of what you share on this app&apos;s server.</li>
      </ul>
      <label className="field-block">Delete projects I haven&apos;t changed for
        <select value={days} onChange={(e) => choose(Number(e.target.value))}>
          {KEEP_DAYS.map((d) => <option key={d} value={d}>{d ? `${d} days` : "Never"}</option>)}
        </select>
      </label>
      {asking === "keep" && (
        <div role="alert">
          <p className="warn">This deletes {old.length} {old.length === 1 ? "project" : "projects"} now: {old.map((p) => p.summary.title).join(", ")}. You can&apos;t undo it.</p>
          <div className="actions">
            <button className="btn" type="button" onClick={() => { onExpire(old.map((p) => p.id)); save(days); }}>Delete and keep this setting</button>
            <button className="btn quiet" type="button" onClick={() => { setDays(keepDays()); setAsking(""); }}>Cancel</button>
          </div>
        </div>
      )}
      {asking === "all" ? (
        <div role="alert">
          <p className="warn">This deletes every project, your project types and your choices from this browser, and your review links from the server, and signs you out of team workspaces. A workspace itself is deleted by its owner. You can&apos;t undo it.</p>
          <div className="actions">
            <button className="btn" type="button" onClick={onEverything}>Delete everything</button>
            <button className="btn quiet" type="button" onClick={() => setAsking("")}>Keep my data</button>
          </div>
        </div>
      ) : <p><button className="link" type="button" onClick={() => setAsking("all")}>Delete all my data…</button></p>}
      <div className="actions"><button className="btn quiet" type="button" onClick={onClose}>Close</button></div>
    </Dialog>
  );
}
