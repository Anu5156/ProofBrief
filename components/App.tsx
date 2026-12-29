"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { analyze, prepare } from "@/lib/api";
import { drop, KEY, merged, put, readStore, type Store } from "@/lib/template";
import { BUILT_IN } from "@/lib/template-data";
import { newProject, type Message, type Project } from "@/lib/project";
import type { Analysis } from "@/lib/schema";
import { PasteScreen } from "./PasteScreen";
import { ReviewScreen } from "./ReviewScreen";
import type { TypeList } from "./Fields";
import { Templates } from "./Templates";

/** Lets the sheet of paper glide between screens where the browser supports it. */
function glide(change: () => void) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!still && document.startViewTransition) {
    document.startViewTransition(() => flushSync(change));
  } else {
    change();
  }
}

export function App() {
  const [mine, setMine] = useState<Store>([]);
  /** The project type that is open in the editor. */
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState<{ project: Project; analysis: Analysis } | null>(null);

  // Only the user's own project types are kept, and only in this browser. Projects never are.
  useEffect(() => {
    try { setMine(readStore(localStorage.getItem(KEY))); } catch { /* The browser doesn't allow it. The built-in types still work. */ }
  }, []);
  const keep = (next: Store) => {
    setMine(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* They last until the page is closed. */ }
  };
  const types: TypeList = { all: merged(BUILT_IN, mine), mine: mine.map((t) => t.id), builtIn: BUILT_IN.map((t) => t.id) };

  // Projects aren't stored, so warn before a refresh throws away the user's edits.
  useEffect(() => {
    if (!open) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [open]);

  async function start(first: Message, details: Partial<Project>) {
    const project = prepare({ ...newProject(), ...details, messages: [first] }, types.all);
    const analysis = await analyze(project);
    glide(() => setOpen({ project, analysis }));
    window.scrollTo(0, 0);
  }

  function close() {
    glide(() => setOpen(null));
    window.scrollTo(0, 0);
  }

  return (
    <>
      {open ? <ReviewScreen key={open.project.id} project={open.project} analysis={open.analysis} types={types} onTypes={setEditing} onClose={close} /> : <PasteScreen types={types} onTypes={setEditing} onStart={start} />}
      {editing !== null && <Templates {...types} start={editing} onSave={(t) => keep(put(mine, t))} onDrop={(id) => keep(drop(mine, id))} onClose={() => setEditing(null)} />}
    </>
  );
}
