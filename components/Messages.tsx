import { useState, type CSSProperties } from "react";
import { checkInput, type InputProblem } from "@/lib/input";
import { provenBy, segments, type EditablePoint } from "@/lib/points";
import { inOrder, localNow, MAX_CHARS, MAX_MESSAGES, newMessage, SOURCES, when, type Message, type Source } from "@/lib/project";
import { Dialog } from "./Dialog";
import { SourceFields } from "./Fields";
import { NAMES } from "./names";

type Props = {
  messages: Message[];
  points: EditablePoint[];
  selectedId: string;
  busy: boolean;
  /** Points the list shows now. The others are faded. null fades them all. */
  shown: Set<string> | null;
  /** `follow` moves the keyboard to the point as well. */
  onSelect: (id: string, follow?: boolean) => void;
  /** Checks the project again. Throws if that fails, and nothing changes. */
  onMessages: (messages: Message[]) => Promise<void>;
  onCloseProject: () => void;
};

export function Messages({ messages, points, selectedId, busy, shown, onSelect, onMessages, onCloseProject }: Props) {
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Message | null>(null);
  const byId = new Map(points.map((p) => [p.id, p]));

  return (
    <>
      <ol className="messages">
        {inOrder(messages).map((m, n) => (
          <li key={m.id}>
            <div className="from">
              <span>
                <strong>Message {n + 1}</strong> {SOURCES[m.source]}, <time dateTime={m.receivedAt}>{when(m.receivedAt)}</time>
              </span>
              <button className="link" type="button" disabled={busy} aria-label={`Remove message ${n + 1}`} onClick={() => setRemoving(m)}>
                Remove
              </button>
            </div>
            <p className="message">
              {segments(m, points, selectedId).map((s, i) => {
                const p = s.pointId ? byId.get(s.pointId) : undefined;
                if (!p) return <span key={i}>{s.text}</span>;
                return (
                  <mark
                    key={i}
                    className={p.status}
                    data-selected={p.id === selectedId || undefined}
                    data-faded={!shown?.has(p.id) || undefined}
                    style={{ "--i": i } as CSSProperties}
                    role="button"
                    tabIndex={0}
                    aria-pressed={p.id === selectedId}
                    aria-label={`${s.text}. ${NAMES[p.status]}: ${p.field}`}
                    onClick={() => onSelect(p.id)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter" && e.key !== " ") return;
                      e.preventDefault();
                      onSelect(p.id, true);
                    }}
                  >
                    {s.text}
                  </mark>
                );
              })}
            </p>
          </li>
        ))}
      </ol>

      {adding ? (
        <AddMessage busy={busy} onCancel={() => setAdding(false)} onAdd={async (m) => {
          await onMessages([...messages, m]);
          setAdding(false);
        }} />
      ) : (
        <button className="btn quiet add" type="button" disabled={busy || messages.length >= MAX_MESSAGES} onClick={() => setAdding(true)}>
          Add another message
        </button>
      )}

      {removing && (
        <RemoveMessage
          message={removing}
          number={inOrder(messages).findIndex((m) => m.id === removing.id) + 1}
          only={messages.length === 1}
          lost={provenBy(points, removing.id)}
          busy={busy}
          onCancel={() => setRemoving(null)}
          onRemove={async () => {
            if (messages.length === 1) return onCloseProject();
            await onMessages(messages.filter((m) => m.id !== removing.id));
            setRemoving(null);
          }}
        />
      )}
    </>
  );
}

const reasonFrom = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

function AddMessage({ busy, onAdd, onCancel }: { busy: boolean; onAdd: (m: Message) => Promise<void>; onCancel: () => void }) {
  const [text, setText] = useState("");
  const [source, setSource] = useState<Source>("chat");
  const [receivedAt, setReceivedAt] = useState(localNow);
  const [problem, setProblem] = useState<InputProblem | null>(null);

  async function add(anyway = false) {
    const found = checkInput(text);
    if (found && !(anyway && found.canContinue)) {
      setProblem(found);
      return;
    }
    setProblem(null);
    try {
      await onAdd(newMessage(text, source, receivedAt));
    } catch (e) {
      setProblem({ message: reasonFrom(e), canContinue: false });
    }
  }

  return (
    <form className="add-form" onSubmit={(e) => { e.preventDefault(); add(); }}>
      <label className="big" htmlFor="new-message">Next message</label>
      <textarea
        id="new-message"
        autoFocus
        rows={4}
        maxLength={MAX_CHARS}
        value={text}
        placeholder="Paste the client's reply or a later message"
        onChange={(e) => { setText(e.target.value); setProblem(null); }}
      />
      <div className="details-fields">
        <SourceFields
          source={source}
          receivedAt={receivedAt}
          onChange={(p) => {
            if (p.source) setSource(p.source);
            if (p.receivedAt !== undefined) setReceivedAt(p.receivedAt);
          }}
        />
      </div>
      <div className="error" role="alert">
        {problem?.message}{" "}
        {problem?.canContinue && <button className="link" type="button" onClick={() => add(true)}>Add it anyway</button>}
      </div>
      <div className="actions">
        <button className="btn" type="submit" disabled={busy}>{busy ? "Checking…" : "Add and check"}</button>
        <button className="btn quiet" type="button" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function RemoveMessage(props: {
  message: Message; number: number; only: boolean; lost: EditablePoint[]; busy: boolean;
  onCancel: () => void; onRemove: () => Promise<void> | void;
}) {
  const [error, setError] = useState("");
  const { lost, only, number, busy } = props;
  return (
    <Dialog title={only ? "Remove the only message?" : `Remove message ${number}?`} onClose={props.onCancel}>
      {only ? (
        <p>The project has no other proof, so it will be deleted from this browser. You can&apos;t undo this.</p>
      ) : lost.length ? (
        <>
          <p>This message is the proof for {lost.length === 1 ? "this point" : `these ${lost.length} points`}:</p>
          <ul className="lost">{lost.map((p) => <li key={p.id}>{p.field}: “{(p.origin === "answered" ? p.quote : p.original.quote)!.text}”</li>)}</ul>
          <p>Without it, we check the other messages again. Answers you typed yourself stay.</p>
        </>
      ) : (
        <p>No point uses this message as proof.</p>
      )}
      <p className="error" role="alert">{error}</p>
      <div className="actions">
        <button className="btn danger" type="button" disabled={busy} onClick={async () => {
          try {
            await props.onRemove();
          } catch (e) {
            setError(reasonFrom(e));
          }
        }}>
          {busy ? "Checking…" : only ? "Remove and delete project" : "Remove message"}
        </button>
        <button className="btn quiet" type="button" disabled={busy} onClick={props.onCancel}>Keep it</button>
      </div>
    </Dialog>
  );
}
