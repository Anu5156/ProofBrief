import { useEffect, useMemo, useState } from "react";
import { EXAMPLES } from "@/lib/example";
import { aiAllowed, setAi } from "@/lib/consent";
import { checkInput, type InputProblem } from "@/lib/input";
import { detectLanguage } from "@/lib/language";
import { detectTemplate } from "@/lib/template-data";
import { localNow, MAX_CHARS, MAX_TOTAL, newMessage, type Message, type Project, type Source } from "@/lib/project";
import { DetailsFields, SourceFields, type Details, type TypeList } from "./Fields";
import { About, FirstTime } from "./About";
import { Feedback } from "./Feedback";
import { Gem } from "./Gem";
import { ImportPanel } from "./ImportPanel";
import { Logo } from "./Logo";

const isExample = (text: string) => EXAMPLES.some((e) => e.text === text);

export function PasteScreen({ saved, onProjects, types, onTypes, onStart, onDemo }: { saved: number; onProjects: () => void; types: TypeList; onTypes: (id: string) => void; onStart: (messages: Message[], details: Partial<Project>) => Promise<void>; onDemo: () => Promise<void> }) {
  const [text, setText] = useState("");
  const [previous, setPrevious] = useState("");
  const [details, setDetails] = useState<Details>({ title: "", template: "auto", language: "auto" });
  const [source, setSource] = useState<Source>("chat");
  const [receivedAt, setReceivedAt] = useState("");
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<InputProblem | null>(null);
  /** Later messages of the same conversation, if the user adds them. */
  const [more, setMore] = useState<string[]>([]);
  const [ai, setAiChoice] = useState(false);
  useEffect(() => setAiChoice(aiAllowed()), []);

  // Set after loading, because the server doesn't know the visitor's clock.
  useEffect(() => setReceivedAt(localNow()), []);

  const detected = useMemo(
    () => (text.trim() ? { template: detectTemplate(text, types.all), language: detectLanguage(text) } : null),
    [text, types.all],
  );

  /** Swaps the text, and offers Undo if the user's own words would be lost. */
  function replace(next: string) {
    setPrevious(text.trim() && !isExample(text) ? text : "");
    setText(next);
    setProblem(null);
  }

  async function check(anyway = false) {
    const found = checkInput(text);
    if (found && !(anyway && found.canContinue)) {
      setProblem(found);
      return;
    }
    const rest = more.filter((t) => t.trim());
    if ([text, ...rest].join("").length > MAX_TOTAL) {
      setProblem({ message: "Together the messages are too long. Use 30,000 characters at most.", canContinue: false });
      return;
    }
    setProblem(null);
    setLoading(true);
    try {
      await onStart([newMessage(text, source, receivedAt), ...rest.map((t) => newMessage(t, source, receivedAt))], details);
    } catch (e) {
      setProblem({ message: e instanceof Error ? e.message : "Something went wrong. Try again.", canContinue: false });
      setLoading(false);
    }
  }

  return (
    <>
      <header className="bar">
        <Logo />
        {saved > 0 && <button className="btn ghost" type="button" onClick={onProjects}>Your projects ({saved})</button>}
      </header>
      <FirstTime />
      <main className="paste">
        <div className="pitch">
          <h1>Know what your client really said</h1>
          <p className="lead" id="paste-help">
            Paste their message. Every point comes back with proof, or with the question to ask.
          </p>
          <dl className="legend">
            <div>
              <dt><Gem status="confirmed" /> Confirmed</dt>
              <dd>They said it plainly. You see their exact words.</dd>
            </div>
            <div>
              <dt><Gem status="unclear" /> Unclear</dt>
              <dd>They said it, but it could mean different things.</dd>
            </div>
            <div>
              <dt><Gem status="missing" /> Missing</dt>
              <dd>They never said it, so you should ask.</dd>
            </div>
          </dl>
        </div>

        <form
          className="sheet"
          aria-busy={loading}
          onSubmit={(e) => {
            e.preventDefault();
            check();
          }}
        >
          <label className="big" htmlFor="request">Client&apos;s message</label>
          {loading ? (
            <div className="reading">
              <p>{text}</p>
              <span className="lamp" />
            </div>
          ) : (
            <textarea
              id="request"
              value={text}
              maxLength={MAX_CHARS}
              placeholder="Paste a chat message or email here"
              aria-describedby="paste-help paste-error"
              aria-invalid={problem ? true : undefined}
              onChange={(e) => {
                setText(e.target.value);
                setPrevious("");
                setProblem(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  check();
                }
              }}
            />
          )}
          <div className="under">
            <span role="status">
              {loading ? "Checking every quote against the message…"
                : detected ? detected.language.unsupported ? "Language not supported yet" : `Language: ${detected.language.label}. Type: ${details.template === "auto" ? detected.template.name : (types.all.find((t) => t.id === details.template)?.name ?? "")}`
                : "English, Hindi, Kannada or a mix"}
            </span>
            <span className="tools">
              {previous && (
                <button className="link" type="button" onClick={() => { setText(previous); setPrevious(""); }}>Undo</button>
              )}
              {text && !loading && (
                <button className="link" type="button" aria-label="Clear the message" onClick={() => replace("")}>Clear</button>
              )}
              <span>{text.length.toLocaleString("en-IN")} of {MAX_CHARS.toLocaleString("en-IN")}</span>
            </span>
          </div>
          <div className="error" id="paste-error" role="alert">
            {problem?.message}{" "}
            {problem?.canContinue && (
              <button className="link" type="button" onClick={() => check(true)}>Check it anyway</button>
            )}
          </div>
          {more.map((value, i) => (
            <div key={i} className="more-message">
              <label className="field-block">Message {i + 2} from the client
                <textarea rows={3} maxLength={MAX_CHARS} value={value} disabled={loading} onChange={(e) => setMore((list) => list.map((t, n) => (n === i ? e.target.value : t)))} />
              </label>
              <button className="link" type="button" disabled={loading} aria-label={`Remove message ${i + 2}`} onClick={() => setMore((list) => list.filter((_, n) => n !== i))}>Remove</button>
            </div>
          ))}
          {text.trim() && more.length < 5 && !loading && (
            <p><button className="link" type="button" onClick={() => setMore((list) => [...list, ""])}>Add another message</button></p>
          )}
          <ImportPanel pasted={text} busy={loading} onUse={(messages) => { setLoading(true); setProblem(null); onStart(messages, details).catch((e) => { setLoading(false); setProblem({ message: e instanceof Error ? e.message : "Something went wrong. Try again.", canContinue: false }); }); }} />
          {loading && <progress className="working" aria-label="Analysis in progress" />}
          <div className="actions">
            <button className="btn" type="submit" disabled={loading}>
              {loading ? "Checking…" : "Check this request"}
            </button>
          </div>

          <p><button className="link" type="button" disabled={loading} onClick={() => { setLoading(true); onDemo().catch(() => { setLoading(false); setProblem({ message: "We couldn't open the demo. Try again.", canContinue: false }); }); }}>Open a demo project with sample data</button></p>

          <fieldset className="examples" disabled={loading}>
            <legend>Or try an example</legend>
            {EXAMPLES.map((e) => (
              <button key={e.name} type="button" className="chip" aria-pressed={text === e.text} onClick={() => replace(e.text)}>
                {e.name}
              </button>
            ))}
          </fieldset>

          <details className="more">
            <summary>Project details (optional)</summary>
            <DetailsFields
              value={details}
              types={types}
              onTypes={() => onTypes(details.template === "auto" ? (detected?.template.id ?? "website") : details.template)}
              detected={detected && { type: detected.template.name, language: detected.language.label }}
              onChange={(patch) => setDetails((d) => ({ ...d, ...patch }))}
            />
            <div className="details-fields">
              <SourceFields
                source={source}
                receivedAt={receivedAt}
                onChange={(p) => {
                  if (p.source) setSource(p.source);
                  if (p.receivedAt !== undefined) setReceivedAt(p.receivedAt);
                }}
              />
            </div>
          </details>

          <label className="choice consent">
            <input type="checkbox" checked={ai} onChange={(e) => { setAiChoice(e.target.checked); setAi(e.target.checked); }} /> Let Google&apos;s Gemini AI read the text
          </label>
          <p className="privacy">
            <strong>Before you tick it:</strong> the text goes to Google, which may use it to improve its products.
            We hide phone numbers, email addresses, ID and card numbers and keys first, but not names.
            Without the tick, only our own rules read it. Projects are saved in this browser.
          </p>
        </form>
      </main>
      <About />
      <footer className="foot"><Feedback /></footer>
    </>
  );
}
