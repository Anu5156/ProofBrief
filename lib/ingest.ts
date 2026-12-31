import { MAX_CHARS, MAX_TOTAL } from "./project";

// Turns a chat export, an email or a document into client messages. Plain code, no AI.

export type Part = { sender: string; receivedAt: string; text: string };
export type Kind = "whatsapp" | "email" | "text";
export const MOST_MESSAGES = 20;

export const cleanText = (text: string): string =>
  text.replace(/\r\n?/g, "\n").replace(/[\u200e\u200f\u202a-\u202e\ufeff]/g, "").replace(/[\u00a0\u202f]/g, " ")
    .replace(/[\u0000-\u0008\u000b-\u001f]/g, "").replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();

// "12/12/2026, 10:41 pm - Ravi: hi" (Android) and "[12/12/26, 22:41:05] Ravi: hi" (iPhone). Dates are day/month.
const LINE = /^\[?(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*([ap])?\.?(?:m\.?)?\]?\s*(?:-\s*)?(.*)$/i;
const NOT_A_MESSAGE = /^(<media omitted>|(image|video|audio|sticker|document|gif) omitted|this message was deleted|you deleted this message|waiting for this message)\.?$/i;

function stamp(d: number, m: number, y: number, h: number, min: number, half?: string): string {
  if (half) h = (h % 12) + (half.toLowerCase() === "p" ? 12 : 0);
  if (m > 12 && d <= 12) [d, m] = [m, d];
  if (y < 100) y += 2000;
  const date = new Date(Date.UTC(y, m - 1, d, h, min));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d && h < 24 && min < 60 ? date.toISOString().slice(0, 16) : "";
}

export function parseChat(text: string): Part[] {
  const parts: Part[] = [];
  let open: Part | null = null;
  for (const line of cleanText(text).split("\n")) {
    const found = LINE.exec(line);
    if (!found) {
      if (open) open.text += `\n${line}`;
      continue;
    }
    const [, d, m, y, h, min, half, rest] = found;
    const said = /^([^:]{1,60}):\s?(.*)$/.exec(rest);
    // A line with a time but no name is a notice from the app, such as "You were added".
    open = said ? { sender: said[1].trim(), receivedAt: stamp(+d, +m, +y, +h, +min, half), text: said[2] } : null;
    if (open) parts.push(open);
  }
  return parts.map((p) => ({ ...p, text: p.text.replace(/<This message was edited>/gi, "").trim() })).filter((p) => p.text && !NOT_A_MESSAGE.test(p.text));
}

const HEADER = /^(from|to|cc|bcc|subject|date|sent|reply-to):\s*(.*)$/i;

/** One email, without its headers, the thread quoted under it or the signature. */
export function parseEmail(text: string): Part | null {
  const lines = cleanText(text).split("\n");
  const head: Record<string, string> = {};
  let i = 0;
  for (; i < lines.length; i++) {
    const found = HEADER.exec(lines[i]);
    if (found) head[found[1].toLowerCase()] = found[2];
    else if (lines[i] === "" || !Object.keys(head).length) break;
  }
  if (!head.from) return null;
  const body: string[] = [];
  for (const line of lines.slice(i)) {
    if (/^(-- ?$|On .+wrote:$|-{2,}\s*(Original|Forwarded) message|>)/i.test(line) || /^From:\s/.test(line)) break;
    body.push(line);
  }
  const date = new Date(head.date ?? head.sent ?? "");
  const local = Number.isNaN(date.getTime()) ? "" : new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  const said = body.join("\n").trim();
  return said ? { sender: head.from.replace(/<.*?>/g, "").replace(/"/g, "").trim() || head.from, receivedAt: local, text: said } : null;
}

export function read(text: string): { kind: Kind; parts: Part[] } {
  const chat = parseChat(text);
  if (chat.length >= 2) return { kind: "whatsapp", parts: chat };
  const email = parseEmail(text);
  if (email) return { kind: "email", parts: [email] };
  const whole = cleanText(text);
  return { kind: "text", parts: whole ? [{ sender: "", receivedAt: "", text: whole }] : [] };
}

export const senders = (parts: Part[]): string[] => [...new Set(parts.map((p) => p.sender).filter(Boolean))];

/** The same words from the same person more than once. The first is kept. */
export function withoutRepeats(parts: Part[]): { parts: Part[]; repeats: number } {
  const seen = new Set<string>();
  const kept = parts.filter((p) => {
    // Short answers such as "yes" can mean something new each time.
    if (p.text.length < 20) return true;
    const key = `${p.sender}|${p.text.toLowerCase().replace(/\s+/g, " ")}`;
    return !seen.has(key) && !!seen.add(key);
  });
  return { parts: kept, repeats: parts.length - kept.length };
}

/** Cuts at a line, sentence or space, so that no piece is longer than one message may be. */
export function split(text: string, most = MAX_CHARS): string[] {
  const out: string[] = [];
  let rest = text.trim();
  while (rest.length > most) {
    const head = rest.slice(0, most);
    const at = [head.lastIndexOf("\n"), head.lastIndexOf(". ") + 1, head.lastIndexOf("। ") + 1, head.lastIndexOf(" ")].find((n) => n > most / 2) ?? most;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  return rest ? [...out, rest] : out;
}

/**
 * Fits a long conversation into the limits. Neighbouring messages are joined, oldest first, and if it
 * still doesn't fit, the newest are kept. `leftOut` counts the messages that were not included.
 */
export function fit(parts: Part[]): { parts: Part[]; leftOut: number } {
  const ordered = parts.map((p, i) => ({ p, i })).sort((a, b) => a.p.receivedAt.localeCompare(b.p.receivedAt) || a.i - b.i).map((x) => x.p);
  let pieces = ordered.flatMap((p, n) => split(p.text).map((text) => ({ ...p, text, from: [n] })));
  if (pieces.length > MOST_MESSAGES) {
    const size = Math.min(MAX_CHARS, Math.max(500, Math.ceil(pieces.reduce((sum, p) => sum + p.text.length + 1, 0) / MOST_MESSAGES)));
    pieces = pieces.reduce<typeof pieces>((joined, p) => {
      const last = joined.at(-1);
      if (last && last.sender === p.sender && last.text.length + p.text.length + 1 <= size) {
        last.text += `\n${p.text}`;
        last.from.push(...p.from);
      } else joined.push({ ...p });
      return joined;
    }, []);
  }
  const kept: typeof pieces = [];
  let total = 0;
  for (const p of [...pieces].reverse()) {
    if (kept.length === MOST_MESSAGES || total + p.text.length > MAX_TOTAL) break;
    total += p.text.length;
    kept.unshift(p);
  }
  const used = new Set(kept.flatMap((p) => p.from));
  return { parts: kept.map(({ sender, receivedAt, text }) => ({ sender, receivedAt, text })), leftOut: ordered.length - used.size };
}
