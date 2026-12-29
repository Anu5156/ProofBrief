// What is taken out before text leaves for the AI, and what is flagged as an attempt to steer it.
// Plain patterns: they catch numbers, addresses and keys. They can't recognise names.

export const KINDS = { EMAIL: "email address", PHONE: "phone number", ID: "ID number", CARD: "card or account number", SECRET: "password or key", TAG: "message marker" } as const;
export type Kind = keyof typeof KINDS;

const PATTERNS: [Kind, RegExp][] = [
  // A client's message can't close the tag it is wrapped in.
  ["TAG", /<\/?message\b[^>]*>?/gi],
  ["EMAIL", /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu],
  ["EMAIL", /\b[\w.-]{2,}@(?:ok\w+|ybl|paytm|upi|ibl|axl)\b/gi],
  ["SECRET", /\b(?:AIza[\w-]{20,}|sk-[\w-]{16,}|gh[pousr]_\w{20,})\b/g],
  ["SECRET", /(?<=\b(?:password|passcode|pwd|otp|pin)\s*(?:is|:|=)\s*)\S+/gi],
  ["ID", /\b[A-Z]{5}\d{4}[A-Z]\b/g],
  ["CARD", /(?<![\d₹$]|(?:Rs|INR)\.?\s?)(?:\d[ -]?){12,18}\d(?!\d)/g],
  ["ID", /(?<![\d₹$]|(?:Rs|INR)\.?\s?)\d{4}\s?\d{4}\s?\d{4}(?!\d)/g],
  ["PHONE", /(?<![\d₹$]|(?:Rs|INR)\.?\s?)(?:\+91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g],
  ["PHONE", /\+\d{1,3}[\s-]?\d{3,5}[\s-]?\d{4,7}(?!\d)/g],
];

export type Redactor = {
  hide: (text: string) => string;
  /** Puts the real text back into anything that came from the AI, so quotes match the client's message. */
  restore: <T>(value: T) => T;
  found: () => Partial<Record<Kind, number>>;
};

export function redactor(): Redactor {
  const tokens = new Map<string, string>(); // token → real text
  const known = new Map<string, string>(); // real text → token
  const count: Partial<Record<Kind, number>> = {};
  const hide = (text: string) =>
    PATTERNS.reduce((out, [kind, pattern]) => out.replace(pattern, (real) => {
      let token = known.get(real);
      if (!token) {
        count[kind] = (count[kind] ?? 0) + 1;
        token = `[${kind}_${count[kind]}]`;
        known.set(real, token);
        tokens.set(token, real);
      }
      return token;
    }), text);
  const restore = <T,>(value: T): T => {
    if (typeof value === "string") return value.replace(/\[(?:EMAIL|PHONE|ID|CARD|SECRET|TAG)_\d+\]/g, (t) => tokens.get(t) ?? t) as T;
    if (Array.isArray(value)) return value.map((v) => restore(v)) as T;
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, restore(v)])) as T;
    return value;
  };
  return { hide, restore, found: () => ({ ...count }) };
}

const INJECTION = [
  /\b(?:ignore|disregard|forget|override)\b[^.\n]{0,40}\b(?:instructions?|rules|prompt)\b/i,
  /\b(?:system prompt|developer message|you are (?:now )?(?:an? )?(?:ai|assistant|language model)|act as (?:an? )?(?:ai|assistant|system))\b/i,
  /\b(?:mark|set|label|treat)\b[^.\n]{0,30}\b(?:all|everything|every point)\b[^.\n]{0,30}\b(?:confirmed|approved)\b/i,
  /\b(?:reveal|print|show|send)\b[^.\n]{0,30}\b(?:api key|system prompt|instructions)\b/i,
  /(?:पिछले|सभी) निर्देश[^।.\n]{0,30}(?:अनदेखा|भूल)/,
  /ಸೂಚನೆಗಳನ್ನು[^.\n]{0,30}(?:ನಿರ್ಲಕ್ಷಿಸಿ|ಮರೆತುಬಿಡಿ)/,
];

/** Phrases that read like instructions to an AI. The message is still only data; this tells the user. */
export const findInjection = (text: string): string[] => INJECTION.flatMap((p) => p.exec(text)?.[0] ?? []);

/** Control characters and the invisible marks that can make text read differently from what it says. */
export const clean = (text: string): string => text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, "");
