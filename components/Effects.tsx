import type { Effect } from "@/lib/conversation";
import { Gem } from "./Gem";

const DID: Record<Effect["kind"], string> = {
  new: "New", repeated: "Said again", clarified: "Clarified", updated: "Updated", removed: "Not wanted", unclear: "Another unclear word", contradicted: "Doesn't match",
};
const result = (e: Effect) =>
  e.kind === "repeated" ? `“${e.words}”`
    : e.status !== "confirmed" ? `“${e.words}” is not clear yet`
    : e.before && e.before !== e.value ? `${e.before} → ${e.value}` : e.value;

/** What one message did. The user can reject a wrong reading, and accept it again. */
export function Effects({ list, onShow, onReject }: { list: Effect[]; onShow: (pointId: string) => void; onReject: (e: Effect, reject: boolean) => void }) {
  return (
    <ul className="effects">
      {list.map((e) => (
        <li key={e.point.id} className={e.rejected ? "rejected" : undefined}>
          <Gem status={e.status} size={14} />
          <span className={`did ${e.kind}`}>{e.rejected ? "Rejected" : DID[e.kind]}</span>
          <span className="grow">
            {e.point.removed ? <strong>{e.point.field}</strong> : <button className="link" type="button" onClick={() => onShow(e.point.id)}>{e.point.field}</button>}: <span className="what">{result(e)}</span>
            {e.because && !e.rejected && <span className="soft"> On purpose, because they wrote “{e.because}”.</span>}
          </span>
          {/* A point the user has settled in another way no longer depends on this reading. */}
          {(e.rejected || (e.point.origin === "client" && !e.point.proposal && e.kind !== "repeated")) && (
            <button className="link wrong" type="button" aria-label={e.rejected ? `Accept the reading of ${e.point.field} again` : `The reading of ${e.point.field} is wrong`} onClick={() => onReject(e, !e.rejected)}>
              {e.rejected ? "Undo" : "Wrong"}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
