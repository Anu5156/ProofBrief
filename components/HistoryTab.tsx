import { useId, useState } from "react";
import { difference, isReply, stateAfter, stateNow, tally, type Difference, type Effect, type Round, type Turn } from "@/lib/conversation";
import type { Entry } from "@/lib/history";
import { inConflict, openQuestions, ORIGINS, type EditablePoint } from "@/lib/points";
import { SOURCES, when, type Category, type Message } from "@/lib/project";
import type { Quote } from "@/lib/schema";
import { Statements } from "./Conflict";
import { Gem } from "./Gem";
import { Effects } from "./Effects";
import { LinkAnswer } from "./LinkAnswer";

export function Entries({ entries }: { entries: Entry[] }) {
  return (
    <ol className="entries">
      {entries.map((e, i) => (
        <li key={i}>
          <span className="stamp">{e.who}, <time dateTime={e.at}>{when(e.at)}</time></span>
          <span>{e.text}</span>
        </li>
      ))}
    </ol>
  );
}

type Props = {
  entries: Entry[];
  turns: Turn[];
  rounds: Round[];
  messages: Message[];
  points: EditablePoint[];
  category: Category;
  onShow: (pointId: string) => void;
  onAnswer: (pointId: string, value: string, answer: Quote, number: number) => void;
  onUnlink: (p: EditablePoint, messageId: string) => void;
  onReject: (e: Effect, reject: boolean) => void;
};
type View = "conversation" | "compare" | "changes";

export function HistoryTab(props: Props) {
  const [view, setView] = useState<View>("conversation");
  return (
    <div className="sheet page">
      <div className="page-head">
        <h2>History</h2>
        <div className="switch" role="group" aria-label="History view">
          {([["conversation", "Conversation"], ["compare", "Compare"], ["changes", "Changes"]] as const).map(([id, name]) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{name}</button>
          ))}
        </div>
      </div>
      {view === "conversation" && <Conversation {...props} />}
      {view === "compare" && <Compare {...props} />}
      {view === "changes" && (
        <>
          <p className="soft">
            Every change to the messages and labels, newest first. Entries can&apos;t be edited. The history is lost when
            you close the page, so download the JSON from the Brief tab if you need a copy.
          </p>
          <Entries entries={props.entries.filter((e) => !e.quiet).reverse()} />
        </>
      )}
    </div>
  );
}

function Conversation({ turns, rounds, points, messages, onShow, onAnswer, onUnlink, onReject }: Props) {
  const now = tally(stateNow(points));
  // Each round goes just before the first message that came after it.
  const before = (n: number) => rounds.filter((r) => {
    const first = turns.findIndex((t) => isReply(t.message, r));
    return (first < 0 ? turns.length : first) === n;
  });
  const items: { turn: Turn | null; round: Round | null }[] = [
    ...turns.flatMap((turn, n) => [...before(n).map((round) => ({ turn: null, round })), { turn, round: null }]),
    ...before(turns.length).map((round) => ({ turn: null, round })),
  ];
  return (
    <>
      <p className="latest" role="status">
        <strong>Now:</strong> {now.confirmed} confirmed, {now.unclear} unclear, {now.missing} missing, after {turns.length} {turns.length === 1 ? "message" : "messages"}.
      </p>
      <Conflicts points={points} messages={messages} onShow={onShow} />
      <ol className="timeline">
        {items.map(({ turn, round }, i) => turn ? (
          <TurnCard key={turn.message.id} turn={turn} points={points} {...{ onShow, onAnswer, onUnlink, onReject }} />
        ) : (
          <li key={`r${i}`} className="sent">
            <h3>You sent {round!.items.length} {round!.items.length === 1 ? "question" : "questions"} <time dateTime={round!.at}>{when(round!.at)}</time></h3>
            <ol>{round!.items.map((q, n) => <li key={q.key}>{n + 1}. {q.text}</li>)}</ol>
          </li>
        ))}
      </ol>
    </>
  );
}

/** What still clashes, and what was decided. */
function Conflicts({ points, messages, onShow }: Pick<Props, "points" | "messages" | "onShow">) {
  const open = points.filter(inConflict);
  const done = points.filter((p) => p.ruling);
  if (!open.length && !done.length) return null;
  return (
    <section className="clashes" aria-label="Conflicts">
      {open.map((p) => (
        <div key={p.id} className="conflict">
          <h4>Conflict: {p.field}</h4>
          <p>{p.original.reason.split(" The client wrote ")[0]}</p>
          <Statements point={p} messages={messages} />
          <button className="link" type="button" onClick={() => onShow(p.id)}>Settle the conflict about {p.field}</button>
        </div>
      ))}
      {done.length > 0 && (
        <>
          <h4>Final decisions</h4>
          <ul className="checklist">
            {done.map((p) => <li key={p.id}><Gem status={p.status} size={14} /><span className="grow"><strong>{p.field}: {p.value}</strong> <span className="soft">{ORIGINS[p.origin]}: {p.note}{p.ruling!.against.length > 0 && `. Not: ${p.ruling!.against.join(", ")}`}</span></span><button className="link" type="button" aria-label={`Show the decision about ${p.field}`} onClick={() => onShow(p.id)}>Show</button></li>)}
          </ul>
        </>
      )}
    </section>
  );
}

function TurnCard({ turn: t, points, onShow, onAnswer, onUnlink, onReject }: { turn: Turn; points: EditablePoint[] } & Pick<Props, "onShow" | "onAnswer" | "onUnlink" | "onReject">) {
  const [linking, setLinking] = useState<{ pointId: string; words: string } | null>(null);
  const open = openQuestions(points);
  return (
    <li>
      <h3>Message {t.number} <span>{SOURCES[t.message.source]}, <time dateTime={t.message.receivedAt}>{when(t.message.receivedAt)}</time></span></h3>
      <p className="said">{t.message.text}</p>
      {t.answers.length > 0 && <p className="good">Answers your {t.answers.length === 1 ? "question" : "questions"} about {t.answers.map((p) => p.field).join(", ")}.</p>}
      {t.effects.length > 0 && (
        <Effects list={t.effects} onShow={onShow} onReject={onReject} />
      )}
      {t.linked.map((p) => (
        <p key={p.id} className="good">Linked as the answer about {p.field}: {p.value}. <button className="link" type="button" onClick={() => onUnlink(p, t.message.id)}>Unlink {p.field}</button></p>
      ))}
      {t.empty === "talk" && <p className="soft">Only a greeting or thanks. It changes nothing in the project.</p>}
      {t.empty === "nothing" && <p className="soft">We found nothing about the project here. If it answers a question, link it yourself.</p>}
      {!linking && t.guesses.map((g) => (
        <p key={g.point.id} className="warn">
          “{g.words}” looks like the answer about {g.point.field}.{" "}
          <button className="link" type="button" onClick={() => setLinking({ pointId: g.point.id, words: g.words })}>Check this answer about {g.point.field}</button>
        </p>
      ))}
      {linking ? (
        <LinkAnswer key={linking.pointId} turns={[t]} open={open} first={linking} onCancel={() => setLinking(null)}
          onSave={(id, value, answer, n) => { setLinking(null); onAnswer(id, value, answer, n); }} />
      ) : open.length > 0 && (
        <button className="link add-line" type="button" aria-label={`Link message ${t.number} to a question`} onClick={() => setLinking({ pointId: "", words: "" })}>Link to a question</button>
      )}
    </li>
  );
}

const CHANGE: Record<Difference["kind"], string> = { added: "Added", settled: "Settled", changed: "Changed", reopened: "Open again", gone: "Gone" };

function Compare({ messages, points, category }: Props) {
  const last = messages.length;
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(last + 1); // One more than the messages means "now, with my changes".
  const id = useId();
  const state = (n: number) => (n > last ? stateNow(points) : stateAfter(n, messages, points, category));
  const [a, b] = [Math.min(from, last), Math.min(to, last + 1)];
  const [left, right] = [state(a), state(b)];
  const rows = difference(left, right);
  const sum = (s: ReturnType<typeof tally>) => `${s.confirmed} confirmed, ${s.unclear} unclear, ${s.missing} missing`;
  const options = [...Array.from({ length: last }, (_, i) => [i + 1, `After message ${i + 1}`] as const), [last + 1, "Now, with my changes"] as const];
  const choose = (label: string, value: number, set: (n: number) => void, s: ReturnType<typeof tally>) => (
    <label htmlFor={`${id}${label}`}>{label}
      <select id={`${id}${label}`} value={value} onChange={(e) => set(Number(e.target.value))}>
        {options.map(([n, name]) => <option key={n} value={n}>{name}</option>)}
      </select>
      <span className="soft">{sum(s)}</span>
    </label>
  );
  return (
    <>
      <p className="soft">See how the project changed between two moments.</p>
      <div className="names compare">{choose("Earlier", a, setFrom, tally(left))}{choose("Later", b, setTo, tally(right))}</div>
      {rows.length === 0 ? <p>Nothing changed between these two.</p> : (
        <table className="diff">
          <thead><tr><th scope="col">Point</th><th scope="col">Earlier</th><th scope="col">Later</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}><th scope="row">{r.field}<span className={`did ${r.kind}`}>{CHANGE[r.kind]}</span></th><td>{r.before}</td><td>{r.after}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
