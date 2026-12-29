import type { Brief } from "@/lib/brief";

/** The finished brief, exactly as it is copied and printed. */
export function BriefPaper({ brief, sources }: { brief: Brief; sources: boolean }) {
  return (
    <article className="paper" aria-label="Final brief">
      <h1>{brief.title}</h1>
      <p className="soft">
        Project brief, {brief.projectId}.{" "}
        {brief.open === 0 ? "Every decision is confirmed." : `Draft: ${brief.open} ${brief.open === 1 ? "decision is" : "decisions are"} still open.`}
      </p>
      {brief.sections.map((s) => (
        <section key={s.id}>
          <h2>{s.title}</h2>
          {s.id === "assumptions" && <p className="soft">Our own ideas. The client hasn&apos;t agreed to them yet.</p>}
          {s.text && <p>{s.text}</p>}
          {s.lines.length > 0 && (
            <ul>
              {s.lines.map((l, i) => (
                <li key={i} className={l.open ? "open" : undefined}>
                  {l.name && <strong>{l.name}: </strong>}
                  {l.value}
                  {l.by && <span className="soft"> ({l.by})</span>}
                  {sources && l.source && <span className="source-line">{l.source}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </article>
  );
}
