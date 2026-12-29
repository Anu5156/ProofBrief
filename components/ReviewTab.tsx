import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { forPoint, type Entry } from "@/lib/history";
import { inConflict, ORIGINS, type EditablePoint, type Relabel, type Resolution } from "@/lib/points";
import { inOrder, SOURCES, type Message } from "@/lib/project";
import type { Analysis } from "@/lib/schema";
import { arrange, ARRANGE, count, guesses, isEdited, select, type Arrange, type Filter } from "@/lib/view";
import { AiSuggestions } from "./AiSuggestions";
import { Gem } from "./Gem";
import { Messages } from "./Messages";
import { NAMES } from "./names";
import { PointDetail } from "./PointDetail";
import { Thread } from "./Thread";

type Props = {
  messages: Message[];
  busy: boolean;
  onMessages: (messages: Message[]) => Promise<void>;
  onCloseProject: () => void;
  points: EditablePoint[];
  selectedId: string;
  /** Changes when the user picks a point in the strip above. */
  picked: number;
  notChecked: boolean;
  rejected: Analysis["rejected"];
  history: Entry[];
  onSelect: (id: string) => void;
  onRelabel: (id: string, change: Relabel) => void;
  onResolve: (id: string, word: string, r: Resolution) => void;
};

const smooth = (): ScrollBehavior =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

export function ReviewTab(props: Props) {
  const { messages, busy, onMessages, onCloseProject, points, selectedId, picked, notChecked, rejected, history, onSelect, onRelabel, onResolve } = props;
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [by, setBy] = useState<Arrange>("label");
  /** On a phone only one side fits, so the user switches between them. */
  const [pane, setPane] = useState<"points" | "message">("points");
  const desk = useRef<HTMLDivElement>(null);
  const searchBox = useRef<HTMLInputElement>(null);
  const first = useRef(true);
  /** Set when the keyboard should follow the selection. */
  const focusRow = useRef(false);

  const ordered = inOrder(messages);
  const labels = { ...NAMES, missing: notChecked ? "Not checked" : NAMES.missing };
  const visible = useMemo(() => select(points, filter, search), [points, filter, search]);
  const groups = arrange(visible, by, messages, labels);
  const inListOrder = groups.flatMap((g) => g.list);
  const shown = new Set(visible.map((p) => p.id));
  const selected = points.find((p) => p.id === selectedId);
  const guessed = guesses(points);
  const aiCount = rejected.length + guessed.length;

  const reset = () => {
    setFilter("all");
    setSearch("");
  };

  /** Chosen from the message or the strip, so the list must be able to show it. */
  const choose = (id: string, follow = false) => {
    if (!shown.has(id)) reset();
    focusRow.current = follow;
    setPane("points");
    onSelect(id);
  };

  // The strip above selects too. Make sure its point isn't hidden by a filter.
  const lastSelected = useRef(selectedId);
  useEffect(() => {
    if (lastSelected.current !== selectedId) {
      lastSelected.current = selectedId;
      if (!shown.has(selectedId) && points.some((p) => p.id === selectedId)) reset();
      setPane("points");
      return;
    }
    // The list changed under the selection, for example after a new label. Move to the next point.
    if (visible.length && !shown.has(selectedId)) {
      const lost = document.activeElement === document.body;
      lastSelected.current = inListOrder[0].id;
      focusRow.current = lost;
      onSelect(inListOrder[0].id);
    }
  });

  // Picking the point that is already selected must show it too.
  const lastPicked = useRef(picked);
  useEffect(() => {
    if (lastPicked.current === picked) return;
    lastPicked.current = picked;
    if (!shown.has(selectedId)) reset();
    setPane("points");
  });
  // Once the last conflict is settled, an empty list helps nobody.
  useEffect(() => {
    if (filter === "conflict" && count(points, "conflict") === 0) setFilter("all");
  }, [filter, points]);

  // Bring the chosen point into view, but don't move the page when it first opens.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const row = document.getElementById(`row-${selectedId}`);
    if (focusRow.current) {
      focusRow.current = false;
      row?.querySelector<HTMLElement>(".row")?.focus({ preventScroll: true });
    }
    row?.scrollIntoView({ block: "nearest", behavior: smooth() });
    // On wide screens the messages scroll inside their own sheet.
    const sheet = desk.current?.querySelector<HTMLElement>(".source");
    const mark = sheet?.querySelector<HTMLElement>("mark[data-selected]");
    if (sheet && mark && sheet.scrollHeight > sheet.clientHeight) {
      const m = mark.getBoundingClientRect();
      const s = sheet.getBoundingClientRect();
      if (m.top < s.top + 24 || m.bottom > s.bottom - 24) sheet.scrollBy({ top: m.top - s.top - s.height / 2, behavior: smooth() });
    }
  }, [selectedId, pane]);

  // "/" jumps to the search box, unless the user is typing somewhere.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest?.("input, textarea, select, dialog");
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || typing) return;
      e.preventDefault();
      setPane("points");
      searchBox.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** Up and down move through the list, in the order it is shown. */
  function onRowKey(e: KeyboardEvent, id: string) {
    const at = inListOrder.findIndex((p) => p.id === id);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: inListOrder.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = inListOrder[to];
    if (!next || next.id === id) return;
    focusRow.current = true;
    onSelect(next.id);
  }

  function showInMessage() {
    setPane("message");
    // Wait for the pane to appear before moving there.
    requestAnimationFrame(() => {
      const mark = desk.current?.querySelector<HTMLElement>("mark[data-selected]");
      mark?.focus({ preventScroll: true });
      mark?.scrollIntoView({ block: "center", behavior: smooth() });
    });
  }

  /** Only worth showing when there is more than one place to look. */
  const placesOf = (p: EditablePoint): string[] => {
    if (!p.quote || (ordered.length === 1 && !p.others.length)) return [];
    const place = (q: { messageId: string }) => {
      const n = ordered.findIndex((m) => m.id === q.messageId);
      return `message ${n + 1}, ${SOURCES[ordered[n]?.source ?? "other"].toLowerCase()}`;
    };
    if (!p.others.length) return [`From ${place(p.quote)}`];
    // Several vague words are different findings, not one thing said again.
    const different = p.original.ambiguities.length > 1;
    if (different && ordered.length === 1) return [];
    const all = [p.quote, ...p.others];
    return [
      p.conflict ? "The answers don't match:" : different ? "Found in:" : `Mentioned ${all.length} times:`,
      ...all.map((q) => `“${q.text}” in ${place(q)}`),
    ];
  };

  const trailOf = (p: EditablePoint): string => {
    const said = { new: "First said", repeated: "Said again", clarified: "Clarified", updated: "Updated", removed: "Turned down", unclear: "Another unclear word", contradicted: "Contradicted" };
    return p.original.trail.map((s) => `${said[s.kind]} in message ${ordered.findIndex((m) => m.id === s.messageId) + 1}${s.because ? `, on purpose: “${s.because}”` : ""}.`).join(" ");
  };

  const chips: [Filter, string, number][] = [
    ["all", "All", points.length],
    ["confirmed", labels.confirmed, count(points, "confirmed")],
    ["unclear", labels.unclear, count(points, "unclear")],
    ["missing", labels.missing, count(points, "missing")],
    ["open", "Still open", count(points, "open")],
    ["conflict", "Conflicts", count(points, "conflict")],
    ["edited", "Edited by you", count(points, "edited")],
    ["ai", "AI suggestions left out", aiCount],
  ];

  return (
    <>
      <div className="panes" role="group" aria-label="Show">
        <button type="button" aria-pressed={pane === "points"} onClick={() => setPane("points")}>Points ({points.length})</button>
        <button type="button" aria-pressed={pane === "message"} onClick={() => setPane("message")}>
          {messages.length === 1 ? "Message" : `Messages (${messages.length})`}
        </button>
      </div>
      <div className="desk" ref={desk} data-pane={pane} aria-busy={busy}>
        <section className="sheet source" aria-labelledby="source-title">
          <h2 id="source-title">{messages.length === 1 ? "Client's message" : "Client's messages"}</h2>
          <Messages
            {...{ messages, points, selectedId, busy, onMessages, onCloseProject }}
            shown={filter === "ai" ? null : shown}
            onSelect={choose}
          />
        </section>

        <section className="points" aria-label="Points found">
          <div className="tools-bar">
            <div className="find">
              <input
                ref={searchBox}
                type="search"
                aria-label="Search the points"
                placeholder="Search the points"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  if (filter === "ai") setFilter("all");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setSearch("");
                  if (e.key === "ArrowDown" && inListOrder.length) {
                    e.preventDefault();
                    focusRow.current = true;
                    if (inListOrder[0].id === selectedId) document.querySelector<HTMLElement>(`#row-${CSS.escape(selectedId)} .row`)?.focus();
                    else onSelect(inListOrder[0].id);
                  }
                }}
              />
              <label>
                Sort by
                <select value={by} disabled={filter === "ai"} onChange={(e) => setBy(e.target.value as Arrange)}>
                  {Object.entries(ARRANGE).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
            </div>
            <div className="filters" role="group" aria-label="Show only">
              {chips
                .filter(([id, , n]) => n > 0 || !["edited", "ai", "conflict"].includes(id) || filter === id)
                .map(([id, name, n]) => (
                  <button key={id} type="button" aria-pressed={filter === id} onClick={() => { setFilter(id); if (id === "ai") setSearch(""); }}>
                    {name} <span>{n}</span>
                  </button>
                ))}
            </div>
            <p className="sr-only" role="status">
              {filter === "ai" ? `${aiCount} AI suggestions left out` : `Showing ${visible.length} of ${points.length} points`}
            </p>
          </div>

          {filter === "ai" ? (
            <AiSuggestions rejected={rejected} guessed={guessed} onOpen={(id) => choose(id, true)} />
          ) : (
            groups.map(({ id, name, list }) => (
              <div key={id} className={`group ${id}`}>
                <h2>{name} ({list.length})</h2>
                <ul>
                  {list.map((p) => {
                    const open = p.id === selectedId;
                    return (
                      <li key={p.id} id={`row-${p.id}`} className={open ? "open" : undefined}>
                        <button
                          type="button"
                          className="row"
                          aria-expanded={open}
                          onClick={() => onSelect(p.id)}
                          onKeyDown={(e) => onRowKey(e, p.id)}
                        >
                          <Gem status={p.status} />
                          <span className="name">
                            {p.field}
                            <span className="sr-only">, {labels[p.status]}</span>
                            {inConflict(p) && <span className="edited clash">Conflict</span>}
                            {isEdited(p) && <span className="edited">Edited</span>}
                          </span>
                          <span className="proof">
                            {p.status === "confirmed" && p.origin !== "client" ? ORIGINS[p.origin]
                              : p.proposal ? `We suggest “${p.proposal}”`
                              : p.quote ? `“${p.quote.text}”${p.others.length ? ` +${p.others.length}` : ""}`
                              : notChecked ? "Not found by our rules" : "Not mentioned"}
                          </span>
                        </button>
                        {open && (
                          <div className="unfold">
                            <div>
                              <PointDetail
                                point={p}
                                sources={placesOf(p)}
                                trail={trailOf(p)}
                                messages={messages}
                                history={forPoint(history, p.original)}
                                onShow={p.quote ? showInMessage : undefined}
                                onRelabel={(change) => onRelabel(p.id, change)}
                                onResolve={(word, x) => onResolve(p.id, word, x)}
                              />
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
          {filter !== "ai" && visible.length === 0 && (
            <div className="none">
              <p>No points match{search.trim() ? ` “${search.trim()}”` : " this filter"}.</p>
              <button type="button" className="btn ghost" onClick={reset}>Show all points</button>
            </div>
          )}
          {filter !== "ai" && visible.length > 1 && (
            <p className="keys soft">Press <kbd>↑</kbd> and <kbd>↓</kbd> to move between points, and <kbd>/</kbd> to search.</p>
          )}
        </section>
        <Thread desk={desk} id={selected?.quote && shown.has(selectedId) ? selectedId : ""} status={selected?.status ?? "missing"} />
      </div>
    </>
  );
}
