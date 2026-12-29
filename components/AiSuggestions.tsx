import type { EditablePoint } from "@/lib/points";
import type { Analysis } from "@/lib/schema";

/** What the AI said and we didn't use. Kept apart from the points, so nobody mistakes it for the client's words. */
export function AiSuggestions({ rejected, guessed, onOpen }: {
  rejected: Analysis["rejected"]; guessed: EditablePoint[]; onOpen: (id: string) => void;
}) {
  return (
    <div className="group ai">
      <h2>AI suggestions left out ({rejected.length + guessed.length})</h2>
      <p className="soft">None of these are in the brief. The client didn&apos;t say them.</p>
      <ul>
        {rejected.map((x, i) => (
          <li key={i}>
            <p><strong>{x.field}{x.value && `: ${x.value}`}</strong></p>
            <p className="soft">The AI quoted “{x.quote}”, but the client never wrote that.</p>
          </li>
        ))}
        {guessed.map((p) => (
          <li key={p.id}>
            <p><strong>{p.original.inferred}</strong></p>
            <p className="soft">The client only wrote “{p.original.quote?.text}”.</p>
            <button type="button" className="link" onClick={() => onOpen(p.id)}>Go to {p.field}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
