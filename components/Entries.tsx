import type { Entry } from "@/lib/history";
import { when } from "@/lib/project";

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
