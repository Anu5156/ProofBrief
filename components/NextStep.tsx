import { MOST } from "@/lib/questions";

/** One line that tells a first-time user what to do now. */
export function NextStep({ waiting, open, agreed, onGo }: {
  waiting: number;
  open: number;
  agreed: boolean;
  onGo: (tab: "Questions" | "Client" | "Scope") => void;
}) {
  const at = agreed || (!waiting && !open) ? 2 : 1;
  const [text, actions]: [string, [string, "Questions" | "Client" | "Scope"][]] = waiting
    ? ["Your client replied. Check each answer before it changes anything.", [["See their reply", "Client"]]]
    : agreed
      ? ["The scope is agreed. When the client asks for something new, add the message and compare.", [["Compare changes", "Scope"]]]
      : open
        ? [`${open === 1 ? "One question is" : `${open} questions are`} still open. ${open > MOST ? `Send the ${MOST} that matter most first` : "Copy and send"}, or make a link your client can answer on.`, [["See the questions", "Questions"], ["Make a client link", "Client"]]]
        : ["Nothing is left to ask. Save the scope you both agree on.", [["Agree the scope", "Scope"]]];
  return (
    <section className="next-step" aria-label="Next step">
      <ol>
        {["Checked", "Get answers", "Agree scope"].map((name, i) => (
          <li key={name} aria-current={i === at ? "step" : undefined} data-done={i < at ? "" : undefined}>{name}</li>
        ))}
      </ol>
      <p><strong>Next:</strong> {text}</p>
      <div>
        {actions.map(([label, tab], i) => (
          <button key={label} className={i ? "btn ghost" : "btn"} type="button" onClick={() => onGo(tab)}>{label}</button>
        ))}
      </div>
    </section>
  );
}
