import { useState } from "react";
import { backup, restore } from "@/lib/backup";
import { download } from "@/lib/export";

export function Backup() {
  const [message, setMessage] = useState("");
  async function open(file: File | undefined) {
    if (!file) return;
    if (file.size > 10_000_000) return setMessage("That file is too big to be a backup.");
    try {
      const done = restore(localStorage, await file.text());
      if (done.added) return location.reload();
      setMessage(`Nothing new. ${done.kept} already here${done.refused ? `, ${done.refused} damaged` : ""}.`);
    } catch (e) {
      setMessage(e instanceof Error && e.message.startsWith("That file") ? e.message : "This browser couldn't save the backup. It may be full.");
    }
  }
  return (
    <section className="backup" aria-label="Backup">
      <button className="link" type="button" onClick={() => download("proofbrief-backup.json", backup(localStorage, new Date().toISOString()), "application/json")}>Download a backup</button>
      <label className="field-block">Restore from a backup<input type="file" accept=".json,application/json" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ""; }} /></label>
      <p className="soft" role="status">{message || "A backup holds your clients' messages and isn't encrypted. Keep it somewhere private."}</p>
    </section>
  );
}
