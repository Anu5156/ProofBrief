import { useState } from "react";
import { buildBrief, type BriefInput } from "@/lib/brief";
import { aiAllowed, setAi } from "@/lib/consent";
import { detectLanguage, LANGUAGES, type Language, type LanguageChoice } from "@/lib/language";
import { inOrder, type Message } from "@/lib/project";
import type { EditablePoint } from "@/lib/points";
import { checkQuotes, findAmbiguity, layOut, textsOf, translatedText, type Translated } from "@/lib/translate";
import { CopyButton } from "./CopyButton";

type Props = {
  input: BriefInput;
  messages: Message[];
  points: EditablePoint[];
  choice: LanguageChoice;
  asking: Language;
  busy: boolean;
  onChoice: (choice: LanguageChoice) => void;
};

export function LanguageTab({ input, messages, points, choice, asking, busy, onChoice }: Props) {
  const [to, setTo] = useState<Language>("hi");
  const [result, setResult] = useState<{ to: Language; brief: string; t: Translated } | null>(null);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState("");
  const [ai, setAiChoice] = useState(aiAllowed);

  const ordered = inOrder(messages);
  const brief = buildBrief(input);
  const stamp = JSON.stringify(brief);
  const quotes = checkQuotes(messages, points);
  const unclear = findAmbiguity(ordered);

  async function translate() {
    setWorking(true);
    setProblem("");
    const done = new Map<string, string>();
    if (ai) {
      const texts = [...new Set(textsOf(brief))];
      try {
        const response = await fetch("/api/translate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ to, ai: true, texts }) });
        const body = (await response.json()) as { texts?: (string | null)[]; error?: string };
        if (!response.ok || !body.texts) setProblem(body.error ?? "We couldn't translate it.");
        else body.texts.forEach((t, i) => t && done.set(texts[i], t));
      } catch {
        setProblem("We couldn't reach the server. Headings are translated; the rest stays as written.");
      }
    }
    setResult({ to, brief: stamp, t: layOut(brief, to, done) });
    setWorking(false);
  }

  return (
    <div className="sheet page">
      <h2>Language</h2>

      <section aria-label="Languages found">
        <h3>In the conversation</h3>
        <ul className="plain">
          {ordered.map((m, i) => <li key={m.id}>Message {i + 1}: {detectLanguage(m.text).label}</li>)}
        </ul>
        <label className="field-block">Write questions and messages in
          <select value={choice} disabled={busy} onChange={(e) => onChoice(e.target.value as LanguageChoice)}>
            <option value="auto">The client&apos;s language{choice === "auto" ? ` (${LANGUAGES[asking]})` : ""}</option>
            {Object.entries(LANGUAGES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </section>

      <section aria-label="Quote check">
        <h3>Quote check</h3>
        {quotes.wrong.length === 0
          ? <p className="good">{quotes.total} of {quotes.total} quotes are word for word in the original messages.</p>
          : <p className="warn">These quotes don&apos;t match the message any more: {quotes.wrong.join(", ")}.</p>}
        <p className="soft">Quotes are always kept in the language the client wrote them in.</p>
      </section>

      <section aria-label="Words to check">
        <h3>Words that are easy to get wrong</h3>
        {unclear.length === 0 ? <p>None found. That doesn&apos;t prove there are none.</p>
          : <ul>{unclear.map((x, i) => <li key={i}>“{x.word}” in message {x.message}: {x.why}</li>)}</ul>}
      </section>

      <section aria-label="Translate the brief">
        <h3>Translate the brief</h3>
        <label className="field-block">Into<select value={to} onChange={(e) => setTo(e.target.value as Language)}>{Object.entries(LANGUAGES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="choice"><input type="checkbox" checked={ai} onChange={(e) => { setAiChoice(e.target.checked); setAi(e.target.checked); }} /> Let Google&apos;s Gemini AI translate the text</label>
        <p className="soft">Names of tools, numbers, amounts and quotes are held back so they can&apos;t be changed. Without the AI, only our headings are translated.</p>
        <div className="actions"><button className="btn" type="button" disabled={working} onClick={() => void translate()}>{working ? "Translating…" : "Translate"}</button></div>
        <p className="error" role="alert">{problem}</p>
        {result && (
          <article className="report" aria-label="Translated brief" lang={result.to}>
            {result.brief !== stamp && <p className="warn" lang="en">The brief has changed since this translation. Translate again.</p>}
            <p className="meta" lang="en">
              {result.t.machine ? "Machine translation. Ask someone who reads the language to check it before you send it." : "Only the headings are translated."}
              {result.t.machine && result.t.kept > 0 && ` ${result.t.kept} ${result.t.kept === 1 ? "text was" : "texts were"} left as written because a term didn't come through.`}
            </p>
            <h1>{input.title}</h1>
            {result.t.lines.map((l, i) => (
              <div key={i}>
                {l.section !== result.t.lines[i - 1]?.section && <h2>{l.section}</h2>}
                <p>{l.name && <b>{l.name}: </b>}{l.value}</p>
              </div>
            ))}
          </article>
        )}
        {result && <div className="actions"><CopyButton label="Copy translation" text={translatedText(input.title, result.t)} /></div>}
      </section>
    </div>
  );
}
