import { useState } from "react";
import { checkInput, type InputProblem } from "@/lib/input";
import { MAX_CHARS } from "@/lib/project";

/** A box for the client's words. Nothing is lost if the check fails. */
export function PasteBox({ id, label, placeholder, action, busy, onSend }: { id: string; label: string; placeholder: string; action: string; busy: boolean; onSend: (text: string) => Promise<void> }) {
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<InputProblem | null>(null);
  async function send(anyway = false) {
    const found = checkInput(text, true);
    if (found && !(found.canContinue && anyway)) return setProblem(found);
    setProblem(null);
    try {
      await onSend(text.trim());
      setText("");
    } catch (e) {
      setProblem({ message: e instanceof Error ? e.message : "Something went wrong. Try again.", canContinue: false });
    }
  }
  return (
    <form className="reply" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <label className="big" htmlFor={id}>{label}</label>
      <textarea id={id} rows={5} maxLength={MAX_CHARS} value={text} placeholder={placeholder} onChange={(e) => { setText(e.target.value); setProblem(null); }} />
      <p className="error" role="alert">
        {problem?.message} {problem?.canContinue && <button className="link" type="button" onClick={() => send(true)}>Read it anyway</button>}
      </p>
      <button className="btn" type="submit" disabled={busy}>{busy ? "Reading…" : action}</button>
    </form>
  );
}
