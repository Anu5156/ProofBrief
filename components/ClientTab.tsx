import { useState, type FormEvent } from "react";
import { itemKey, itemsOf, DAYS, type Item, type Response } from "@/lib/review";
import { linkOf, type Share } from "@/lib/share";
import { when } from "@/lib/project";
import { CopyButton } from "./CopyButton";

type Props = {
  links: Share[];
  busy: boolean;
  problem: string;
  onCreate: (from: string, days: number, code: string) => Promise<void>;
  onCheck: () => void;
  onClose: (id: string) => void;
  /** Returns why it can't be accepted, or an empty string. `value` is the text the freelancer may have edited. */
  onAccept: (share: Share, response: Response, item: Item, value: string) => string;
  onIgnore: (share: Share, response: Response, item: Item) => void;
};

const DOES: Record<Item["kind"], string> = {
  answer: "Accept as confirmed",
  requirement: "Accept",
  approval: "Record it",
  deliverable: "Note it",
  change: "Add as a new message",
};
const said = (i: Item) => {
  if (i.kind === "requirement") return i.verdict === "approve" ? `Approved “${i.was}”` : i.verdict === "reject" ? `Rejected “${i.was}”${i.text && `: ${i.text}`}` : `Says it should be “${i.text}” (was “${i.was}”)`;
  if (i.kind === "approval") return `${i.verdict === "approve" ? "Approved" : "Rejected"}${i.text && `: ${i.text}`}`;
  if (i.kind === "deliverable") return `${i.ok ? "Looks right" : "Needs work"}${i.text && `: ${i.text}`}`;
  return i.text;
};
const editable = (i: Item) => i.kind === "answer" || (i.kind === "requirement" && i.verdict === "correct") || i.kind === "change";

export function ClientTab(props: Props) {
  const [from, setFrom] = useState("");
  const [days, setDays] = useState(7);
  const [code, setCode] = useState("");
  const [notify, setNotify] = useState(() => typeof Notification !== "undefined" && Notification.permission === "granted");
  const origin = window.location.origin;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
  const now = Date.now();

  function create(e: FormEvent) {
    e.preventDefault();
    void props.onCreate(from, days, code).then(() => setCode(""));
  }

  return (
    <div className="sheet page">
      <div className="page-head">
        <h2>Client review</h2>
        {props.links.length > 0 && <button className="btn quiet" type="button" disabled={props.busy} onClick={props.onCheck}>Check for replies</button>}
      </div>
      <p className="soft">
        Make a private link where your client reads the brief, answers questions and approves. <strong>Making a link puts a copy of the brief, questions and
        deliverables on this app&apos;s server</strong> until a week after it expires. Your risks, notes and history are not sent. Nothing your client writes changes the project until you accept it.
      </p>
      {local && <p className="warn">This app is running on your own computer, so a link only opens here. To send one to a client, run the app on a server they can reach.</p>}
      {typeof Notification !== "undefined" && !notify && (
        <p><button className="link" type="button" onClick={() => void Notification.requestPermission().then((p) => setNotify(p === "granted"))}>Notify me in this browser when a reply arrives</button></p>
      )}

      <form className="ask" onSubmit={create} aria-label="New review link">
        <h3>New link</h3>
        <label className="field-block">Your name, as your client knows you<input value={from} maxLength={60} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field-block">Works for<select value={days} onChange={(e) => setDays(Number(e.target.value))}>{DAYS.map((d) => <option key={d} value={d}>{d} {d === 1 ? "day" : "days"}</option>)}</select></label>
        <label className="field-block">Access code (optional, 4 or more characters)<input value={code} maxLength={32} autoComplete="off" onChange={(e) => setCode(e.target.value)} /></label>
        <p className="soft">Send the code a different way from the link. Don&apos;t use a password you use anywhere else.</p>
        <p className="error" role="alert">{props.problem}</p>
        <div className="actions"><button className="btn" type="submit" disabled={props.busy}>{props.busy ? "Working…" : "Create link"}</button></div>
      </form>

      <ul className="records">
        {[...props.links].reverse().map((s, i) => {
          const state = s.revoked ? "Closed" : Date.parse(s.expiresAt) <= now ? "Expired" : s.locked ? "Locked" : "Open";
          return (
            <li key={s.id} className="record" aria-label={`Link ${props.links.length - i}`}>
              <div className="card-head"><h3>Link {props.links.length - i}</h3><span className="tag">{state}</span></div>
              <p className="soft">
                Made {when(s.createdAt)}. {state === "Expired" ? "Expired" : "Expires"} {when(s.expiresAt)}. {s.code ? "Needs the access code. " : ""}{s.openedAt ? `Opened ${when(s.openedAt)}.` : "Not opened yet."}
              </p>
              {state === "Open" && (
                <>
                  <p className="link-text"><a href={linkOf(s, origin)} target="_blank" rel="noreferrer">{linkOf(s, origin)}</a></p>
                  <p className="soft">Anyone with this link{s.code ? " and the code" : ""} can read the brief and reply.</p>
                  <div className="actions">
                    <CopyButton label="Copy link" text={linkOf(s, origin)} />
                    <button className="btn quiet" type="button" disabled={props.busy} onClick={() => props.onClose(s.id)}>Close link</button>
                  </div>
                </>
              )}
              {s.responses.map((r) => (
                <section key={r.at} className="reply" aria-label={`Reply from ${r.name}`}>
                  <h4>Reply from {r.name}, <time dateTime={r.at}>{when(r.at)}</time></h4>
                  <ul>
                    {itemsOf(r, s.snapshot).map((item) => (
                      <ReplyItem key={itemKey(r.at, item)} item={item} done={s.handled[itemKey(r.at, item)]} busy={props.busy}
                        onAccept={(v) => props.onAccept(s, r, item, v)} onIgnore={() => props.onIgnore(s, r, item)} />
                    ))}
                  </ul>
                </section>
              ))}
              {s.responses.length > 0 && <p className="soft">We can&apos;t check who typed a name. Accept a reply only if you know it came from your client.</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ReplyItem({ item, done, busy, onAccept, onIgnore }: { item: Item; done?: "accepted" | "ignored"; busy: boolean; onAccept: (value: string) => string; onIgnore: () => void }) {
  const [value, setValue] = useState(item.kind === "change" || item.kind === "answer" || item.kind === "requirement" ? item.text : "");
  const [problem, setProblem] = useState("");
  return (
    <li className="reply-item">
      <p><b>{item.label}</b><br />{said(item)}</p>
      {done ? <p className="soft">{done === "accepted" ? "You accepted this." : "You set this aside."}</p> : (
        <>
          {editable(item) && <label className="field-block">What to record<input value={value} maxLength={1000} onChange={(e) => setValue(e.target.value)} /></label>}
          <p className="error" role="alert">{problem}</p>
          <div className="actions">
            <button className="btn quiet" type="button" disabled={busy} aria-label={`${DOES[item.kind]}: ${item.label}`} onClick={() => setProblem(onAccept(value))}>{DOES[item.kind]}</button>
            <button className="link" type="button" aria-label={`Set aside: ${item.label}`} onClick={onIgnore}>Set aside</button>
          </div>
        </>
      )}
    </li>
  );
}
