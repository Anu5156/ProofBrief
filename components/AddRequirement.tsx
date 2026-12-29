import { useId, useState } from "react";
import { CAN_ADD, SECTIONS, type NewRequirement, type SectionId } from "@/lib/brief";

/** A new requirement. The user must say whether the client agreed to it or it is only an idea. */
export function AddRequirement({ section, onAdd, onCancel }: { section: SectionId; onAdd: (r: NewRequirement) => void; onCancel: () => void }) {
  const [r, setR] = useState<NewRequirement>({ section, name: "", value: "", origin: "reported", note: "" });
  const set = (patch: Partial<NewRequirement>) => setR((x) => ({ ...x, ...patch }));
  const id = useId();
  return (
    <form
      className="answer add"
      aria-label="New requirement"
      onSubmit={(e) => {
        e.preventDefault();
        if (r.name.trim() && r.value.trim() && (r.origin === "proposal" || r.note.trim())) onAdd(r);
      }}
    >
      <label htmlFor={`${id}n`}>Short name</label>
      <input id={`${id}n`} autoFocus required maxLength={60} value={r.name} onChange={(e) => set({ name: e.target.value })} />
      <label htmlFor={`${id}v`}>{r.section === "outOfScope" ? "What is not included?" : "What is needed?"}</label>
      <input id={`${id}v`} required maxLength={300} value={r.value} onChange={(e) => set({ value: e.target.value })} />
      <label htmlFor={`${id}s`}>Section</label>
      <select id={`${id}s`} value={r.section} onChange={(e) => set({ section: e.target.value as SectionId })}>
        {CAN_ADD.map((s) => <option key={s} value={s}>{SECTIONS[s]}</option>)}
      </select>
      <fieldset>
        <legend>How do you know?</legend>
        <label className="choice"><input type="radio" name={`${id}o`} checked={r.origin === "reported"} onChange={() => set({ origin: "reported" })} /> The client told me another way</label>
        <label className="choice"><input type="radio" name={`${id}o`} checked={r.origin === "proposal"} onChange={() => set({ origin: "proposal" })} /> It&apos;s our own suggestion</label>
      </fieldset>
      {r.origin === "reported" ? (
        <>
          <label htmlFor={`${id}w`}>When and how did they tell you?</label>
          <input id={`${id}w`} required maxLength={300} value={r.note} onChange={(e) => set({ note: e.target.value })} />
        </>
      ) : (
        <p className="soft">It goes under Assumptions and stays open until the client agrees.</p>
      )}
      <div className="actions">
        <button className="btn" type="submit">Add requirement</button>
        <button className="btn quiet" type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
