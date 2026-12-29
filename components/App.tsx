"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { analyze, prepare } from "@/lib/api";
import { drop, KEY, merged, put, readStore, type Store } from "@/lib/template";
import { BUILT_IN } from "@/lib/template-data";
import { newProject, type Message, type Project } from "@/lib/project";
import type { Analysis } from "@/lib/schema";
import { PasteScreen } from "./PasteScreen";
import { ReviewScreen, type Kept } from "./ReviewScreen";
import { Dashboard } from "./Dashboard";
import * as box from "@/lib/workspace";
import { closeShare, type Share } from "@/lib/share";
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

type Open = { project: Project; analysis: Analysis; kept?: Kept };
/** The address says which screen is open, so a refresh or the Back button stays in place. It holds only the project's random id. */
type Page = { name: "new" } | { name: "list" } | { name: "project"; open: Open };

const readAll = (): box.Saved[] => {
  try { return box.all(localStorage); } catch { return []; }
};

export function App() {
  const [mine, setMine] = useState<Store>([]);
  /** The project type that is open in the editor. */
  const [editing, setEditing] = useState<string | null>(null);
  /** null until the browser has been read. */
  const [page, setPage] = useState<Page | null>(null);
  const [projects, setProjects] = useState<box.Saved[]>([]);
  /** The project that was just checked, in case the browser can't keep it. */
  const fresh = useRef<Open | null>(null);
  /** Projects that have been written once. If one disappears, it was deleted, so it isn't written again. */
  const written = useRef(new Set<string>());

  const show = useCallback(() => {
    const hash = window.location.hash.slice(1);
    const list = readAll();
    setProjects(list);
    if (hash.startsWith("p/")) {
      const id = hash.slice(2);
      const found = list.find((p) => p.id === id);
      if (found) {
        written.current.add(id);
        const { project, analysis, ...kept } = found.state;
        return setPage({ name: "project", open: { project: project as unknown as Project, analysis, kept: kept as Kept } });
      }
      if (fresh.current?.project.id === id) return setPage({ name: "project", open: fresh.current });
    }
    setPage(hash === "new" || (!hash && !list.length) ? { name: "new" } : { name: "list" });
  }, []);

  const go = (hash: string) => {
    glide(() => {
      window.history.pushState(null, "", `#${hash}`);
      show();
    });
    window.scrollTo(0, 0);
  };

  // Only the user's own things are kept, and only in this browser.
  useEffect(() => {
    try { setMine(readStore(localStorage.getItem(KEY))); } catch { /* The browser doesn't allow it. The built-in types still work. */ }
    show();
    // Another tab may change the list.
    const other = () => setProjects(readAll());
    window.addEventListener("popstate", show);
    window.addEventListener("storage", other);
    return () => {
      window.removeEventListener("popstate", show);
      window.removeEventListener("storage", other);
    };
  }, [show]);
  const keep = (next: Store) => {
    setMine(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* They last until the page is closed. */ }
  };
  const types: TypeList = { all: merged(BUILT_IN, mine), mine: mine.map((t) => t.id), builtIn: BUILT_IN.map((t) => t.id) };

  async function start(first: Message, details: Partial<Project>) {
    const project = prepare({ ...newProject(), ...details, messages: [first] }, types.all);
    const analysis = await analyze(project);
    fresh.current = { project, analysis };
    go(`p/${project.id}`);
  }

  function save(state: object & { project: Project }, summary: box.Summary): string {
    const { id } = state.project;
    try {
      if (written.current.has(id) && !box.load(localStorage, id)) return "This project was deleted in another tab, or its saved copy is damaged.";
      box.save(localStorage, id, state, summary, new Date().toISOString());
      written.current.add(id);
      return "";
    } catch {
      return "This browser is out of space or doesn't allow saving. Delete old projects, or download the brief before you leave.";
    }
  }

  /** Changes the saved list, then reads it again. */
  const change = (act: () => void) => {
    try { act(); } catch { /* The browser doesn't allow it. The list shows what is really there. */ }
    setProjects(readAll());
  };

  /** Deleting a project also removes what its review links put on the server. */
  const remove = (id: string) => {
    let links: Share[] = [];
    try { links = (box.load(localStorage, id)?.state as { links?: Share[] } | undefined)?.links ?? []; } catch { /* Nothing to remove. */ }
    for (const link of links) closeShare(link, true).catch(() => { /* It expires by itself. */ });
    change(() => box.remove(localStorage, id));
  };

  return (
    <>
      {page?.name === "new" && <PasteScreen saved={projects.length} onProjects={() => go("projects")} types={types} onTypes={setEditing} onStart={start} />}
      {page?.name === "list" && (
        <Dashboard
          projects={projects}
          onOpen={(id) => go(`p/${id}`)}
          onNew={() => go("new")}
          onArchive={(id, on) => change(() => box.setArchived(localStorage, id, on))}
          onDelete={remove}
        />
      )}
      {page?.name === "project" && (
        <ReviewScreen
          key={page.open.project.id}
          {...page.open}
          types={types}
          onTypes={setEditing}
          onSave={save}
          onClose={() => go("projects")}
          onDelete={() => {
            const { id } = page.open.project;
            fresh.current = null;
            remove(id);
            go("projects");
          }}
        />
      )}
      {editing !== null && <Templates {...types} start={editing} onSave={(t) => keep(put(mine, t))} onDrop={(id) => keep(drop(mine, id))} onClose={() => setEditing(null)} />}
    </>
  );
}
