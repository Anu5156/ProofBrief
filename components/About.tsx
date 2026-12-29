import { useEffect, useState } from "react";

const SEEN = "proofbrief.guide";

/** Shown until the user closes it once. */
export function FirstTime() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try { setShow(!localStorage.getItem(SEEN)); } catch { /* Without storage it would never stay closed, so it stays hidden. */ }
  }, []);
  if (!show) return null;
  return (
    <aside className="guide" aria-label="First time here">
      <p><b>First time here?</b> Paste a message, or open the demo project to look around without typing.</p>
      <button className="link" type="button" onClick={() => { setShow(false); try { localStorage.setItem(SEEN, "1"); } catch { /* Closed for this visit. */ } }}>Got it</button>
    </aside>
  );
}

export function About() {
  return (
    <section className="about" aria-label="About ProofBrief">
      <h2>How it works</h2>
      <ol>
        <li><h3>1. Paste</h3><p>Add the client&apos;s message, or several of them, in English, Hindi, Kannada or a mix.</p></li>
        <li><h3>2. Check</h3><p>Each point is marked Confirmed, Unclear or Missing. A confirmed point shows the client&apos;s exact words.</p></li>
        <li><h3>3. Ask and agree</h3><p>Send the questions, send a review link, and keep track of what changes later.</p></li>
      </ol>
      <h2>What it won&apos;t do</h2>
      <p>It won&apos;t promise it understood your client, approve anything for you, or say that money is owed. You have the final say.</p>
    </section>
  );
}
