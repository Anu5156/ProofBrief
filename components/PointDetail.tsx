import { useId, useState } from "react";
import { confidence } from "@/lib/confidence";
import type { Entry } from "@/lib/history";
import { allowedStatuses, inConflict, isAdded, isChanged, ORIGINS, type EditablePoint, type Relabel, type Resolution } from "@/lib/points";
import type { Status } from "@/lib/schema";
import type { Message } from "@/lib/project";
import { Conflict } from "./Conflict";
import { Entries } from "./HistoryTab";
import { NAMES } from "./names";

type Props = {
  point: EditablePoint;
  /** Where the client said it, one line per place. */
  sources: string[];
  /** Which message brought it up, and which one settled or changed it. */
  trail: string;
  history: Entry[];
  messages: Message[];
  /** Moves to the client's words. Missing when there are none. */
  onShow?: () => void;
  onRelabel: (change: Relabel) => void;
  onResolve: (word: string, r: Resolution) => void;
};

export function PointDetail({ point: p, sources, trail, history, messages, onShow, onRelabel, onResolve }: Props) {
  const sure = confidence(p.original);
  const settled = p.status === "confirmed";

  return (
    <div className="detail">
      <p className="main">{settled ? p.value : p.question}</p>
      {settled && !p.ruling && <p className="origin">{ORIGINS[p.origin]}{p.note && `: ${p.note}`}</p>}
      {!settled && p.proposal && <p className="origin">Our suggestion: “{p.proposal}”. The client hasn&apos;t agreed yet.</p>}
      {!settled && p.note && <p className="soft">You changed this label: {p.note}</p>}
      {!isChanged(p) && !p.original.ambiguities.length && !inConflict(p) && <p className="soft">{p.reason}</p>}
      {p.original.inferred && (
        <p className="guess">The AI suggested “{p.original.inferred}”. The client didn&apos;t say that, so we left it out.</p>
      )}
      {p.original.rivals.length > 1 && (inConflict(p) || p.ruling) && <Conflict point={p} messages={messages} onDecide={onRelabel} />}
      {!inConflict(p) && !p.ruling && sources.length > 0 && <ul className="places soft">{sources.map((s, i) => <li key={i}>{s}</li>)}</ul>}

      {onShow && <button type="button" className="link show" onClick={onShow}>See it in the message</button>}

      {p.original.ambiguities.length > 0 && (
        <ul className="vague" aria-label="Vague words">
          {p.original.ambiguities.map((a) => (
            <VagueWord key={a.word} item={a} answer={p.resolved[a.word]} onResolve={(x) => onResolve(a.word, x)} />
          ))}
        </ul>
      )}

      {p.original.checks && (
        <ul className="checks" aria-label="Evidence checks">
          <Check ok={p.original.checks.found} yes="Quote is in the message" no="" />
          <Check ok={p.original.checks.supported} yes="Every detail is in the quote" no="A detail isn't in the quote" />
          <Check ok={p.original.checks.definite} yes="Wording is definite" no={p.conflict ? "Answers don't match" : "Wording isn't definite"} />
        </ul>
      )}

      <Labels point={p} onRelabel={onRelabel} />

      <details>
        <summary>Confidence and history</summary>
        {sure && (
          <p>
            <strong>Reading confidence: {sure.level}</strong>, because {sure.why}. This is not proof, and it never
            changes a label.
          </p>
        )}
        {p.original.trail.length > 0 && <p className="soft">{trail}</p>}
        <Entries entries={history} />
      </details>
    </div>
  );
}

/** The label buttons, and the form that asks for a reason. */
export function Labels({ point: p, onRelabel }: { point: EditablePoint; onRelabel: (change: Relabel) => void }) {
  const [target, setTarget] = useState<Status | null>(null);
  return (
    <>
      <div className="labels" role="group" aria-label={`Label for ${p.field}`}>
        {allowedStatuses(p).map((s) => (
          <button
            key={s}
            type="button"
            className={s}
            aria-pressed={p.status === s}
            aria-expanded={p.status === s ? undefined : target === s}
            onClick={() => setTarget(p.status === s || target === s ? null : s)}
          >
            {NAMES[s]}
          </button>
        ))}
        {isChanged(p) && !isAdded(p) && (
          <button type="button" className="reset" onClick={() => { setTarget(null); onRelabel({ to: "original" }); }}>
            Undo my change
          </button>
        )}
      </div>
      {target && (
        <RelabelForm key={target} point={p} to={target} onCancel={() => setTarget(null)} onDone={(c) => { setTarget(null); onRelabel(c); }} />
      )}
    </>
  );
}

function Check({ ok, yes, no }: { ok: boolean | null; yes: string; no: string }) {
  if (ok === null) return null;
  return (
    <li className={ok ? "pass" : "fail"}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d={ok ? "M3 8.500l3.300 3.300L13 5" : "M4 4l8 8M12 4l-8 8"} />
      </svg>
      <span className="sr-only">{ok ? "Passed: " : "Failed: "}</span>
      {ok ? yes : no}
    </li>
  );
}

function VagueWord({ item, answer, onResolve }: {
  item: EditablePoint["ambiguities"][number]; answer?: Resolution; onResolve: (r: Resolution) => void;
}) {
  const [open, setOpen] = useState(false);
  const [origin, setOrigin] = useState<Resolution["origin"]>("reported");
  const [meaning, setMeaning] = useState("");
  const [note, setNote] = useState("");
  const id = useId();

  if (answer) {
    return (
      <li>
        <p><strong>“{item.word}” is settled:</strong> {answer.meaning}</p>
        <p className="soft">{ORIGINS[answer.origin]}: {answer.note}</p>
      </li>
    );
  }
  return (
    <li>
      <p>{item.why}</p>
      <p className="soft">Ask for:</p>
      <ul className="ask">{item.clarify.map((c) => <li key={c}>{c}</li>)}</ul>
      {!open ? (
        <button type="button" className="link" onClick={() => setOpen(true)}>Mark “{item.word}” as resolved</button>
      ) : (
        <form
          className="answer"
          onSubmit={(e) => {
            e.preventDefault();
            if (meaning.trim() && note.trim()) onResolve({ meaning, origin, note });
          }}
        >
          <label htmlFor={`${id}m`}>What does “{item.word}” mean here?</label>
          <input id={`${id}m`} autoFocus required maxLength={200} value={meaning} onChange={(e) => setMeaning(e.target.value)} />
          <fieldset>
            <legend>How do you know?</legend>
            <label className="choice"><input type="radio" name={`${id}o`} checked={origin === "reported"} onChange={() => setOrigin("reported")} /> The client told me another way</label>
            <label className="choice"><input type="radio" name={`${id}o`} checked={origin === "judged"} onChange={() => setOrigin("judged")} /> The messages already make it clear</label>
          </fieldset>
          <label htmlFor={`${id}n`}>{origin === "reported" ? "When and how did they tell you?" : "Which words make it clear?"}</label>
          <input id={`${id}n`} required maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="actions">
            <button className="btn" type="submit">Mark as resolved</button>
            <button className="btn ghost" type="button" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
    </li>
  );
}

type Who = "reported" | "judged" | "proposal";

function RelabelForm({ point: p, to, onDone, onCancel }: {
  point: EditablePoint; to: Status; onDone: (c: Relabel) => void; onCancel: () => void;
}) {
  const [who, setWho] = useState<Who>("reported");
  const [value, setValue] = useState(p.proposal || p.original.value);
  const [note, setNote] = useState("");
  const confirming = to === "confirmed";
  const needsNote = !confirming || who !== "proposal";
  const choices: [Who, string][] = [
    ["reported", "The client told me another way"],
    ...(p.original.quote ? [["judged", "The message already settles it"] as [Who, string]] : []),
    ["proposal", "It's our own suggestion"],
  ];

  return (
    <form
      className="answer"
      onSubmit={(e) => {
        e.preventDefault();
        if ((confirming && !value.trim()) || (needsNote && !note.trim())) return;
        if (!confirming) onDone({ to, note });
        else if (who === "proposal") onDone({ to: "proposal", value });
        else onDone({ to: "confirmed", origin: who, value, note });
      }}
    >
      {confirming && (
        <>
          <label htmlFor="answer">What is the answer?</label>
          <input id="answer" autoFocus required maxLength={300} value={value} onChange={(e) => setValue(e.target.value)} />
          <fieldset>
            <legend>How do you know?</legend>
            {choices.map(([id, label]) => (
              <label key={id} className="choice">
                <input type="radio" name="who" checked={who === id} onChange={() => setWho(id)} /> {label}
              </label>
            ))}
          </fieldset>
        </>
      )}
      {needsNote ? (
        <>
          <label htmlFor="note">{!confirming ? `Why is it ${NAMES[to].toLowerCase()}?` : who === "reported" ? "When and how did they tell you?" : "Which words settle it, and why?"}</label>
          <input
            id="note"
            autoFocus={!confirming}
            required
            maxLength={300}
            value={note}
            placeholder={confirming && who === "reported" ? "For example: phone call, 29 December" : ""}
            onChange={(e) => setNote(e.target.value)}
          />
        </>
      ) : (
        <p className="soft">A suggestion stays open until the client agrees. We&apos;ll ask them about it.</p>
      )}
      <div className="actions">
        <button className="btn" type="submit">{!confirming ? "Change label" : who === "proposal" ? "Save suggestion" : "Confirm"}</button>
        <button className="btn ghost" type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
