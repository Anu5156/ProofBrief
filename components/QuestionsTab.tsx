import { rate, ratings } from "@/lib/usage";
import type { DecisionId } from "@/lib/engine/checklist";
import { OPTIONS } from "@/lib/options";
import { useId, useState } from "react";
import { LEVEL_IDS, LEVELS } from "@/lib/engine/impact";
import type { Language } from "@/lib/language";
import type { EditablePoint } from "@/lib/points";
import { listText, MOST, writeMessage, type Channel, type Choice, type Question, type Tone } from "@/lib/questions";
import { CopyButton } from "./CopyButton";
import { Gem } from "./Gem";
import { ReplyView, type ReplyProps } from "./ReplyView";

/** Kept while the user moves between tabs. */
export type Letter = { channel: Channel; tone: Tone; clientName: string; yourName: string; edited: { from: string; text: string } | null };
export const NEW_LETTER: Letter = { channel: "whatsapp", tone: "friendly", clientName: "", yourName: "", edited: null };

type Props = {
  questions: Question[];
  chosen: Question[];
  choices: Record<string, Choice>;
  title: string;
  language: Language;
  letter: Letter;
  onLetter: (patch: Partial<Letter>) => void;
  onUpdate: (id: string, change: (p: EditablePoint) => EditablePoint) => void;
  onChoose: (id: string, choice: Choice) => void;
  onShow: (pointId: string) => void;
  /** The user says they sent these, so a reply can be matched to them. */
  onSent: () => void;
  reply: ReplyProps;
};

const HINTS = {
  critical: "Get these answers before you start.",
  important: "These change the price, the time or the result.",
  optional: "These can wait until the work has started.",
} as const;

/** The user's own judgement, which the insights page counts. */
function Useful({ id, about }: { id: string; about: string }) {
  const [rated, setRated] = useState<boolean | undefined>(() => ratings()[id]);
  return (
    <span className="useful">
      Useful?
      {[true, false].map((v) => (
        <button key={String(v)} className="link" type="button" aria-pressed={rated === v} aria-label={`${v ? "Yes" : "No"}, for usefulness of ${about}`} onClick={() => { rate(id, v); setRated(v); }}>{v ? "Yes" : "No"}</button>
      ))}
    </span>
  );
}

export function QuestionsTab(props: Props) {
  const { questions, chosen, choices, title, language, letter, onLetter, onUpdate, onChoose, onShow, onSent, reply } = props;
  const [view, setView] = useState<"ask" | "replies">("ask");
  const removed = questions.filter((q) => choices[q.id] === "removed");
  const listed = questions.filter((q) => choices[q.id] !== "removed");
  const full = chosen.length >= MOST;

  const head = (
    <div className="page-head">
      <h2>Questions for the client</h2>
      <div className="switch" role="group" aria-label="Questions view">
        <button type="button" aria-pressed={view === "ask"} onClick={() => setView("ask")}>Ask</button>
        <button type="button" aria-pressed={view === "replies"} onClick={() => setView("replies")}>Replies</button>
      </div>
    </div>
  );
  if (view === "replies") {
    return (
      <div className="sheet page">
        {head}
        <ReplyView {...reply} onNext={(list) => { reply.onNext(list); setView("ask"); }} />
      </div>
    );
  }
  if (questions.length === 0) {
    return (
      <div className="sheet page">
        {head}
        <h3>No open questions</h3>
        <p>Every point is confirmed. Read the brief once more, then share it.</p>
      </div>
    );
  }

  const row = (q: Question) => {
    const { point: p } = q;
    const on = chosen.includes(q);
    return (
      <li key={q.id}>
        <input
          type="checkbox"
          checked={on}
          disabled={!on && (full || !q.text)}
          aria-label={`Include the question about ${p.field}`}
          onChange={(e) => onChoose(q.id, e.target.checked ? "on" : "off")}
        />
        <div>
          <label htmlFor={`q-${p.id}`}><Gem status={p.status} size={14} /> {[q.point, ...q.also].map((x) => x.field).join(" and ")}{q.blocks && <span className="blocks">Blocks the work</span>}</label>
          <textarea
            id={`q-${p.id}`}
            rows={1}
            maxLength={300}
            value={p.question}
            onChange={(e) => {
              const question = e.target.value;
              onUpdate(p.id, (x) => ({ ...x, question }));
            }}
          />
          {!p.proposal && !p.conflict && OPTIONS[p.decision as DecisionId] && /^[\x20-\x7e‘’“”]*$/.test(p.question) && !p.question.includes("For example:") && (
            <p><button className="link" type="button" aria-label={`Add answer choices for ${p.field}`} onClick={() => onUpdate(p.id, (x) => ({ ...x, question: `${x.question} (For example: ${OPTIONS[p.decision as DecisionId]!.join(" / ")}.)`.slice(0, 300) }))}>Add answer choices</button></p>
          )}
          <p className="soft">{q.why}{q.after.length > 0 && ` Settle ${q.after.join(" and ")} first, because it can change this question.`}</p>
          {q.answered && <p className="warn">The client already answered this. {q.answered}</p>}
          {q.followUp && <details><summary>Follow-up question</summary><p>{q.followUp} <CopyButton small label="Copy" name={`Copy the follow-up about ${p.field}`} text={q.followUp} /></p></details>}
          <p className="origins">
            <CopyButton small label="Copy" name={`Copy the question about ${p.field}`} text={q.text} />
            <Useful id={`${title}|${q.id}`} about={p.field} />
            <button className="link" type="button" aria-label={`Show the requirement: ${p.field}`} onClick={() => onShow(p.id)}>Show the requirement</button>
            <button className="link" type="button" aria-label={`Remove the question about ${p.field}`} onClick={() => onChoose(q.id, "removed")}>Remove</button>
          </p>
        </div>
      </li>
    );
  };

  return (
    <div className="sheet page">
      {head}
      <div className="exports"><CopyButton label={`Copy ${chosen.length} ${chosen.length === 1 ? "question" : "questions"}`} text={listText(chosen)} /></div>
      <p className="soft">
        We picked the {chosen.length === 1 ? "one that matters" : `${chosen.length} that matter`} most. {full ? `${MOST} is the most to send at once, so untick one to add another.` : `You can send up to ${MOST} at once.`}
      </p>
      {LEVEL_IDS.map((level) => {
        const list = listed.filter((q) => q.level === level);
        return list.length === 0 ? null : (
          <section key={level} className={`level ${level}`} aria-label={`${LEVELS[level]} questions`}>
            <h3>{LEVELS[level]} <span>{list.length}</span></h3>
            <p className="soft">{HINTS[level]}</p>
            <ol className="questions">{list.map(row)}</ol>
          </section>
        );
      })}
      {removed.length > 0 && (
        <details>
          <summary>Removed questions ({removed.length})</summary>
          <ul className="checklist">
            {removed.map((q) => <li key={q.id}><span className="grow">{q.point.field}</span><button className="link" type="button" onClick={() => onChoose(q.id, "off")}>Put {q.point.field} back</button></li>)}
          </ul>
        </details>
      )}
      <Message {...{ chosen, title, language, letter, onLetter, onSent }} onReplies={() => setView("replies")} />
    </div>
  );
}

function Message({ chosen, title, language, letter, onLetter, onSent, onReplies }: Pick<Props, "chosen" | "title" | "language" | "letter" | "onLetter" | "onSent"> & { onReplies: () => void }) {
  const [sent, setSent] = useState("");
  const id = useId();
  const { channel, tone, clientName, yourName, edited } = letter;
  const written = writeMessage({ questions: chosen, channel, tone, language, clientName, yourName, title });
  // An edit belongs to one version. After a new choice or a new question, we write the message again.
  const text = edited?.from === written ? edited.text : written;
  const pressed = <T extends string>(name: string, now: T, options: [T, string][], set: (v: T) => void) => (
    <div className="switch" role="group" aria-label={name}>
      {options.map(([v, label]) => <button key={v} type="button" aria-pressed={now === v} onClick={() => set(v)}>{label}</button>)}
    </div>
  );
  return (
    <section className="letter" aria-labelledby={`${id}t`}>
      <h2 id={`${id}t`}>Message to the client</h2>
      {!chosen.length ? <p className="soft">Tick at least one question to write a message.</p> : (
        <>
          <div className="switches">
            {pressed("Kind of message", channel, [["whatsapp", "WhatsApp"], ["email", "Email"]], (v) => onLetter({ channel: v }))}
            {pressed("Tone", tone, [["friendly", "Friendly"], ["formal", "Formal"]], (v) => onLetter({ tone: v }))}
          </div>
          <div className="names">
            <label htmlFor={`${id}c`}>Client&apos;s name<input id={`${id}c`} maxLength={60} value={clientName} onChange={(e) => onLetter({ clientName: e.target.value })} /></label>
            <label htmlFor={`${id}y`}>Your name<input id={`${id}y`} maxLength={60} value={yourName} onChange={(e) => onLetter({ yourName: e.target.value })} /></label>
          </div>
          <textarea aria-label="Message" rows={8} value={text} onChange={(e) => onLetter({ edited: { from: written, text: e.target.value } })} />
          <div className="exports">
            <CopyButton label="Copy message" text={text} />
            <button className="btn quiet" type="button" disabled={sent === written} onClick={() => { onSent(); setSent(written); }}>{sent === written ? "Marked as sent" : "I sent this"}</button>
            {sent === written && <button className="btn quiet" type="button" onClick={onReplies}>Paste the reply</button>}
          </div>
          <p className="soft">Nothing is sent from here. Copy it, read it once, then send it yourself. Press “I sent this” afterwards, so we can match the reply to your questions.</p>
        </>
      )}
    </section>
  );
}
