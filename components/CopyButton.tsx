import { useEffect, useState } from "react";

type State = "idle" | "copied" | "failed";

/** Older route, for browsers or embedded pages that block the clipboard API. */
function copyWithSelection(text: string): boolean {
  const active = document.activeElement as HTMLElement | null;
  const area = document.createElement("textarea");
  area.value = text;
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.append(area);
  area.select();
  const ok = document.execCommand("copy");
  area.remove();
  active?.focus();
  return ok;
}

/** `name` is for screen readers, when several buttons say only "Copy". */
export function CopyButton({ label, text, small, name }: { label: string; text: string; small?: boolean; name?: string }) {
  const [state, setState] = useState<State>("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 2500);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState(copyWithSelection(text) ? "copied" : "failed");
    }
  }

  return (
    <>
      <button className={small ? "link copy" : "btn copy"} type="button" aria-label={name} disabled={!text} onClick={copy}>
        {/* Both words share one space, so the button never changes width. */}
        <span data-hidden={state !== "idle" || undefined}>{label}</span>
        <span data-hidden={state === "idle" || undefined}>{state === "failed" ? "Copy failed" : "Copied"}</span>
      </button>
      <span className="sr-only" role="status">
        {state === "copied" && "Copied to the clipboard."}
        {state === "failed" && "Your browser blocked copying. Select the text and copy it."}
      </span>
    </>
  );
}
