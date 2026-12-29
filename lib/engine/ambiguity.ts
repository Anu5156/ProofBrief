import type { DecisionId } from "./checklist";
import { AMOUNT, FULL_DATE, whole } from "./lexicon";
import type { AskAbout } from "./phrases";

// Words that sound clear but leave a choice open. For each one: what it could mean,
// what to ask for, and what would settle it if the client already explained it.

type Term = {
  decision: DecisionId;
  words: string;
  /** Finishes the sentence “modern” … */
  could: string;
  /** What the client could give us to settle it. */
  clarify: string[];
  /** If this is in the same sentence, the client already explained the word. */
  settledBy?: RegExp;
  /** The same word with another meaning, such as "fast food". Tested from the start of the word. */
  notWhen?: RegExp;
  about: AskAbout | null;
};

const EXAMPLES = "Two examples they like, and one they don't";
const STYLE = { decision: "style" as const, about: "style" as const };
const QUALITY = { decision: "quality" as const, about: "measure" as const };

const TERMS: Term[] = [
  // Style
  { ...STYLE, words: "modern|contemporary|trendy|आधुनिक|मॉडर्न|ಆಧುನಿಕ", could: "could mean lots of white space, bold colours or moving parts", clarify: [EXAMPLES, "Colours and fonts to use or avoid"], notWhen: /^modern\s+(?:art|history|dance|language|day)/i },
  { ...STYLE, words: "simple|minimal(?:ist)?|clean|sarala|सिंपल|सरल|ಸರಳ(?:ವಾದ)?", could: "could mean few pages, few features or just a plain look", clarify: ["Which of the three they mean: pages, features or look", EXAMPLES], notWhen: /^(?:clean\s+(?:water|energy|room|air|india)|simple\s+(?:interest|question))/i },
  { ...STYLE, words: "professional|प्रोफेशनल", could: "could mean formal, expensive-looking or just well made", clarify: ["Who must be impressed by it", EXAMPLES], notWhen: /^professional\s+(?:photo\w*|course|services?|network\w*|tax|makeup|headshots?|training|development|team)/i },
  { ...STYLE, words: "attractive|beautiful|good[- ]looking|eye[- ]catching|catchy|stylish|sleek|elegant|classy|fancy|cool|nice|accha|achha|acchi|achhi|sundar|badhiya|chennagi(?:ruva)?|सुंदर|अच्छी|अच्छा|बढ़िया|आकर्षक|ಸುಂದರ(?:ವಾದ)?|ಚೆನ್ನಾಗಿ(?:ರುವ)?|ಆಕರ್ಷಕ", could: "is a matter of taste, so two people can picture different things", clarify: [EXAMPLES, "Colours, photos or a logo to match"], notWhen: /^(?:cool\s+(?:drinks?|room|storage)|nice\s+(?:to|day|meeting|talking)|beautiful\s+(?:day|city))/i },
  { ...STYLE, words: "playful|cartoon(?:ish|y)|fun (?:and [a-z]+ )?(?:look|style|design|feel|theme)", could: "could mean bright colours, drawings or a relaxed way of writing", clarify: [EXAMPLES, "Who it is for, and their age"] },
  { ...STYLE, words: "formal|corporate|serious (?:look|style|design|feel|theme)", could: "could mean plain colours, few pictures or strict wording", clarify: [EXAMPLES, "Who must take it seriously"], notWhen: /^(?:formal\s+(?:wear|clothes|clothing|shirts?|dress\w*|education)|corporate\s+(?:gifts?|events?|clients?|office|training))/i },
  { ...STYLE, words: "premium|luxur(?:y|ious)|high[- ]end", could: "could mean the look, the materials or the price", clarify: ["A brand with the feel they want", EXAMPLES], notWhen: /^premium\s+(?:plans?|members?\w*|users?|accounts?|subscri\w+)/i },

  // Quality
  { ...QUALITY, words: "user[- ]friendly|easy[- ]to[- ]use|easy to (?:understand|navigate)|intuitive|simple to use", could: "depends on who uses it and what they need to do", clarify: ["Who will use it, and on which device", "The one task that must be easy", "The most steps it may take"], settledBy: /\b(?:\d+|one|two|three|four|five)\s+(?:clicks?|taps?|steps?)\b|\b(?:large|big)\s+(?:text|buttons?)\b/i },
  { ...QUALITY, words: "(?:(?:very|super|really)\\s+)?fast|loads? (?:fast|quickly)|speedy|high performance", could: "could mean how quickly pages open or how soon the work is finished", clarify: ["How many seconds a page may take to open", "On which phones and connections"], settledBy: /\b\d+(?:\.\d+)?\s*(?:seconds?|secs?|ms)\b/i, notWhen: /^(?:(?:very|super|really)\s+)?fast\s+(?:food|track|charg\w+|turnaround|delivery)/i },
  { ...QUALITY, words: "(?:high|best|good|top|great)[- ]quality|quality work|top[- ]notch|world[- ]class", could: "has no agreed standard, so nobody can check it", clarify: ["What would make them reject the work", "An example of the standard they expect"], settledBy: /\b\d+\s?(?:dpi|px|mp)\b|\b(?:4k|1080p|720p|hd|vector|svg)\b/i },
  { ...QUALITY, words: "responsive", could: "could mean it fits every screen or that it reacts quickly", clarify: ["Which screens it must fit: phone, tablet, laptop", "The smallest or oldest phone to support"], settledBy: /\b(?:phones?|mobiles?|tablets?|desktops?|laptops?|all devices|screen sizes?|\d+\s?px)\b/i, notWhen: /^responsive\s+(?:team|support|person)/i },
  { ...QUALITY, words: "secure|security|safe and secure", could: "doesn't say what must be protected, or from whom", clarify: ["Which information must be protected", "Who may see it", "Any rule they must follow"], settledBy: /\b(?:https|ssl|two[- ]factor|2fa|otp|encrypt\w*|pci|passwords?)\b/i, notWhen: /^security\s+(?:guards?|cameras?|company|agency|services?|deposit)/i },
  { ...QUALITY, words: "scalable|able to scale|can grow|robust|reliable|smooth(?:ly)?", could: "needs a number before anyone can test it", clarify: ["How many people will use it now, and in a year", "The busiest day they expect"], settledBy: /\b\d[\d,]*\s*(?:k|lakhs?)?\s*(?:users?|visitors?|orders?|people|customers?|requests?|bookings?)\b/i, notWhen: /^smooth\s+(?:skin|jazz)/i },
  { ...QUALITY, words: "flexible|customi[sz]able|dynamic", could: "doesn't say what they want to be able to change", clarify: ["What they want to change themselves, and how often"], settledBy: /\b(?:change|edit|add|update|remove)\s+(?:the\s+|our\s+|my\s+)?[a-z]{3,}/i, notWhen: /^flexible\s+(?:hours?|timings?|working|payments?)/i },
  { ...QUALITY, words: "best possible|state[- ]of[- ]the[- ]art|cutting[- ]edge", could: "has no limit, so the work could go on for ever", clarify: ["What matters most to them: cost, speed or looks", "What would be good enough"] },
  { ...QUALITY, words: "future[- ](?:ready|proof)|long[- ]lasting", could: "doesn't say which future changes to prepare for", clarify: ["What they plan to add in the next year", "How long it must last without a rebuild"], settledBy: /\b(?:\d+|one|two|three|five)\s+years?\b/i },
  { ...QUALITY, words: "seo[- ]friendly|good seo|rank(?:s|ing)? (?:high|first|well|on google)", could: "could mean basic page titles or months of search work", clarify: ["Which words people should find them with", "Whether they expect continuing search work"] },

  // Scope
  { decision: "features", about: "list", words: "complete solution|full solution|end[- ]to[- ]end(?: solution)?|all[- ]in[- ]one(?: solution)?|full package|everything (?:we|i) need|fully functional|the usual (?:stuff|things|features)|all the basics|basic features|all (?:the )?(?:standard|normal|necessary|required) features", could: "doesn't say what is included", clarify: ["A list of what is included", "What they don't need"], settledBy: /\b(?:including|includes|with)\s+[^.!?\n]*(?:,| and )/i },
  { decision: "features", about: "list", words: "etc|and so on|and more|and stuff|something like that|vagairah|वगैरह|आदि|ಇತ್ಯಾದಿ|ಮುಂತಾದವು", could: "leaves the list open", clarify: ["The rest of the list"] },
  { decision: "quantities", about: "quantity", words: "(?:some|a few|few|several|many|multiple|various|lots of|a lot of|plenty of|a couple of|a number of|numerous|kuch|kai|कुछ|कई|ಕೆಲವು|ಹಲವು)\\s+(?:[\\p{L}\\p{M}-]+\\s+)?(?:products?|pages?|photos?|images?|items?|categories|users?|students?|members?|posts?|videos?|reels?|designs?|options?|features|screens?|languages|branches|courses?|dishes|logos?|banners?|articles?|emails?|forms?|people|customers|पेज|फोटो|प्रोडक्ट|ಪುಟಗಳು|ಫೋಟೋಗಳು)", could: "is not a number", clarify: ["The exact number, or the most they expect"], settledBy: /\d/ },

  // Time and money
  { decision: "deadline", about: null, words: "asap|as soon as possible|quickly|quick|soon|urgent(?:ly)?|immediately|fast turnaround|right away|at the earliest|no rush|whenever you can|flexible deadline|shortly|jaldi(?: se jaldi)?|jald|turant|bega|जल्दी(?: से जल्दी)?|जल्द|तुरंत|फौरन|ಬೇಗ(?:ನೆ)?|ಆದಷ್ಟು ಬೇಗ|ತಕ್ಷಣ|ಶೀಘ್ರ", could: "is not a date, so we can't confirm it", clarify: ["The date it must be ready", "What happens on that date, such as an opening"], settledBy: FULL_DATE, notWhen: /^(?:quick(?:ly)?\s+(?:question|call|repl\w+|note|links?|checkout|search|chat|response|view)|soon\s+page)/i },
  { decision: "budget", about: null, words: "affordable|cheap|low[- ]cost|low budget|tight budget|limited budget|(?:reasonable|good|fair) (?:price|cost|budget|rate)|budget is (?:reasonable|flexible|limited|low|tight)|not too expensive|sasta|saste|kam budget|kadime bele|सस्ता|सस्ती|सस्ते|कम बजट|कम दाम|ಕಡಿಮೆ ಬೆಲೆ|ಕಡಿಮೆ ಬಜೆಟ್", could: "is not an amount, so we can't confirm it", clarify: ["The most they can spend", "What to leave out if it costs more"], settledBy: AMOUNT, notWhen: /^affordable\s+(?:cakes?|clothes|housing|homes?|food)/i },
  { decision: "revisions", about: "endless", words: "unlimited (?:revisions?|changes|edits|corrections|rounds?)|as many (?:changes|revisions) as (?:needed|we want|i want)|until (?:i am|i'm|we are|we're) happy with the (?:design|look)", could: "has no end, so the project may never finish", clarify: ["How many rounds are included", "What a round is, and what extra rounds cost"], settledBy: /\b(?:for|within|until)\s+(?:the first\s+)?(?:\d+|one|two|three|a)\s+(?:days?|weeks?|months?)\b/i },
  { decision: "done", about: null, words: "until (?:i am|i'm|we are|we're) (?:happy|satisfied)(?! with the (?:design|look))|to (?:my|our) satisfaction|(?:when|once) (?:it|everything) (?:looks|feels|is) (?:good|right|nice|ready|perfect|ok|okay)|(?:when|once) (?:i|we) (?:like|love) it|works? (?:well|properly|perfectly|fine)|as expected", could: "depends on a feeling, so nobody can check when it is finished", clarify: ["What must work, step by step", "Who decides, and how many days they need"] },

  // Who does what
  { decision: "images", about: null, words: "(?:photos?|images?|pictures?) (?:will|can|should|to) be (?:given|provided|sent|arranged|shared|added)(?!\\s+by\\b)", could: "doesn't say who will do it", clarify: ["The person who provides the photos, and by when"] },
  { decision: "text", about: null, words: "(?:text|content|copy) (?:will|can|should|to) be (?:given|provided|sent|arranged|shared|added|written)(?!\\s+by\\b)", could: "doesn't say who will do it", clarify: ["The person who writes the text, and by when"] },
  { decision: "clientTasks", about: null, words: "some(?:one|body)(?: (?:from|on|in) (?:our|my|your|the) [a-z]+)? (?:will|can|should) [a-z]+(?: [a-z]+){0,3}|(?:you or (?:us|we|me)|either of us|one of us)(?: (?:will|can) [a-z]+(?: [a-z]+){0,2})?|we(?:['’]ll| will| can) (?:figure|sort|work) (?:it |that |this )?out|we can arrange (?:that|it|this)", could: "doesn't name one person", clarify: ["One name for this task", "When it will be done"] },
];
const COMPILED = TERMS.map((t) => ({ ...t, find: whole(t.words) }));

export type Vague = {
  term: Term;
  /** The client's word, as written. */
  word: string;
  start: number;
  end: number;
  /** The wording that explains it, if the client gave one. */
  settled: { start: number; end: number } | null;
};

/** "modern, like apple.com" or "simple: 3 pages". The example must be something you can look at. */
const EXAMPLE = /^(?:[\s,]+[\p{L}-]+){0,3}[\s,:(–-]+(?:like|such as|similar to|for example|e\.g\.|i\.e\.|meaning|which means|that means|as in|same as)\s+(?:(?:the|our|my|on|in|site|website|of)\s+){0,3}((?:https?:\/\/)?[\w-]+\.(?:com|in|org|net|co|io)\b\S*|\p{Lu}[\p{L}\d&'-]*(?:\s+\p{Lu}[\p{L}\d&'-]*)*|\d+[^,.;\n]{0,30}|#[0-9a-f]{3,6}\b)/u;

function sentenceAt(text: string, at: number): { start: number; end: number } {
  let start = 0;
  for (const m of text.matchAll(/[.!?](?=\s)|[\n;।]/g)) {
    if (m.index < at) start = m.index + 1;
    else return { start, end: m.index };
  }
  return { start, end: text.length };
}

function explained(text: string, t: Term, start: number, end: number): Vague["settled"] {
  const s = sentenceAt(text, start);
  const example = EXAMPLE.exec(text.slice(end, s.end));
  if (example) return { start, end: end + example[0].replace(/[\s,)]+$/, "").length };
  if (!t.settledBy) return null;
  const sentence = text.slice(s.start, s.end);
  const m = new RegExp(t.settledBy.source, t.settledBy.flags.replace("g", "")).exec(sentence);
  if (!m) return null;
  const at = s.start + m.index;
  return { start: Math.min(start, at), end: Math.max(end, at + m[0].trimEnd().length) };
}

/** "Modern Bakery" and "Royal Premium Store" are names, not wishes. */
const isName = (text: string, start: number, end: number) =>
  /^\p{Lu}\p{Ll}/u.test(text.slice(start, end)) && /^\s\p{Lu}\p{Ll}/u.test(text.slice(end));

/** Every vague word in a message, in order. Longer matches win, so "high quality" is one finding. */
export function findVague(text: string): Vague[] {
  const all = COMPILED.flatMap((t) =>
    [...text.matchAll(t.find)].flatMap((m) => {
      const [start, end] = [m.index, m.index + m[0].length];
      if (t.notWhen?.test(text.slice(start)) || isName(text, start, end)) return [];
      return [{ term: t, word: m[0], start, end, settled: explained(text, t, start, end) }];
    }),
  );
  return all
    .sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start)
    .reduce<Vague[]>((kept, v) => (kept.some((k) => v.start < k.end && k.start < v.end) ? kept : [...kept, v]), [])
    .sort((a, b) => a.start - b.start);
}

/** Says what is unclear, using the words around it. */
export function explain(text: string, v: Vague): string {
  const next = /^\s+([\p{L}\p{M}-]{3,})/u.exec(text.slice(v.end))?.[1];
  const small = /^(?:and|but|for|with|that|the|our|you|please|like|when|because|not|too|website that)$/i;
  const place = v.term.decision === "style" && next && !small.test(next) ? `In “${v.word} ${next}”, “${v.word}”` : `“${v.word}”`;
  return `${place} ${v.term.could}.`;
}
