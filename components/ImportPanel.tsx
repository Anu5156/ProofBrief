import { useMemo, useState } from "react";
import { fit, read, senders, withoutRepeats, type Part } from "@/lib/ingest";
import { newMessage, when, type Message } from "@/lib/project";

/** Files and chat exports. Only the client's messages may count as the client's words, so the user says who that is. */
export function ImportPanel({ pasted, busy, onUse }: { pasted: string; busy: boolean; onUse: (messages: Message[]) => void }) {
  const [files, setFiles] = useState<{ name: string; parts: Part[] }[]>([]);
  const [client, setClient] = useState<string[]>([]);
  const [problem, setProblem] = useState("");
  const [reading, setReading] = useState(false);

  async function add(list: FileList | null) {
    setProblem("");
    setReading(true);
    for (const file of Array.from(list ?? []).slice(0, 5)) {
      const form = new FormData();
      form.set("file", file);
      const response = await fetch("/api/extract", { method: "POST", body: form }).catch(() => null);
      const body = (await response?.json().catch(() => null)) as { text?: string; error?: string } | null;
      if (!response?.ok || !body?.text) setProblem(`${file.name}: ${body?.error ?? "We couldn't reach the server."}`);
      else setFiles((all) => [...all.filter((f) => f.name !== file.name), { name: file.name, parts: read(body.text!).parts }]);
    }
    setReading(false);
  }

  const chat = useMemo(() => {
    const found = read(pasted);
    return found.kind === "whatsapp" ? found.parts : [];
  }, [pasted]);
  const all = files.length ? files.flatMap((f) => f.parts) : chat;
  const names = senders(all);
  const mine = all.filter((p) => !p.sender || client.includes(p.sender) || names.length === 1);
  const { parts: unique, repeats } = withoutRepeats(mine);
  const ready = fit(unique);

  return (
    <div className="import">
      <label className="field-block">Or add files: chat export, email, PDF or Word
        <input type="file" multiple accept=".txt,.eml,.pdf,.docx" disabled={busy || reading} onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
      </label>
      <p className="error" role="alert">{problem}</p>
      {reading && <p role="status">Reading the file…</p>}
      {files.length > 0 && (
        <ul className="plain">{files.map((f) => <li key={f.name}>{f.name} <button className="link" type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((l) => l.filter((x) => x !== f))}>Remove</button></li>)}</ul>
      )}
      {all.length > 0 && (
        <div className="import-found">
          {!files.length && <p><b>This looks like a chat export.</b></p>}
          {names.length > 1 && (
            <fieldset>
              <legend>Who is the client? Other people&apos;s messages are left out.</legend>
              {names.map((n) => (
                <label key={n} className="choice"><input type="checkbox" checked={client.includes(n)} onChange={(e) => setClient((c) => (e.target.checked ? [...c, n] : c.filter((x) => x !== n)))} /> {n}</label>
              ))}
            </fieldset>
          )}
          <p role="status">
            {ready.parts.length} {ready.parts.length === 1 ? "message" : "messages"} ready.
            {repeats > 0 && ` ${repeats} repeated ${repeats === 1 ? "one was" : "ones were"} skipped.`}
            {ready.leftOut > 0 && ` ${ready.leftOut} older ones don't fit and are left out.`}
          </p>
          <ol className="preview">{ready.parts.slice(0, 3).map((p, i) => <li key={i}>{p.receivedAt && <span className="soft">{when(p.receivedAt)}: </span>}{p.text.slice(0, 120)}{p.text.length > 120 && "…"}</li>)}</ol>
          <button className="btn quiet" type="button" disabled={busy || !ready.parts.length} onClick={() => onUse(ready.parts.map((p) => newMessage(p.text, "chat", p.receivedAt)))}>Check these messages</button>
        </div>
      )}
    </div>
  );
}
