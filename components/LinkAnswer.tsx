import { useId, useState } from "react";
import { answerValue, pieces, whyNot, type Turn } from "@/lib/conversation";
import type { EditablePoint } from "@/lib/points";
import type { Quote } from "@/lib/schema";

/** The user says which words answer which question. The same evidence checks decide if that is enough. */
export function LinkAnswer({ turns, open, first, onSave, onCancel }: {
  turns: Turn[]; open: EditablePoint[]; first: { pointId: string; words: string }; onCancel: () => void; onSave: (pointId: string, value: string, answer: Quote, number: number) => void;
}) {
  const parts = [...new Set([...(first.words ? [first.words] : []), ...turns.flatMap((t) => pieces(t.message.text))])];
  const [pointId, setPointId] = useState(first.pointId || open[0].id);
  const [words, setWords] = useState(parts[0] ?? "");
  const point = open.find((p) => p.id === pointId) ?? open[0];
  const turn = turns.find((t) => t.message.text.includes(words)) ?? turns[0];
  const [value, setValue] = useState(answerValue(point, words));
  const [tried, setTried] = useState(false);
  const problem = whyNot(point, value, words, turn.message.text);
  const id = useId();
  return (
    <form className="answer" aria-label="Link an answer" onSubmit={(e) => {
      e.preventDefault();
      setTried(true);
      if (problem) return;
      const at = turn.message.text.indexOf(words);
      onSave(point.id, value, { messageId: turn.message.id, text: words, start: at, end: at + words.length }, turn.number);
    }}>
      <label htmlFor={`${id}q`}>Which question does it answer?</label>
      <select id={`${id}q`} autoFocus value={point.id} onChange={(e) => {
        setPointId(e.target.value);
        setValue(answerValue(open.find((p) => p.id === e.target.value)!, words));
        setTried(false);
      }}>
        {open.map((p) => <option key={p.id} value={p.id}>{p.field}: {p.question}</option>)}
      </select>
      <label htmlFor={`${id}w`}>Which words are the answer?</label>
      <select id={`${id}w`} value={words} onChange={(e) => { setWords(e.target.value); setValue(answerValue(point, e.target.value)); setTried(false); }}>
        {parts.map((x) => <option key={x} value={x}>{x}</option>)}
      </select>
      <label htmlFor={`${id}v`}>What goes in the brief?</label>
      <input id={`${id}v`} maxLength={300} value={value} onChange={(e) => { setValue(e.target.value); setTried(false); }} />
      <p className="error" role="alert">{tried && problem && `${problem} The point stays open.`}</p>
      <div className="actions">
        <button className="btn" type="submit">Link this answer</button>
        <button className="btn quiet" type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
