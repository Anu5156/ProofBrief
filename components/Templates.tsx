import { useId, useRef, useState, type ReactNode } from "react";
import { askedFor, decision, DECISION_IDS, type DecisionId } from "@/lib/engine/checklist";
import { ask } from "@/lib/engine/phrases";
import { KINDS } from "@/lib/dependencies";
import { download } from "@/lib/export";
import { LANGUAGES, type Language } from "@/lib/language";
import { CATEGORIES, CATEGORY_IDS, type Category } from "@/lib/project";
import { SEVERITIES } from "@/lib/risks";
import { copyOf, isExtra, LEVELS, readFile, refName, templateSchema, type Check, type Template } from "@/lib/template";
import { Dialog } from "./Dialog";

type Props = {
  all: Template[];
  /** Ids of the user's own templates, and of built-in ones that the user changed. */
  mine: string[];
  builtIn: string[];
  start: string;
  onSave: (t: Template) => void;
  /** Deletes the user's own one, or brings back the original. */
  onDrop: (id: string) => void;
  onClose: () => void;
};
const newId = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
const LEVEL_NAMES = { critical: "Critical", important: "Important", optional: "Optional" } as const;
const split = (s: string, by: RegExp) => s.split(by).map((x) => x.trim()).filter(Boolean);

export function Templates({ all, mine, builtIn, start, onSave, onDrop, onClose }: Props) {
  const [id, setId] = useState(all.some((t) => t.id === start) ? start : all[0].id);
  const saved = all.find((t) => t.id === id) ?? all[0];
  const [draft, setDraft] = useState(saved);
  const [language, setLanguage] = useState<Language>("en");
  const [message, setMessage] = useState("");
  const [sure, setSure] = useState<"" | "drop" | "close">("");
  const file = useRef<HTMLInputElement>(null);
  const uid = useId();
  const own = !builtIn.includes(draft.id);
  const isNew = !all.some((t) => t.id === draft.id);
  const dirty = isNew || JSON.stringify(draft) !== JSON.stringify(saved);

  const open = (t: Template, text = "") => { setId(t.id); setDraft(t); setMessage(text); setSure(""); };
  const edit = (patch: Partial<Template>) => { setDraft((d) => ({ ...d, ...patch })); setMessage(""); setSure(""); };
  const close = () => (dirty && sure !== "close" ? setSure("close") : onClose());
  function save() {
    const t = templateSchema.safeParse(draft);
    if (!t.success) return setMessage("Some boxes are empty or too long. Fill them in, or remove that line.");
    onSave(t.data);
    open(t.data, "Saved. New requests use it from now on.");
  }
  async function read(f: File | undefined) {
    if (!f) return;
    const t = f.size < 200_000 ? readFile(await f.text(), `own-${newId()}`) : null;
    if (t) open(t, "This is a copy of the file. Look through it, then save it.");
    else setMessage("This file isn't a ProofBrief template.");
    if (file.current) file.current.value = "";
  }

  return (
    <Dialog title="Project types" onClose={close} wide>
      <p>A project type decides what ProofBrief asks and suggests. It never decides what the client said.</p>
      <div className="tpl-bar">
        <label>Project type
          <select value={draft.id} disabled={dirty} onChange={(e) => open(all.find((t) => t.id === e.target.value)!)}>
            {isNew && <option value={draft.id}>{draft.name || "New type"}</option>}
            <TemplateOptions all={all} mine={mine} builtIn={builtIn} />
          </select>
        </label>
        <button className="btn quiet" type="button" disabled={dirty} onClick={() => open(copyOf(draft, `own-${newId()}`))}>Make a copy</button>
        <button className="btn quiet" type="button" disabled={dirty} onClick={() => open({ ...copyOf(all.find((t) => t.id === "custom") ?? draft, `own-${newId()}`, "My project type"), about: "" })}>New type</button>
        <button className="link" type="button" disabled={dirty} onClick={() => download(`${draft.name.replace(/[^\p{L}\p{N}]+/gu, "-")}.json`, JSON.stringify(draft, null, 2), "application/json")}>Save as a file</button>
        <button className="link" type="button" disabled={dirty} onClick={() => file.current?.click()}>Open a file</button>
        <input ref={file} type="file" accept=".json,application/json" hidden aria-label="Template file" onChange={(e) => read(e.target.files?.[0])} />
      </div>
      <p className="soft">{draft.about}{!own && mine.includes(draft.id) ? " You changed this type." : ""}</p>

      <form key={draft.id} noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Part name="Name" open={isNew}>
          <div className="tpl-grid">
            <label>Name<input value={draft.name} maxLength={60} onChange={(e) => edit({ name: e.target.value })} /></label>
            <label>Starts from<select value={draft.base} disabled={!own} onChange={(e) => edit({ base: e.target.value as Category })}>{CATEGORY_IDS.map((c) => <option key={c} value={c}>{CATEGORIES[c].name}</option>)}</select></label>
            <label className="wide">What is it for?<input value={draft.about} maxLength={200} onChange={(e) => edit({ about: e.target.value })} /></label>
            {own && <label className="wide">Choose it when the message says (words with commas)<Words value={draft.detect} onChange={(detect) => edit({ detect })} /></label>}
          </div>
        </Part>
        <Questions t={draft} language={language} onLanguage={setLanguage} edit={edit} />
        <Part name={`Suggested deliverables (${draft.deliverables.length})`}>
          <label htmlFor={`${uid}d`}>One on each line. You see them in Delivery, and decide which ones to suggest to the client.</label>
          <Lines id={`${uid}d`} value={draft.deliverables} onChange={(deliverables) => edit({ deliverables })} />
        </Part>
        <Part name={`Typical dependencies (${draft.links.length})`}>
          {draft.links.map((l, i) => {
            const set = (patch: Partial<typeof l>) => edit({ links: draft.links.map((x, n) => (n === i ? { ...x, ...patch } : x)) });
            return (
              <Line key={i} name={`dependency ${i + 1}`} onRemove={() => edit({ links: draft.links.filter((_, n) => n !== i) })}>
                <label>This<Ref t={draft} value={l.from} onChange={(from) => set({ from })} /></label>
                <label>needs this first<Ref t={draft} value={l.to} onChange={(to) => set({ to })} /></label>
                <label>Kind<select value={l.kind} onChange={(e) => set({ kind: e.target.value as typeof l.kind })}>{Object.entries(KINDS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
                <label className="wide">Why?<input value={l.why} maxLength={200} onChange={(e) => set({ why: e.target.value })} /></label>
              </Line>
            );
          })}
          <button className="link add-line" type="button" onClick={() => edit({ links: [...draft.links, { from: "features", to: "project", kind: "basis", why: "" }] })}>Add a dependency</button>
        </Part>
        <Part name={`Acceptance criteria (${draft.criteria.length})`}>
          <p className="soft">They appear as proposed once the point is confirmed. Only the client can agree to them.</p>
          {draft.criteria.map((x, i) => {
            const set = (patch: Partial<typeof x>) => edit({ criteria: draft.criteria.map((y, n) => (n === i ? { ...y, ...patch } : y)) });
            return (
              <Line key={i} name={`criterion ${i + 1}`} onRemove={() => edit({ criteria: draft.criteria.filter((_, n) => n !== i) })}>
                <label>For<Ref t={draft} value={x.for} onChange={(v) => set({ for: v })} /></label>
                <label className="wide">It is finished when<input value={x.text} maxLength={300} onChange={(e) => set({ text: e.target.value })} /></label>
              </Line>
            );
          })}
          <button className="link add-line" type="button" onClick={() => edit({ criteria: [...draft.criteria, { for: "features", text: "" }] })}>Add a criterion</button>
        </Part>
        <Part name={`Warning signs (${draft.patterns.length})`}>
          <p className="soft">If the client uses one of the words, it appears under Risks with their quote.</p>
          {draft.patterns.map((x, i) => {
            const set = (patch: Partial<typeof x>) => edit({ patterns: draft.patterns.map((y, n) => (n === i ? { ...y, ...patch } : y)) });
            return (
              <Line key={i} name={`warning sign ${i + 1}`} onRemove={() => edit({ patterns: draft.patterns.filter((_, n) => n !== i) })}>
                <label className="wide">Risk<input value={x.title} maxLength={140} onChange={(e) => set({ title: e.target.value })} /></label>
                <label className="wide">Words, with commas<Words value={x.words} onChange={(words) => set({ words })} /></label>
                <label className="wide">Why is it a risk?<input value={x.why} maxLength={300} onChange={(e) => set({ why: e.target.value })} /></label>
                <label className="wide">What to do<input value={x.action} maxLength={200} onChange={(e) => set({ action: e.target.value })} /></label>
                <label>Severity<select value={x.severity} onChange={(e) => set({ severity: e.target.value as typeof x.severity })}>{Object.entries(SEVERITIES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
              </Line>
            );
          })}
          <button className="link add-line" type="button" onClick={() => edit({ patterns: [...draft.patterns, { title: "", words: [], why: "", action: "", severity: "medium" }] })}>Add a warning sign</button>
        </Part>

        <p className="tpl-say" role="status">{sure === "close" ? "Your changes aren't saved. Press Close again to lose them." : message}</p>
        <div className="actions tpl-actions">
          <button className="btn" type="submit" disabled={!dirty}>Save type</button>
          {dirty && !isNew && <button className="btn quiet" type="button" onClick={() => open(saved)}>Undo changes</button>}
          <button className="btn quiet" type="button" onClick={close}>Close</button>
          {!isNew && mine.includes(draft.id) && (
            <button className="link" type="button" onBlur={() => setSure("")} onClick={() => {
              if (sure !== "drop") return setSure("drop");
              const next = all.find((t) => t.id === "website") ?? all[0];
              onDrop(draft.id);
              if (own) open(next, "Deleted.");
              else onClose();
            }}>{own ? (sure === "drop" ? "Delete it for good?" : "Delete this type") : sure === "drop" ? "Lose your changes to it?" : "Bring back the original"}</button>
          )}
        </div>
        <p className="soft">Your types are kept in this browser only. Save them as a file to use them on another computer.</p>
      </form>
    </Dialog>
  );
}

export function TemplateOptions({ all, mine, builtIn }: Pick<Props, "all" | "mine" | "builtIn">) {
  const own = all.filter((t) => !builtIn.includes(t.id));
  return (
    <>
      <optgroup label="Built in">{all.filter((t) => builtIn.includes(t.id)).map((t) => <option key={t.id} value={t.id}>{t.name}{mine.includes(t.id) ? " (changed)" : ""}</option>)}</optgroup>
      {own.length > 0 && <optgroup label="Yours">{own.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>}
    </>
  );
}

function Questions({ t, language, onLanguage, edit }: { t: Template; language: Language; onLanguage: (l: Language) => void; edit: (patch: Partial<Template>) => void }) {
  const standard = askedFor(t.base, { skip: [], rename: t.rename });
  const asked = standard.filter((d) => !t.skip.includes(d.id)).length + t.checks.filter((c) => c.on).length;
  const setCheck = (id: string, patch: Partial<Check>) => edit({ checks: t.checks.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  /** Another wording for a standard question. The same wording as ours means no change. */
  const reword = (id: DecisionId, text: string) => {
    const was = t.rename.find((r) => r.id === id) ?? { id, field: "", question: { en: ask(id, "en", t.base), hi: ask(id, "hi", t.base), kn: ask(id, "kn", t.base) } };
    edit({ rename: [...t.rename.filter((r) => r.id !== id), { ...was, question: { ...was.question, [language]: text } }] });
  };
  const add = () => edit({ checks: [...t.checks, { id: `t-own-${newId()}`, decision: "features", field: "", level: "important", why: "", question: { en: "" }, words: [], risk: "", action: "", on: true }] });
  return (
    <Part name={`Questions (${asked})`} open>
      <label className="tpl-lang">Show the questions in <select value={language} onChange={(e) => onLanguage(e.target.value as Language)}>{Object.entries(LANGUAGES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <h4>Special for this type</h4>
      {t.checks.length === 0 && <p className="soft">None yet.</p>}
      {t.checks.map((c) => (
        <fieldset key={c.id} className="tpl-check" aria-label={c.field || "New question"}>
          <label className="choice"><input type="checkbox" checked={c.on} onChange={(e) => setCheck(c.id, { on: e.target.checked })} /> <strong>{c.field || "New question"}</strong> <span className="soft">{LEVEL_NAMES[c.level]}</span></label>
          <input aria-label={`Question about ${c.field || "the new point"}`} placeholder="The question for the client" maxLength={300} value={c.question[language] ?? ""} onChange={(e) => setCheck(c.id, { question: { ...c.question, [language]: e.target.value } })} />
          <Fold name="More about it" open={!c.field && !c.why}>
            <div className="tpl-grid">
              <label>Short name<input value={c.field} maxLength={60} onChange={(e) => setCheck(c.id, { field: e.target.value })} /></label>
              <label>How important?<select value={c.level} onChange={(e) => setCheck(c.id, { level: e.target.value as Check["level"] })}>{LEVELS.map((l) => <option key={l} value={l}>{LEVEL_NAMES[l]}</option>)}</select></label>
              <label>Belongs to<select value={c.decision} onChange={(e) => setCheck(c.id, { decision: e.target.value as DecisionId })}>{DECISION_IDS.map((d) => <option key={d} value={d}>{decision(d, t.base).field}</option>)}</select></label>
              <label className="wide">Words that show the client talks about it, with commas<Words value={c.words} onChange={(words) => setCheck(c.id, { words })} /></label>
              <label className="wide">Why does it matter?<input value={c.why} maxLength={200} onChange={(e) => setCheck(c.id, { why: e.target.value })} /></label>
              <label className="wide">The risk while it is open<input value={c.risk} maxLength={140} onChange={(e) => setCheck(c.id, { risk: e.target.value })} /></label>
              <label className="wide">What to do<input value={c.action} maxLength={200} onChange={(e) => setCheck(c.id, { action: e.target.value })} /></label>
            </div>
            <button className="link" type="button" aria-label={`Remove the question: ${c.field || "New question"}`} onClick={() => edit({ checks: t.checks.filter((x) => x.id !== c.id), links: t.links.filter((l) => l.from !== c.id && l.to !== c.id), criteria: t.criteria.filter((x) => x.for !== c.id) })}>Remove this question</button>
          </Fold>
        </fieldset>
      ))}
      <button className="link add-line" type="button" onClick={add}>Add a question</button>
      <h4>Standard</h4>
      {standard.map((d) => (
        <fieldset key={d.id} className="tpl-check" aria-label={d.field}>
          <label className="choice"><input type="checkbox" checked={!t.skip.includes(d.id)} onChange={(e) => edit({ skip: e.target.checked ? t.skip.filter((x) => x !== d.id) : [...t.skip, d.id] })} /> <strong>{d.field}</strong></label>
          <input aria-label={`Question about ${d.field}`} maxLength={300} value={t.rename.find((r) => r.id === d.id)?.question[language] ?? ask(d.id, language, t.base)} onChange={(e) => reword(d.id, e.target.value)} />
        </fieldset>
      ))}
    </Part>
  );
}

/** `open` only counts at the start. After that the user decides, also while they type. */
function Fold({ name, open, children }: { name: string; open: boolean; children: ReactNode }) {
  const [first] = useState(open);
  return <details open={first}><summary>{name}</summary>{children}</details>;
}
function Part({ name, open, children }: { name: string; open?: boolean; children: ReactNode }) {
  const [first] = useState(open);
  return <details className="tpl-part" open={first}><summary>{name}</summary><div>{children}</div></details>;
}
function Line({ name, onRemove, children }: { name: string; onRemove: () => void; children: ReactNode }) {
  return <div className="tpl-line"><div className="tpl-grid">{children}</div><button className="link" type="button" aria-label={`Remove ${name}`} onClick={onRemove}>Remove</button></div>;
}
/** Keeps what the user types, commas and all, and passes on the clean list. */
function Words({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join(", "));
  return <input value={split(text, /,/).join() === value.join() ? text : value.join(", ")} onChange={(e) => { setText(e.target.value); onChange(split(e.target.value, /,/)); }} />;
}
function Lines({ id, value, onChange }: { id: string; value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join("\n"));
  return <textarea id={id} rows={6} value={split(text, /\n/).join() === value.join() ? text : value.join("\n")} onChange={(e) => { setText(e.target.value); onChange(split(e.target.value, /\n/)); }} />;
}
function Ref({ t, value, onChange }: { t: Template; value: string; onChange: (v: string) => void }) {
  const standard = (d: DecisionId) => decision(d, t.base, { skip: [], rename: t.rename }).field;
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {t.checks.length > 0 && <optgroup label="Special for this type">{t.checks.map((c) => <option key={c.id} value={c.id}>{c.field || "New question"}</option>)}</optgroup>}
      <optgroup label="Standard">{DECISION_IDS.map((d) => <option key={d} value={d}>{standard(d)}</option>)}</optgroup>
      {isExtra(value) && !t.checks.some((c) => c.id === value) && <option value={value}>{refName(t, value, standard)}</option>}
    </select>
  );
}
