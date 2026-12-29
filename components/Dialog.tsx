import { useEffect, useId, useRef, type ReactNode } from "react";

/** The browser's own modal: it traps focus, closes with Escape and returns focus afterwards. */
export function Dialog({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const box = ref.current;
    box?.showModal();
    return () => box?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "sheet dialog wide" : "sheet dialog"}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div>
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
