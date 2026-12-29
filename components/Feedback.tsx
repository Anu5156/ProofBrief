import { useState, type FormEvent } from "react";
import { Dialog } from "./Dialog";
import { toast } from "./Toasts";

export function Feedback() {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState("");

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!rating) return setProblem("Choose a rating first.");
    const response = await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rating, text }) }).catch(() => null);
    if (!response?.ok) return setProblem("We couldn't send it. Try again later.");
    setOpen(false);
    setRating(0);
    setText("");
    toast("Thank you. Your feedback was saved.");
  }

  return (
    <>
      <button className="link" type="button" onClick={() => { setProblem(""); setOpen(true); }}>Give feedback</button>
      {open && (
        <Dialog title="Feedback" onClose={() => setOpen(false)}>
          <form onSubmit={send}>
            <fieldset className="rating">
              <legend>How easy was it to use?</legend>
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n}><input type="radio" name="rating" checked={rating === n} onChange={() => setRating(n)} /> {n}</label>
              ))}
            </fieldset>
            <p className="soft">1 is very hard, 5 is very easy.</p>
            <label className="field-block">What should change? (optional)<textarea rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} /></label>
            <p className="soft">This is saved on this app&apos;s server. Don&apos;t include a client&apos;s details.</p>
            <p className="error" role="alert">{problem}</p>
            <div className="actions">
              <button className="btn" type="submit">Send</button>
              <button className="btn quiet" type="button" onClick={() => setOpen(false)}>Cancel</button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
