import { useEffect, useRef, useState } from "react";
import type { Effect } from "@/lib/conversation";
import type { EditablePoint } from "@/lib/points";
import { newMessage, when, type Message, type Source } from "@/lib/project";
import type { Answer, Outcome, Report } from "@/lib/reply";
import type { Quote } from "@/lib/schema";
import { CopyButton } from "./CopyButton";
import { Effects } from "./Effects";
import { Gem } from "./Gem";
import { LinkAnswer } from "./LinkAnswer";
import { NAMES } from "./names";
import { PasteBox } from "./PasteBox";

export type ReplyProps = {
  reports: Report[];
  open: EditablePoint[];
  busy: boolean;
  /** Where the last questions went, so the reply probably came from there. */
  source: Source;
  /** Names in the delivery plan that belong to a point. */
  planFor: (pointId: string) => string[];
  /** Checks the project again with the reply. Throws if that fails, and nothing changes. */
  onReply: (m: Message) => Promise<void>;
  onShow: (pointId: string) => void;
  onAnswer: (pointId: string, value: string, answer: Quote, number: number) => void;
  onWrong: (p: EditablePoint, messageId: string) => void;
  onReject: (e: Effect, reject: boolean) => void;
  /** Puts new wording into the open points and picks them for the next message. */
  onNext: (list: { id: string; text: string }[]) => void;
};

const OUTCOMES: Record<Outcome, string> = { answered: "Answered", partly: "Partly answered", open: "Not answered" };

export function ReplyView(props: ReplyProps) {
  const { reports, open, busy, source, onReply } = props;
  const [read, setRead] = useState(0);
  const top = useRef<HTMLHeadingElement>(null);
  const newest = [...reports].reverse();
  // Move to the result once a reply has been read.
  useEffect(() => { if (read) top.current?.focus(); }, [read]);

  if (!reports.length) {
    return <p className="soft">Send your questions first. Then press “I sent this” under your message, and paste the reply here.</p>;
  }
  return (
    <>
      <PasteBox id="client-reply" label="Paste the client's reply" placeholder="For example: 1. Pay online  2. By 15 January" action="Read this reply" busy={busy} onSend={async (text) => {
        await onReply(newMessage(text, source));
        setRead((n) => n + 1);
      }} />
      {newest.map((r, i) => (
        <section key={`${r.round.at}-${reports.length - i}`} className="round" aria-label={`Round ${reports.length - i}`}>
          <h3 ref={i === 0 ? top : undefined} tabIndex={-1}>
            Round {reports.length - i} <span>sent <time dateTime={r.round.at}>{when(r.round.at)}</time></span>
          </h3>
          {i === 0 ? <Result report={r} {...props} open={open} /> : (
            <details><summary>{score(r)}</summary><Result report={r} {...props} open={open} /></details>
          )}
        </section>
      ))}
    </>
  );
}

const score = (r: Report) => {
  const n = (o: Outcome) => r.answers.filter((a) => a.outcome === o).length;
  return `${n("answered")} answered, ${n("partly")} partly answered, ${n("open")} not answered`;
};

function Result({ report: r, open, planFor, onShow, onAnswer, onWrong, onReject, onNext }: { report: Report } & Omit<ReplyProps, "reports" | "onReply" | "busy" | "source">) {
  const [linking, setLinking] = useState<Answer | null>(null);
  if (!r.replies.length) return <p className="soft">No reply yet. {r.answers.length} {r.answers.length === 1 ? "question is" : "questions are"} waiting.</p>;
  const next = r.answers.filter((a) => a.needed && a.point && a.point.status !== "confirmed" && a.next);
  const plan = [...new Set(r.answers.filter((a) => a.outcome === "answered" && a.point && a.number).flatMap((a) => planFor(a.point!.id)))];
  return (
    <>
      <p className="latest" role="status">{score(r)}.</p>
      {r.replies.map((t) => <blockquote key={t.message.id} className="said"><span className="soft">Message {t.number}</span>{"\n"}{t.message.text}</blockquote>)}
      <ol className="answers">
        {r.answers.map((a, i) => {
          const turn = r.replies.find((t) => t.number === a.number);
          const effect = turn?.effects.find((e) => e.point === a.point && !e.rejected);
          const ready = a.outcome === "partly" && !a.needed;
          return (
            <li key={i}>
              <p className="answer-head"><strong>{i + 1}. {a.field}</strong> <span className={`outcome ${a.outcome}`}>{ready ? "Check this answer" : OUTCOMES[a.outcome]}</span></p>
              <p className="soft">{a.asked}</p>
              {a.words && <p>“{a.words}”</p>}
              <p className="states">
                <Gem status={a.before} size={14} /> {NAMES[a.before]} <span aria-hidden="true">→</span><span className="sr-only">, now </span> <Gem status={a.after} size={14} /> {NAMES[a.after]}{a.value && `: ${a.value}`}
              </p>
              {a.reason && <p className="soft">{a.reason}</p>}
              {a.next && a.outcome !== "open" && (
                <p>{a.needed ? "Ask next: " : "You could ask: "}{a.next} <CopyButton small label="Copy" name={`Copy the next question about ${a.field}`} text={a.next} /></p>
              )}
              <p className="origins">
                {a.point && a.point.status !== "confirmed" && linking !== a && (
                  <button className="link" type="button" aria-label={`${ready ? "Accept this answer" : "Find the answer"} about ${a.field}`} onClick={() => setLinking(a)}>{ready ? "Accept this answer" : "Find the answer"}</button>
                )}
                {a.point && turn && (a.point.origin === "answered" || a.point.origin === "client") && (
                  <button className="link" type="button" aria-label={`This is wrong: ${a.field}`} onClick={() => {
                    const p = a.point!;
                    if (p.origin === "answered" || turn.guesses.some((g) => g.point === p)) onWrong(p, turn.message.id);
                    if (p.origin === "client" && effect) onReject(effect, true);
                  }}>This is wrong</button>
                )}
                {a.point && !a.point.removed && <button className="link" type="button" aria-label={`Show in the review: ${a.field}`} onClick={() => onShow(a.point!.id)}>Show in the review</button>}
              </p>
              {linking === a && a.point && (
                <LinkAnswer turns={turn ? [turn, ...r.replies.filter((t) => t !== turn)] : r.replies} open={open} first={{ pointId: a.point.id, words: a.outcome === "partly" ? a.words : "" }}
                  onCancel={() => setLinking(null)} onSave={(id, value, answer, n) => { setLinking(null); onAnswer(id, value, answer, n); }} />
              )}
            </li>
          );
        })}
      </ol>
      {r.others.length > 0 && (
        <>
          <h4>The reply also changed</h4>
          <Effects list={r.others.map((o) => o.effect)} onShow={onShow} onReject={onReject} />
        </>
      )}
      {plan.length > 0 && <p className="good">The brief is updated, and the Delivery tab now covers: {plan.join(", ")}.</p>}
      {next.length > 0 && (
        <button className="btn" type="button" onClick={() => onNext(next.map((a) => ({ id: a.point!.id, text: a.next })))}>
          Write the next message ({next.length} {next.length === 1 ? "question" : "questions"})
        </button>
      )}
    </>
  );
}
