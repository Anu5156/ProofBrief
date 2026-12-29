"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { analyze } from "@/lib/api";
import { newProject, type Message, type Project } from "@/lib/project";
import type { Analysis } from "@/lib/schema";
import { PasteScreen } from "./PasteScreen";
import { ReviewScreen } from "./ReviewScreen";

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
  const [open, setOpen] = useState<{ project: Project; analysis: Analysis } | null>(null);

  // Nothing is stored, so warn before a refresh throws away the user's edits.
  useEffect(() => {
    if (!open) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [open]);

  async function start(first: Message, details: Partial<Project>) {
    const project: Project = { ...newProject(), ...details, messages: [first] };
    const analysis = await analyze(project);
    glide(() => setOpen({ project, analysis }));
    window.scrollTo(0, 0);
  }

  function close() {
    glide(() => setOpen(null));
    window.scrollTo(0, 0);
  }

  return open ? (
    <ReviewScreen key={open.project.id} project={open.project} analysis={open.analysis} onClose={close} />
  ) : (
    <PasteScreen onStart={start} />
  );
}
