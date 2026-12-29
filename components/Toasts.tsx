"use client";

import { useEffect, useState } from "react";

const EVENT = "proofbrief:toast";
export const toast = (text: string) => window.dispatchEvent(new CustomEvent(EVENT, { detail: text }));

export function Toasts() {
  const [list, setList] = useState<{ id: number; text: string }[]>([]);
  useEffect(() => {
    let n = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const add = (e: Event) => {
      const id = ++n;
      setList((l) => [...l.slice(-2), { id, text: (e as CustomEvent<string>).detail }]);
      timers.push(setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 4000));
    };
    window.addEventListener(EVENT, add);
    return () => { window.removeEventListener(EVENT, add); timers.forEach(clearTimeout); };
  }, []);
  return <div className="toasts" aria-live="polite">{list.map((t) => <p key={t.id}>{t.text}</p>)}</div>;
}

/** Lets a keyboard user jump past the header. It moves focus and leaves the address alone. */
export function SkipLink() {
  return (
    <a
      className="skip"
      href="#main"
      onClick={(e) => {
        e.preventDefault();
        const main = document.querySelector("main");
        if (!main) return;
        main.tabIndex = -1;
        main.focus();
      }}
    >
      Skip to the content
    </a>
  );
}
