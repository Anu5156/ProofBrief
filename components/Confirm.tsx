import { useState, type ReactNode } from "react";
import { Dialog } from "./Dialog";

/** A button that asks before it does something that can't be undone. */
export function Confirm({ label, title, yes, children, onYes }: { label: ReactNode; title: string; yes: string; children: ReactNode; onYes: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="link" type="button" onClick={() => setOpen(true)}>{label}</button>
      {open && (
        <Dialog title={title} onClose={() => setOpen(false)}>
          <p>{children}</p>
          <div className="actions">
            <button className="btn" type="button" onClick={() => { setOpen(false); onYes(); }}>{yes}</button>
            <button className="btn quiet" type="button" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </Dialog>
      )}
    </>
  );
}
