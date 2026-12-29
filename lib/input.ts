import { detectLanguage } from "./language";
import { MAX_CHARS } from "./project";

export type InputProblem = { message: string; /** True if the user may carry on anyway. */ canContinue: boolean };

const stop = (message: string): InputProblem => ({ message, canContinue: false });
const warn = (message: string): InputProblem => ({ message, canContinue: true });

/** Letters mashed on a keyboard: no vowels, five consonants in a row, or one letter repeated. */
const looksMashed = (w: string) =>
  w !== w.toUpperCase() &&
  (!/[aeiouy]/i.test(w) || /[bcdfghjklmnpqrstvwxz]{5}/i.test(w) || /(.)\1{3}/i.test(w));

/**
 * Checks a message before we send it anywhere. Returns null if it looks fine.
 * A reply may be as short as "Yes", "₹20,000" or "1. 15 January".
 */
export function checkInput(text: string, isReply = false): InputProblem | null {
  const t = text.trim();
  if (!t) return stop("Paste the client's message first.");
  if (text.length > MAX_CHARS) return stop("That message is too long. Keep it under 5,000 characters.");
  const withoutLinks = t.replace(/\bhttps?:\/\/\S+/gi, " ");
  const all = withoutLinks.match(/[\p{L}\p{M}\u200c\u200d]+/gu) ?? [];
  if (!all.length && isReply && /\p{N}/u.test(withoutLinks)) return null;
  if (!all.length) return stop("There are no words in this message. Paste what the client wrote.");
  if (detectLanguage(withoutLinks).unsupported) {
    return warn("This looks like a language we don't support yet. We support English, Hindi and Kannada.");
  }
  if (all.length < 2 && isReply) return null;
  if (all.length < 2) return warn("This is only one word, so there is very little to check.");
  const latin = all.filter((w) => /^\p{Script=Latin}{4,}$/u.test(w));
  if (latin.length >= all.length / 2 && latin.filter(looksMashed).length > latin.length / 2) {
    return warn("This doesn't look like a real message. Check what you pasted.");
  }
  return null;
}
