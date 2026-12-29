"use client";

import { useEffect, useState, type FormEvent } from "react";
import { itemsOf, type Answers, type ClientView } from "@/lib/review";
import { when } from "@/lib/project";
import { Logo } from "./Logo";

const EMPTY: Answers = { name: "", answers: {}, requirements: {}, deliverables: {}, approvals: {}, change: "" };
const VERDICTS = { approve: "Approve", correct: "Suggest a correction", reject: "Reject" } as const;

/** The page a client sees. It shows only what the freelancer chose to send, and changes nothing by itself. */
export function ClientReview({ id }: { id: string }) {
  const [view, setView] = useState<ClientView | null>(null);
  const [problem, setProblem] = useState("");
  const [needsCode, setNeedsCode] = useState(false);
  const [code, setCode] = useState("");
  const [form, setForm] = useState<Answers>(EMPTY);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  // The key is after the "#", which browsers never send to a server by themselves.
  const headers = () => ({ "x-review-key": window.location.hash.slice(1), "x-review-code": encodeURIComponent(code.trim()) });

  async function open() {
    setProblem("");
    try {
      const response = await fetch(`/api/review/${id}`, { headers: headers(), cache: "no-store" });
      const body = await response.json();
      if (response.ok) return setView(body as ClientView);
      setNeedsCode(body.why === "code");
      if (body.why !== "code" || code) setProblem(body.why === "code" ? "That code isn't right." : body.error);
    } catch {
      setProblem("We couldn't reach the server. Check your connection and try again.");
    }
  }
  useEffect(() => { void open(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function send(e: FormEvent) {
    e.preventDefault();
    setProblem("");
    if (!form.name.trim()) return setProblem("Write your name first.");
    const snapshot = view!.snapshot;
    const answers = { ...form, requirements: Object.fromEntries(Object.entries(form.requirements).filter(([, v]) => v.verdict !== "correct" || v.text.trim())) };
    if (!itemsOf({ ...answers, at: "" }, snapshot).length) return setProblem("Answer, approve or comment on at least one thing.");
    setSending(true);
    try {
      const response = await fetch(`/api/review/${id}`, { method: "POST", headers: { ...headers(), "Content-Type": "application/json" }, body: JSON.stringify(answers) });
      const body = await response.json();
      if (!response.ok) return setProblem(body.error);
      setView((v) => v && { ...v, responses: [...v.responses, body] });
      setForm({ ...EMPTY, name: form.name });
      setSent(true);
      window.scrollTo(0, 0);
    } catch {
      setProblem("We couldn't send it. Your answers are still here. Try again.");
    } finally {
      setSending(false);
    }
  }

  const s = view?.snapshot;
  return (
    <>
      <header className="bar"><Logo /></header>
      <main className="client">
        {!view && (
          <div className="sheet page">
            <h1>Project review</h1>
            {needsCode ? (
              <form onSubmit={(e) => { e.preventDefault(); void open(); }}>
                <label className="field-block">Access code<input value={code} maxLength={32} autoComplete="off" onChange={(e) => setCode(e.target.value)} /></label>
                <div className="actions"><button className="btn" type="submit">Open</button></div>
              </form>
            ) : !problem && <p role="status">Opening…</p>}
            <p className="error" role="alert">{problem}</p>
          </div>
        )}
        {s && view && (
          <form className="sheet page" onSubmit={send}>
            <h1>{s.title}</h1>
            <p className="soft">{s.from ? `${s.from} asks you to check this.` : "Please check this."} The link works until {when(view.expiresAt)}. Nothing changes in the plan until {s.from || "the sender"} reads your reply and accepts it.</p>
            {sent && <p className="notice-in" role="status"><strong>Your reply was sent.</strong> You can send another one if you need to.</p>}

            <h2>The brief</h2>
            {s.sections.map((x) => (
              <section key={x.title}>
                <h3>{x.title}</h3>
                {x.text && <p>{x.text}</p>}
                {x.lines.length > 0 && <ul className="plain">{x.lines.map((l, i) => <li key={i}>{l.name && <b>{l.name}: </b>}{l.value}</li>)}</ul>}
              </section>
            ))}

            {(s.notes?.length ?? 0) > 0 && (
              <section>
                <h3>Notes for you</h3>
                <ul className="plain">{s.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
              </section>
            )}

            {s.questions.length > 0 && <h2>Questions for you</h2>}
            {s.questions.map((q) => (
              <label key={q.id} className="field-block">{q.text}
                <textarea rows={2} maxLength={1000} value={form.answers[q.id] ?? ""} onChange={(e) => setForm((f) => ({ ...f, answers: { ...f.answers, [q.id]: e.target.value } }))} />
              </label>
            ))}

            {s.requirements.length > 0 && <h2>Requirements</h2>}
            {s.requirements.map((r) => {
              const now = form.requirements[r.id];
              return (
                <fieldset key={r.id} className="ask">
                  <legend><b>{r.name}:</b> {r.value}{r.proposed && <span className="blocks">Suggested, you haven&apos;t agreed yet</span>}</legend>
                  <div className="switch" role="group" aria-label={`Your view on ${r.name}`}>
                    {(Object.keys(VERDICTS) as (keyof typeof VERDICTS)[]).map((v) => (
                      <button key={v} type="button" aria-pressed={now?.verdict === v} onClick={() => setForm((f) => {
                        const { [r.id]: was, ...rest } = f.requirements;
                        return { ...f, requirements: was?.verdict === v ? rest : { ...rest, [r.id]: { verdict: v, text: was?.text ?? "" } } };
                      })}>{VERDICTS[v]}</button>
                    ))}
                  </div>
                  {now && now.verdict !== "approve" && (
                    <label className="field-block">{now.verdict === "correct" ? "What should it say?" : "Why? (optional)"}
                      <input maxLength={1000} value={now.text} onChange={(e) => setForm((f) => ({ ...f, requirements: { ...f.requirements, [r.id]: { verdict: now.verdict, text: e.target.value } } }))} />
                    </label>
                  )}
                </fieldset>
              );
            })}

            {s.approvals.length > 0 && <h2>Waiting for your approval</h2>}
            {s.approvals.map((a) => (
              <fieldset key={a.id} className="ask">
                <legend><b>{a.title}</b>{a.detail && `: ${a.detail}`}</legend>
                <div className="switch" role="group" aria-label={`Your decision on ${a.title}`}>
                  {(["approve", "reject"] as const).map((v) => (
                    <button key={v} type="button" aria-pressed={form.approvals[a.id]?.verdict === v} onClick={() => setForm((f) => {
                      const { [a.id]: was, ...rest } = f.approvals;
                      return { ...f, approvals: was?.verdict === v ? rest : { ...rest, [a.id]: { verdict: v, text: was?.text ?? "" } } };
                    })}>{VERDICTS[v]}</button>
                  ))}
                </div>
              </fieldset>
            ))}

            {s.deliverables.length > 0 && <h2>Deliverables</h2>}
            {s.deliverables.map((d) => {
              const now = form.deliverables[d.id];
              return (
                <fieldset key={d.id} className="ask">
                  <legend><b>{d.name}</b> <span className="soft">{d.done ? "marked as finished" : "not finished yet"}</span></legend>
                  <div className="switch" role="group" aria-label={`Your review of ${d.name}`}>
                    {([[true, "Looks right"], [false, "Needs work"]] as const).map(([ok, label]) => (
                      <button key={label} type="button" aria-pressed={now?.ok === ok} onClick={() => setForm((f) => {
                        const { [d.id]: was, ...rest } = f.deliverables;
                        return { ...f, deliverables: was?.ok === ok ? rest : { ...rest, [d.id]: { ok, text: was?.text ?? "" } } };
                      })}>{label}</button>
                    ))}
                  </div>
                  {now && <label className="field-block">Comment (optional)<input maxLength={1000} value={now.text} onChange={(e) => setForm((f) => ({ ...f, deliverables: { ...f.deliverables, [d.id]: { ok: now.ok, text: e.target.value } } }))} /></label>}
                </fieldset>
              );
            })}

            <h2>Anything to change or add?</h2>
            <label className="field-block">Your request<textarea rows={3} maxLength={3000} value={form.change} onChange={(e) => setForm((f) => ({ ...f, change: e.target.value }))} /></label>
            <label className="field-block">Your name<input maxLength={60} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} /></label>
            <p className="error" role="alert">{problem}</p>
            <div className="actions"><button className="btn" type="submit" disabled={sending}>{sending ? "Sending…" : "Send my reply"}</button></div>

            {view.responses.length > 0 && (
              <>
                <h2>What you have sent</h2>
                <ul className="plain">{view.responses.map((r) => <li key={r.at}>{when(r.at)}, {r.name}: {itemsOf(r, s).length} {itemsOf(r, s).length === 1 ? "item" : "items"}</li>)}</ul>
              </>
            )}
          </form>
        )}
      </main>
    </>
  );
}
