import { TO_BE_CONFIRMED } from "./points";
import type { Language } from "./language";
import { SECTIONS, type Brief } from "./brief";

// Translating a finished brief, and checking the translation. Headings come from our own list.
// Names, numbers, amounts, links and technical terms are held back, so they can't be changed.

const TERMS = "wordpress|shopify|wix|webflow|react native|react|next\\.?js|angular|vue|flutter|kotlin|swift|node\\.?js|python|django|laravel|php|html|css|firebase|supabase|mongodb|mysql|postgres(?:ql)?|figma|canva|photoshop|razorpay|stripe|paypal|paytm|phonepe|google pay|google maps|google analytics|whatsapp|instagram|upi|api|seo|sms|otp|pdf|png|svg|qr code";
const KEEP = new RegExp(
  [
    "“[^”]*”", // The client's quoted words stay as written.
    "https?:\\/\\/\\S+", "[\\w.+-]+@[\\w-]+\\.[\\w.]+", "\\b(?:REQ|DEC|PB)-[A-Z0-9]+",
    `(?<![\\p{L}\\p{N}])(?:${TERMS})(?![\\p{L}\\p{N}])`,
    "(?:₹|\\$|€|£|Rs\\.?\\s?)?\\p{N}(?:[\\p{N},.:/]*\\p{N})?%?",
  ].join("|"),
  "giu",
);

export function protect(text: string): { text: string; kept: string[] } {
  const kept: string[] = [];
  return { text: text.replace(KEEP, (m) => `⟦${kept.push(m) - 1}⟧`), kept };
}

/** Null if the translation lost, repeated or invented a held-back term. */
export function putBack(translated: string, kept: string[]): string | null {
  const seen = [...translated.matchAll(/⟦(\d+)⟧/g)].map((m) => Number(m[1]));
  if (seen.length !== kept.length || new Set(seen).size !== kept.length || seen.some((n) => n >= kept.length)) return null;
  return translated.replace(/⟦(\d+)⟧/g, (_, n) => kept[Number(n)]);
}

type Words = Record<Language, string>;
const w = (en: string, hi: string, kn: string): Words => ({ en, hi, kn });
export const HEADINGS: Record<keyof typeof SECTIONS | "changes", Words> = {
  overview: w("Overview", "सारांश", "ಅವಲೋಕನ"), objectives: w("Objectives", "उद्देश्य", "ಉದ್ದೇಶಗಳು"), scope: w("Scope", "काम का दायरा", "ಕೆಲಸದ ವ್ಯಾಪ್ತಿ"),
  deliverables: w("Deliverables", "सौंपी जाने वाली चीज़ें", "ಒಪ್ಪಿಸಬೇಕಾದವುಗಳು"), outOfScope: w("Out of scope", "दायरे से बाहर", "ವ್ಯಾಪ್ತಿಯ ಹೊರಗೆ"),
  functional: w("Functional requirements", "काम से जुड़ी ज़रूरतें", "ಕಾರ್ಯಗಳ ಅಗತ್ಯಗಳು"), quality: w("Non-functional requirements", "गुणवत्ता की ज़रूरतें", "ಗುಣಮಟ್ಟದ ಅಗತ್ಯಗಳು"),
  design: w("Design requirements", "डिज़ाइन की ज़रूरतें", "ವಿನ್ಯಾಸದ ಅಗತ್ಯಗಳು"), content: w("Content responsibilities", "सामग्री की ज़िम्मेदारी", "ವಿಷಯದ ಜವಾಬ್ದಾರಿ"),
  technical: w("Technical requirements", "तकनीकी ज़रूरतें", "ತಾಂತ್ರಿಕ ಅಗತ್ಯಗಳು"), constraints: w("Constraints", "सीमाएँ", "ಮಿತಿಗಳು"),
  budget: w("Budget", "बजट", "ಬಜೆಟ್"), deadline: w("Deadline", "समय सीमा", "ಗಡುವು"), approval: w("Approval", "मंज़ूरी", "ಅನುಮೋದನೆ"),
  assumptions: w("Assumptions", "हमारे अनुमान", "ನಮ್ಮ ಊಹೆಗಳು"), unresolved: w("Unresolved decisions", "बाकी फ़ैसले", "ಬಾಕಿ ನಿರ್ಧಾರಗಳು"),
  changes: w("Changes not approved yet", "बिना मंज़ूरी वाले बदलाव", "ಇನ್ನೂ ಅನುಮೋದಿಸದ ಬದಲಾವಣೆಗಳು"),
};
const OPEN = w(TO_BE_CONFIRMED, "पुष्टि बाकी है", "ಖಚಿತಪಡಿಸಬೇಕಿದೆ");

export type Line = { section: string; name: string; value: string; /** The client's words, never translated. */ source: string };
export type Translated = { lines: Line[]; /** Lines left as they were, because a term didn't survive. */ kept: number; machine: boolean };

/** The texts that need translating, in order. Our fixed phrases don't. */
export function textsOf(brief: Brief): string[] {
  return brief.sections.flatMap((s) => [...(s.text && s.text !== TO_BE_CONFIRMED ? [s.text] : []), ...s.lines.flatMap((l) => [l.name, l.value === TO_BE_CONFIRMED ? "" : l.value])]).filter(Boolean);
}

/** `done` maps an original text to its translation. Texts that are missing stay in the original. */
export function layOut(brief: Brief, to: Language, done: Map<string, string>): Translated {
  const say = (text: string) => (text === TO_BE_CONFIRMED ? OPEN[to] : (done.get(text) ?? text));
  const lines = brief.sections.flatMap((s): Line[] => {
    const section = HEADINGS[s.id]?.[to] ?? s.title;
    return [
      ...(s.text ? [{ section, name: "", value: say(s.text), source: "" }] : []),
      ...s.lines.map((l) => ({ section, name: l.name ? say(l.name) : "", value: say(l.value), source: l.source })),
    ];
  });
  const asked = textsOf(brief);
  return { lines, kept: asked.filter((t) => !done.has(t)).length, machine: done.size > 0 };
}

export const translatedText = (title: string, t: Translated): string =>
  [title, ...t.lines.flatMap((l, i) => [...(l.section !== t.lines[i - 1]?.section ? ["", l.section] : []), `${l.name ? `${l.name}: ` : "- "}${l.value}`])].join("\n");

/** Words that are easy to translate wrongly, or that mean more than one thing. */
const AMBIGUOUS: [RegExp, string][] = [
  [/(?<![\p{L}\p{M}])(?:कल|kal)(?![\p{L}\p{M}])/iu, "In Hindi this can mean yesterday or tomorrow."],
  [/(?<![\p{L}\p{M}])(?:परसों|parso|parson)(?![\p{L}\p{M}])/iu, "This can mean two days ago or in two days."],
  [/(?<![\p{L}\p{M}])(?:ek do|एक दो|ondu eradu|ಒಂದೆರಡು)(?![\p{L}\p{M}])/iu, "“One or two” is not an exact number."],
  [/(?<![\p{L}\p{M}])(?:thoda|थोड़ा|थोड़ा|ಸ್ವಲ್ಪ|swalpa)(?![\p{L}\p{M}])/iu, "“A little” doesn't say how much."],
  [/(?<![\p{L}\p{M}])(?:jaldi|जल्दी|ಬೇಗ|bega|turant|तुरंत)(?![\p{L}\p{M}])/iu, "“Soon” is not a date."],
  [/(?<![\p{L}\p{M}])(?:baad mein|बाद में|amele|ಆಮೇಲೆ|ನಂತರ)(?![\p{L}\p{M}])/iu, "“Later” doesn't say when, or whether it is part of this work."],
  [/(?<![\p{L}\p{M}])(?:accha|achha|acchi|अच्छा|अच्छी|chennagi|ಚೆನ್ನಾಗಿ)(?![\p{L}\p{M}])/iu, "“Good” or “nice” can't be tested. Ask for an example."],
  [/(?<![\p{L}\p{M}])(?:simple|सादा|साधारण|ಸರಳ)(?![\p{L}\p{M}])/iu, "“Simple” can mean few pages, a plain look or a low price."],
  [/(?<![\p{L}\p{M}])(?:shayad|शायद|bahusha|ಬಹುಶಃ)(?![\p{L}\p{M}])/iu, "“Maybe” means this isn't decided."],
];

export const findAmbiguity = (messages: { text: string }[]): { message: number; word: string; why: string }[] =>
  messages.flatMap((m, i) => AMBIGUOUS.flatMap(([p, why]) => {
    const found = p.exec(m.text);
    return found ? [{ message: i + 1, word: found[0], why }] : [];
  }));

/** Every quote must still be, character for character, in the message it names. */
export function checkQuotes(messages: { id: string; text: string }[], points: { field: string; quote: { messageId: string; text: string; start: number; end: number } | null }[]) {
  const quoted = points.filter((p) => p.quote);
  const wrong = quoted.filter((p) => messages.find((m) => m.id === p.quote!.messageId)?.text.slice(p.quote!.start, p.quote!.end) !== p.quote!.text).map((p) => p.field);
  return { total: quoted.length, wrong };
}
