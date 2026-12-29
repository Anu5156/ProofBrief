// Finding words in the client's message without changing the message itself.

const SAME: Record<string, string> = { "‘": "'", "’": "'", "ʼ": "'", "“": '"', "”": '"', "–": "-", "—": "-" };
// ० to ९ and ೦ to ೯ become 0 to 9.
for (let n = 0; n < 10; n++) {
  SAME[String.fromCharCode(0x0966 + n)] = String(n);
  SAME[String.fromCharCode(0x0ce6 + n)] = String(n);
}

/** Lower-cases, evens out quote marks, digits and spaces, and remembers where each character came from. */
function normalise(text: string): { text: string; at: number[] } {
  let out = "";
  const at: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let c = text[i];
    if (/[\u200b-\u200d\ufeff]/.test(c)) continue;
    if (/\s/.test(c)) {
      if (out === "" || out.endsWith(" ")) continue;
      c = " ";
    }
    c = SAME[c] ?? c;
    const low = c.toLowerCase();
    out += low.length === 1 ? low : c;
    at.push(i);
  }
  return { text: out, at };
}

const isWordChar = (c: string | undefined) => c !== undefined && /[\p{L}\p{M}\p{N}]/u.test(c);

/** Where the quote appears in the message, or null if the client never wrote it. */
export function findQuote(message: string, quote: string): { text: string; start: number; end: number } | null {
  const source = normalise(message);
  const wanted = normalise(quote).text.replace(/^[\s"'.,…]+|[\s"',;:.!?…।]+$/g, "");
  if (!wanted) return null;
  for (let i = source.text.indexOf(wanted); i !== -1; i = source.text.indexOf(wanted, i + 1)) {
    const last = i + wanted.length - 1;
    const cutsWord =
      (isWordChar(wanted[0]) && isWordChar(source.text[i - 1])) ||
      (isWordChar(wanted.at(-1)) && isWordChar(source.text[last + 1]));
    if (cutsWord) continue;
    const start = source.at[i];
    const end = source.at[last] + 1;
    return { text: message.slice(start, end), start, end };
  }
  return null;
}

/** The part of the sentence around a quote, where words like "maybe" or "not" would sit. */
export function clauseAround(message: string, start: number, end: number): string {
  const breaks = /[.!?;](?=\s|$)|।|\n|,(?=\s)|\bbut\b|लेकिन|ಆದರೆ/gi;
  let from = 0;
  let to = message.length;
  for (const m of message.matchAll(breaks)) {
    if (m.index + m[0].length <= start) from = m.index + m[0].length;
    else if (m.index >= end) {
      to = m.index;
      break;
    }
  }
  return message.slice(from, to);
}

/** The whole sentence around a quote. */
export function sentenceAround(message: string, start: number, end: number): string {
  let [from, to] = [0, message.length];
  for (const m of message.matchAll(/[.!?](?=\s|$)|।|\n/g)) {
    if (m.index + m[0].length <= start) from = m.index + m[0].length;
    else if (m.index >= end) {
      to = m.index;
      break;
    }
  }
  return message.slice(from, to);
}

const NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
export const THOUSAND = "k|hazaa?r|हज़ार|हज\u093cार|हजार|ಸಾವಿರ|saavira|savira";
export const LAKH = "lakhs?|lacs?|laksha|लाख|ಲಕ್ಷ";
const NUMBER = new RegExp(`^(\\d+(?:\\.\\d+)?)\\s?(?:(${THOUSAND})|(${LAKH}))?$`, "u");
const TOKENS = new RegExp(
  `\\d+(?:\\.\\d+)?(?:\\s?(?:${THOUSAND}|${LAKH})(?![\\p{L}\\p{M}]))?|[\\p{L}\\p{M}]+(?:'[\\p{L}]+)?`, "gu");

/** Words and numbers in a form that can be compared: "Pages" and "page", "₹15,000" and "15k". */
export function words(text: string): string[] {
  const plain = normalise(text).text.replace(/(\d),(?=\d)/g, "$1");
  return [...plain.matchAll(TOKENS)].map(([w]) => {
    const n = NUMBER.exec(w);
    if (n) return String(Number(n[1]) * (n[2] ? 1_000 : n[3] ? 100_000 : 1));
    const spelled = NUMBERS.indexOf(w);
    return spelled >= 0 ? String(spelled) : w.replace(/'s$/, "");
  });
}

/** Same word, allowing English endings: order, orders, ordering. */
export function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (/\d/.test(a) || /\d/.test(b)) return false;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  if (short.length < 3) return false;
  const stem = short.replace(/(e|y)$/, "");
  return stem.length >= 3 && long.startsWith(stem) && /^(e|y|s|es|ed|er|ers|ing|ies|ied|d)?$/.test(long.slice(stem.length));
}

export const sentenceCase = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
