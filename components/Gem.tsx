import type { Status } from "@/lib/schema";

/** One stone per label, each with its own cut, so colour is never the only signal. */
export function Gem({ status, size = 20 }: { status: Status; size?: number }) {
  return (
    <svg className={`gem ${status}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {status === "confirmed" && (
        <>
          <path className="stone" d="M8 2h8l6 6v8l-6 6H8l-6-6V8z" />
          <path className="light" d="M8 2h8l6 6-5 1-2-2H9L7 9 2 8z" />
          <path className="table" d="M9 7h6l2 2v6l-2 2H9l-2-2V9z" />
        </>
      )}
      {status === "unclear" && (
        <>
          <circle className="stone" cx="12" cy="12" r="10" />
          <path className="light" d="M12 2l4 6h5.200A10 10 0 0 0 12 2zM12 2L8 8H2.800A10 10 0 0 1 12 2z" />
          <path className="table" d="M8 8h8l2 5-6 5-6-5z" />
        </>
      )}
      {status === "missing" && (
        <path className="setting" d="M12 2.500 21.500 12 12 21.500 2.500 12z" />
      )}
    </svg>
  );
}
