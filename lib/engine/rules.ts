import { explain, findVague } from "./ambiguity";
import type { DecisionId } from "./checklist";
import { AMOUNT, FULL_DATE, LOOSE_DATE, MONEY_TALK, NEGATION, TAKE_OUT, WAY } from "./lexicon";
import { askIn, ASK_ABOUT, type AskAbout } from "./phrases";
import { clauseAround, sentenceCase } from "./text";
import type { Candidate, Context } from "./types";

// Plain patterns that work without AI. They fill gaps when the AI misses
// something obvious, and they keep the product useful when the AI is down.
// Hindi and Kannada values repeat the client's own words, so nothing is translated.

type Found = Omit<Candidate, "message" | "question"> & { about?: [AskAbout, string] };

/** Where the client's words say that this is not wanted: "I don't need a blog", "drop the blog", "the blog is not needed". */
function unwanted(r: string, start: number, end: number): { start: number; end: number } | null {
  const before = clauseAround(r, start, end);
  const from = r.lastIndexOf(before, start);
  const lead = before.slice(0, Math.max(0, start - from));
  const no = NEGATION.exec(lead) ?? TAKE_OUT.exec(lead);
  // "Don't forget the contact form" and "no problem, add a blog" want it.
  if (no && !/\b(?:forget|miss|skip|drop|remove)\b/i.test(NEGATION.test(lead) ? lead.slice(no.index) : "") && !/^no (?:problem|issue|worries)/i.test(lead.slice(no.index))) return { start: from + no.index, end };
  const after = /^(?:\s+page)?\s+(?:(?:is|are)\s+(?:not|no longer)|isn['’]?t|aren['’]?t)\s+(?:needed|required|necessary)/i.exec(r.slice(end));
  return after ? { start, end: end + after[0].length } : null;
}

const make = (id: DecisionId, quote: string, rest: Partial<Found>): Found => ({
  decision: id,
  field: "",
  value: "",
  quote,
  clear: true,
  reason: "The client says this in the message.",
  deliverables: [],
  ...rest,
});

const KIND = "(?:web ?)?site|web ?app|mobile app|android app|app|online store|online shop|landing page|portfolio|logo|poster|flyer|brochure|dashboard|web ?page";
const PAGE = "home|about(?: us)?|menu|contact(?: us)?|services?|gallery|blog|products?|pricing|faq|team|testimonials|portfolio|shop|booking|events?|careers";
const STOP_AFTER = /^(asap|soon|quickly|and|or|with|that|which|who|to|in|on|by|but|so|it|we|i|please|is|are|has|have|for|urgently|today|where|because|the|a)$/i;

/** Things that sound like one feature but hide a choice. */
const CHOICES: [RegExp, string, AskAbout][] = [
  [/\b(order|buy|purchase|shop)/i, "This could mean online payment or a simple enquiry.", "order"],
  [/\b(pay|payment)/i, "The request doesn't say which ways to pay.", "pay"],
  [/\b(book|reserv|appointment)/i, "This could mean instant booking or a request that someone confirms.", "book"],
  [/\b(login|log in|sign up|account|register)/i, "The request doesn't say who gets an account or what they can do.", "account"],
];
/** "by card and UPI", right after "pay online". It answers the question about ways to pay. */
const WAYS = new RegExp(`^\\s+(?:by|with|using|via|through)\\s+(?:${WAY})\\b(?:\\s*(?:,|and|or|&|/)\\s*(?:${WAY})\\b)*`, "i");
const ways = (r: string, end: number, c: (typeof CHOICES)[number] | undefined): string => (c?.[2] === "pay" ? (WAYS.exec(r.slice(end))?.[0] ?? "") : "");
/** What is still open in the name of a feature, for wording that the user types. Empty if the words settle it. */
export function openChoice(text: string): string {
  const c = CHOICES.find(([p]) => p.test(text));
  if (!c) return "";
  const settled = { order: new RegExp(`\\b(?:${WAY})\\b|enquir|inquir|confirm`, "i"), pay: new RegExp(`\\b(?:${WAY})\\b`, "i"), book: /instant|at once|right away|automatic|confirm|request/i, account: /customer|client|admin|staff|owner|member|student|visitor|everyone/i }[c[2] as "order" | "pay" | "book" | "account"];
  return settled?.test(text) ? "" : c[1];
}
const choice = (text: string) => CHOICES.find(([p]) => p.test(text));

function project(r: string): Found[] {
  // Skip "we will send the logo", which is something the client gives, not the project.
  const m = new RegExp(`(?<!\\b(?:send|provide|give|share|supply)\\s+(?:you\\s+)?(?:(?:the|our|my|a)\\s+)?)\\b(${KIND})\\b(?:\\s+for\\s+(my|our|a|an|the)?\\s*((?:[\\p{L}'’&-]+\\s?){1,4}))?`, "iu").exec(r);
  if (!m) return [];
  const names: string[] = [];
  for (const w of (m[3] ?? "").trim().split(/\s+/)) {
    if (!w || STOP_AFTER.test(w) || names.length === 3) break;
    names.push(w);
  }
  if (!names.length) return [make("project", m[1], { value: sentenceCase(m[1]) })];
  const quote = r.slice(m.index, r.indexOf(names.at(-1)!, m.index + m[1].length) + names.at(-1)!.length);
  const owner = /my|our/i.test(m[2] ?? "") ? "the client's " : m[2] ? `${m[2].toLowerCase()} ` : "";
  return [make("project", quote, { value: `${sentenceCase(m[1])} for ${owner}${names.join(" ")}` })];
}

function pages(r: string): Found[] {
  const out: Found[] = [];
  // "a home page and a contact form" names one page. "Contact" there belongs to the form.
  const item = `(?:(?:an?|the)\\s+)?(?:${PAGE})(?:\\s+page\\b|(?=\\s*(?:[,.;!?&\\n]|and\\b|pages?\\b|$)))`;
  const list = new RegExp(`\\b${item}(?:\\s*(?:,\\s*and|,|and|&)\\s*${item})*(?:\\s+pages?)?\\b`, "gi");
  for (const [quote] of r.matchAll(list)) {
    if (!/\bpages?\b/i.test(quote)) continue;
    const at = r.indexOf(quote);
    const no = unwanted(r, at, at + quote.length);
    if (no) {
      const one = sentenceCase(quote.replace(/^(?:an?|the)\s+/i, ""));
      out.push(make("pages", r.slice(no.start, no.end), { field: one, value: `No ${one.toLowerCase()}` }));
      continue;
    }
    const names = [...quote.matchAll(new RegExp(`\\b(${PAGE})\\b`, "gi"))].map((m) => m[1].toLowerCase());
    const text = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
    out.push(make("pages", quote, {
      value: sentenceCase(`${text} ${names.length > 1 ? "pages" : "page"}`),
      deliverables: names.map((n) => `${sentenceCase(n)} page`),
    }));
    break;
  }
  const count = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)[ -]pages?\b/i.exec(r);
  if (count) out.push(make("pages", count[0], { field: "Number of pages", value: sentenceCase(count[0].replace(/^(?!1\b|one\b)(.*?)[ -]page$/i, "$1 pages")) }));
  return out;
}

function supplies(r: string): Found[] {
  const noun = "photos?|images?|pictures?|logo|text|content|copy|videos?";
  const p = new RegExp(`\\b(?:i|we)(?:['’]ll| will| can)\\s+(?:send|provide|give|share|supply|write)\\s+(?:you\\s+)?(?:(?:the|all|our|my)\\s+){0,2}(?:${noun})(?:(?:\\s*,\\s*and|\\s*,|\\s+and)\\s+(?:(?:the|our|my)\\s+)?(?:${noun}))*|\\b(?:${noun})(?:\\s+and\\s+(?:${noun}))?\\s+will be (?:given|provided|sent|supplied) by (?:us|me)\\b`, "gi");
  // "You should arrange the photos" gives the task to the builder.
  const you = new RegExp(`\\b(?:you(?:['’]ll| will| should| must| can| need to| have to)|please)\\s+(?:take|arrange|find|provide|write|make|get|create)\\s+(?:(?:the|all|our|some)\\s+){0,2}(${noun})\\b`, "gi");
  const builder = [...r.matchAll(you)].flatMap((m) => {
    const id = /photo|image|picture/i.test(m[1]) ? "images" : /text|content|copy/i.test(m[1]) ? "text" : null;
    return id ? [make(id, m[0], { value: `Builder provides the ${m[1].toLowerCase()}` })] : [];
  });
  return [...builder, ...[...r.matchAll(p)].flatMap(([quote]) =>
    [...quote.matchAll(new RegExp(`\\b(${noun})\\b`, "gi"))].flatMap(([n]) => {
      const id = /photo|image|picture/i.test(n) ? "images" : /text|content|copy/i.test(n) ? "text" : "clientTasks";
      return [make(id, quote, { field: id === "clientTasks" ? sentenceCase(n) : "", value: `Client provides the ${n.toLowerCase()}` })];
    }),
  )];
}

/** Money that is not the whole budget. */
const PART = /\b(?:advance|deposit|instal\w+|per|each|monthly|month|extra|shipping|delivery charge|\d+\s?%)/i;

function budget(r: string): Found[] {
  const all = [...r.matchAll(new RegExp(`(?:(?:up to|at most|maximum|max|at least|minimum)\\s+)?(?:${AMOUNT.source})`, "giu"))];
  return all.flatMap((m, i) => {
    const clause = clauseAround(r, m.index, m.index + m[0].length);
    // A second amount counts only if the client calls it the budget too.
    if (!MONEY_TALK.test(clause) || (i > 0 && (PART.test(clause) || !/\bbudget\b|\btotal\b|\bspend\b|बजट|ಬಜೆಟ್/i.test(clause)))) return [];
    const lead = /(?:\b(?:(?:my|our|the)\s+)?budget(?:\s+(?:is|of|:|hai))?|बजट|ಬಜೆಟ್)\s*$/i.exec(r.slice(0, m.index))?.[0] ?? "";
    return [make("budget", (lead + m[0]).trim(), { value: sentenceCase(m[0].trim().replace(/,$/, "")) })];
  });
}

const DUE = /\b(?:deadline|launch|live|ready|finish(?:ed)?|due|complete[d]?|deliver(?:ed)?|need (?:it|this)|by|before)\b/i;
/** Dates about something else: "I am away on 5 March". */
const OTHER_DATE = /\b(?:away|holiday|on leave|travel\w*|meet(?:ing)?|call|wedding|birthday|draft|first version|photos?|content|text|started?|founded|since|open(?:ed|ing)?)\b/i;

function deadline(r: string): Found[] {
  const full = [...r.matchAll(new RegExp(FULL_DATE.source, "giu"))].filter((m, i) => {
    const clause = clauseAround(r, m.index, m.index + m[0].length);
    return OTHER_DATE.test(clause) ? /\b(?:deadline|launch|live|ready|finish|due)\b/i.test(clause) && !/\b(?:draft|first version|photos?|content|text)\b/i.test(clause) : i === 0 || DUE.test(clause);
  });
  if (full.length) return full.map((m) => make("deadline", m[0], { value: sentenceCase(m[0]) }));
  const loose = LOOSE_DATE.exec(r);
  return loose
    ? [make("deadline", loose[0], { clear: false, reason: `“${loose[0]}” is not a full date.`, about: ["date", loose[0]] })]
    : [];
}

function features(r: string): Found[] {
  const out: Found[] = [];
  const who = /\b(?:people|customers|users|visitors|clients|guests|students|members|they)\s+(?:should|must|can|could|will|need to)\s+(?:be able to\s+)?((?:(?!(?:and|but|so|then|from|on|with)\b)[\p{L}-]+)(?:\s+(?!(?:and|but|so|then|from|on|with|online|asap|when|if|by)\b)[\p{L}-]+){0,3}(?:\s+online\b)?)/giu;
  for (const m of r.matchAll(who)) {
    const c = choice(m[1]);
    const how = ways(r, m.index + m[0].length, c);
    const title = /^pay (?:at|in|by|cash)\b/i.test(m[1]) ? "How customers pay" : sentenceCase(m[1]);
    if (how) {
      out.push(make("features", m[0] + how, { field: title, value: sentenceCase(m[1] + how), about: ["pay", ""] }));
      continue;
    }
    out.push(make("features", m[0], c
      ? { field: title, clear: false, reason: c[1], about: [c[2], ""] }
      : { field: title, value: sentenceCase(m[1]), about: ["feature", m[1]] }));
  }
  for (const m of r.matchAll(/\b(?:(?:only\s+)?cash on delivery only|only cash(?: on delivery)?|cash only|cash on delivery)\b/gi)) {
    out.push(make("features", m[0], { field: "Cash payment", value: sentenceCase(m[0]), about: ["pay", ""] }));
  }
  const known = /\b(contact form|whatsapp (?:button|link|chat)|newsletter|photo gallery|search bar|admin (?:panel|dashboard)|live chat|login|online (?:payments?|booking|ordering)|payment gateway|pay online|shopping cart|blog)\b/gi;
  for (const m of r.matchAll(known)) {
    const name = m[0];
    // "I don't need a blog" is a clear decision too, so record it as one.
    const no = unwanted(r, m.index, m.index + name.length);
    if (no) {
      out.push(make("features", r.slice(no.start, no.end), { field: sentenceCase(name), value: `No ${name.toLowerCase()}`, about: ["feature", name] }));
      continue;
    }
    // Said twice in one message. Take the whole phrase, or the quote would point to the first place.
    const said = r.indexOf(name) < m.index ? clauseAround(r, m.index, m.index + name.length).trim() : name;
    const quote = said.length <= 90 ? said : name;
    const c = choice(name);
    const how = ways(r, m.index + name.length, c);
    if (how) {
      out.push(make("features", name + how, { field: sentenceCase(name), value: sentenceCase(name + how), about: ["pay", ""] }));
      continue;
    }
    out.push(make("features", quote, c
      ? { field: sentenceCase(name), clear: false, reason: c[1], about: [c[2], ""] }
      : { field: sentenceCase(name), value: sentenceCase(name), about: ["feature", name] }));
  }
  return out;
}

/** "We are on Wix now" and "instead of Wix" name the old tool, not the wish. */
const OLD_TOOL = /\b(?:from|currently(?: on)?|existing|old|instead of|(?:is|are) on|leave|leaving|not|don['’]?t (?:want|use|like))\s+(?:(?:a|an|the|our|using|to use)\s+)?$/i;

/** Tool names that are also ordinary words. "I react quickly" is not about React. */
const ORDINARY = new Set(["react", "swift", "stripe", "zoom", "tally", "illustrator"]);

/** Everything else a client may ask for. One line per kind of requirement. */
const PATTERNS: { id: DecisionId; find: RegExp; value?: (m: RegExpExecArray) => string; field?: (m: RegExpExecArray) => string }[] = [
  { id: "objective", find: /\b(?:(?:our|my|the)\s+(?:main\s+)?(?:goal|aim|purpose|objective)\s+is\s+(?:to\s+)?)([^.,;\n]{4,80})/gi, value: (m) => m[1] },
  { id: "objective", find: /\bto\s+((?:get more|increase|attract|grow|reach|promote|improve|reduce|boost|sell more|bring in)\s+[^.,;\n]{3,60})/gi, value: (m) => m[1] },
  { id: "deliverables", find: /\b(business cards?|visiting cards?|letterheads?|social media kit|brand guidelines?|style guide|user manual|menu cards?|envelopes?)\b/gi, field: (m) => m[0] },
  { id: "quantities", find: /\b(?:(?:at least|up to|maximum|minimum)\s+)?(?:\d[\d,]*|two|three|four|five|six|seven|eight|nine|ten)\+?\s+(products?|items?|categories|users?|students?|members?|posts?|reels?|languages?|branches|rooms?|employees|staff|articles?|designs?|options|concepts|versions|copies|locations|courses|dishes)\b/gi, field: (m) => m[1] },
  { id: "quality", find: /\b(mobile[- ]friendly|work(?:s|ing)?\s+(?:well\s+)?(?:on|in)\s+(?:mobiles?|phones?|all devices|tablets|every phone|older phones)|works?\s+offline|load(?:s|ing)?\s+(?:in|within|under)\s+\d+\s+seconds?|(?:available\s+)?in\s+(?:english|hindi|kannada|tamil|telugu|marathi)(?:\s*(?:,|and|&)\s*(?:english|hindi|kannada|tamil|telugu|marathi))+|screen readers?|wcag(?:\s+[\d.]+)?(?:\s+a{1,3})?)\b/gi, field: (m) => m[0] },
  { id: "technology", find: /\b(wordpress|shopify|wix|webflow|squarespace|react native|react|next\.?js|angular|vue(?:\.?js)?|flutter|kotlin|swift|node\.?js|python|django|laravel|php|html|tailwind|firebase|supabase|mongodb|mysql|postgres(?:ql)?|figma|canva|photoshop|illustrator)\b/gi, field: (m) => m[0] },
  { id: "integrations", find: /\b(razorpay|stripe|paypal|paytm|phonepe|google pay|google maps?|google analytics|google calendar|google sheets?|instagram feed|whatsapp (?:business|api)|mailchimp|zoho(?: crm)?|tally|salesforce|hubspot|shiprocket|zoom)\b/gi, field: (m) => m[0] },
  { id: "style", find: /\b(?:(?:a|an)\s+)?(?:dark|light|white|black) (?:theme|background|mode)\b|\bblack and white\b|\b(?:main|primary|brand) colou?rs?\s+(?:is|are|should be|must be|will be)\s+\p{L}+|\b(?:lots of|no|without) (?:colou?rs|animations?)\b|\bcolou?rful\b/giu },
  { id: "hosting", find: /\b(?:we|i)\s+(?:don['’]?t|do not)\s+have\s+(?:(?:a|any)\s+)?(?:domain(?:\s+name)?|hosting)\b/gi, value: (m) => `No ${/domain|hosting/i.exec(m[0])![0].toLowerCase()}` },
  { id: "hosting", find: /\b(?:we|i)\s+(?:already\s+)?(?:have|own|bought)\s+(?:(?:a|the|our)\s+)?(?:domain(?:\s+name)?|hosting)(?:\s+and\s+(?:domain|hosting))?\b|\bhost(?:ed)?\s+(?:it\s+)?on\s+(?:aws|vercel|hostinger|godaddy|azure|google cloud|our (?:own )?server)\b/gi },
  { id: "testing", find: /\b(?:must be |should be |to be |please )?test(?:ed)?\s+(?:it\s+)?(?:on|with|by|in|for)\s+[^.,;\n]{3,50}/gi },
  { id: "builderTasks", find: /\byou(?:['’]ll| will| should| must| need to| have to)\s+((?!be\b)[^.,;\n]{4,70})/gi, value: (m) => `Builder to ${m[1]}`, field: () => "Builder's part" },
  { id: "payment", find: /\b(?:full payment|pay(?:ment)?(?: in full)?)\s+(?:only\s+)?(?:after|on|at)\s+(?:the\s+)?(?:completion|delivery|launch|end|work is done)\b|\bno advance\b/gi },
  { id: "payment", find: /\b\d{1,3}\s?%\s*(?:in\s+)?(?:advance|upfront|up front|before|after|on completion|on delivery)(?:\s+(?:and\s+)?(?:the\s+)?[^.;\n]{0,45})?/gi },
  { id: "payment", find: /\b(?:we(?:['’]ll| will)|i(?:['’]ll| will))\s+pay\s+((?:after|in|on|every|monthly|half|full)\b[^.,;\n]{2,45})/gi, value: (m) => `Client will pay ${m[1]}` },
  { id: "constraints", find: /\b(?:must|has to|have to|needs? to|should)\s+(?:follow|comply with|respect|obey|match|keep)\s+(?:to\s+)?[^.,;\n]{4,60}/gi },
  { id: "revisions", find: /\b(?:(?:up to|at least|maximum)\s+)?(?:\d+|one|two|three|four|five)\s+(?:rounds?\s+of\s+)?(?:free\s+)?(?:revisions?|changes|corrections|edits|review rounds?)\b/gi },
  { id: "done", find: /\b(?:finished|done|complete)\s+(?:only\s+)?(?:when|once)\s+([^.;\n]{5,90})/gi },
  { id: "approval", find: /\b(?:(?:my|our)\s+[a-z]+|i|we)\s+(?:will|must|has to|have to|need to|needs to)\s+(?:approve|sign off)(?:\s+[^.,;\n]{2,40})?|\b(?!(?:the|an?|it|this|that|they|he|she|who|you|admins?|staff|users?|customers?|members?|managers?|moderators?|and)\b)(?:(?:my|our)\s+)?[a-z]+(?:\s+(?:and|&)\s+(?:(?:my|our)\s+)?[a-z]+)?\s+(?:will|must|has to|have to|needs? to)\s+(?:approve|sign off(?:\s+on)?)\s+(?:it\b|(?:the|every|each)\s+(?:final\s+)?(?:work|design|website|site|app|logo|video|text|version)\b)|\bapproved\s+by\s+[^.,;\n]{2,40}/gi },
  { id: "delivery", find: /\b(?:send|deliver|give|share|hand over)\s+(?:us\s+|me\s+)?(?:(?:the|all|full)\s+)*(?:source code|source files?|files?|code|artwork)\b[^.,;\n]{0,40}|\bin\s+(?:png|pdf|svg|psd|jpe?g|ai|mp4)(?:\s*(?:,|and|&)\s*(?:png|pdf|svg|psd|jpe?g|ai|mp4))*(?:\s+formats?)?\b/gi },
];

function others(r: string): Found[] {
  return PATTERNS.flatMap(({ id, find, value, field }) =>
    [...r.matchAll(find)].filter((m) => !ORDINARY.has(m[0]) && !(id === "technology" && OLD_TOOL.test(r.slice(0, m.index)))).map((m) =>
      make(id, m[0].trim(), {
        field: sentenceCase(field?.(m) ?? ""),
        value: sentenceCase((value?.(m) ?? m[0]).trim()),
        deliverables: id === "deliverables" ? [sentenceCase(m[0])] : [],
      }),
    ),
  );
}

/** Vague words, and the ones the client explained, such as "modern, like apple.com". */
export function vagueWords(r: string): Found[] {
  return findVague(r).map((v) => {
    const { decision, about } = v.term;
    if (v.settled) {
      const quote = r.slice(v.settled.start, v.settled.end);
      return make(decision, quote, { field: decision === "quality" ? sentenceCase(v.word) : "", value: sentenceCase(quote), reason: "The client explains what they mean." });
    }
    const field = decision === "features" ? "Full list" : decision === "quality" || decision === "quantities" ? sentenceCase(v.word) : "";
    return make(decision, v.word, { field, clear: false, reason: explain(r, v), ...(about ? { about: [about, v.word] } : {}) });
  });
}

/** Hindi and Kannada, in their own scripts and typed in English letters. */
function indic(r: string): Found[] {
  const out: Found[] = [];
  const asWritten = (id: DecisionId, m: RegExpExecArray | null) => {
    if (m) out.push(make(id, m[0], { value: m[0].trim() }));
  };
  asWritten("project", /[\p{Script=Devanagari}]+ के लिए (?:एक )?(?:[\p{Script=Devanagari}]+ )?(?:वेबसाइट|ऐप|एप|लोगो|पोस्टर|वीडियो)/u.exec(r));
  asWritten("project", /[\p{Script=Kannada}]+(?:ಗೆ|ಕ್ಕೆ|ಗಾಗಿ) (?:ಒಂದು )?(?:[\p{Script=Kannada}]+ )?(?:ವೆಬ್\u200c?ಸೈಟ್|ಆ್ಯಪ್|ಆಪ್|ಲೋಗೋ|ಪೋಸ್ಟರ್|ವಿಡಿಯೋ)/u.exec(r));
  asWritten("project", /\b[a-z]+ (?:ke liye|ge|gagi) (?:ek |ondu )?(?:[a-z]+ )?(?:website|app|logo|poster|video)\b/i.exec(r));
  asWritten("images", /(?:फ़|फ\u093c|फ)ोटो[ज़ज]?\s(?:[\p{Script=Devanagari}]+\s){0,3}(?:भेज|दूं|दूँ|देंगे|दे)[\p{Script=Devanagari}]*(?:\s(?:दूंगा|दूंगी|दूँगा|दूँगी|देंगे))?/u.exec(r));
  asWritten("images", /ಫೋಟೋ[\p{Script=Kannada}]*\s(?:[\p{Script=Kannada}]+\s){0,3}(?:ಕಳುಹಿಸ|ಕೊಡ)[\p{Script=Kannada}]*/u.exec(r));
  asWritten("images", /\bphotos?\s(?:[a-z]+\s){0,2}(?:bhej (?:dunga|dungi|denge)|dunga|dungi|denge|kalisuttene|kaluhisuttene|kodtini|kodutteve)\b/i.exec(r));
  out.push(...indicWords(r));
  return out;
}

/** Common requirements in Hindi and Kannada. The value is the client's own words, never a translation. */
const INDIC: [DecisionId, string, RegExp][] = [
  ["features", "Contact form", /संपर्क (?:फ़ॉर्म|फ़ॉर्म|फॉर्म)|कॉन्टैक्ट (?:फ़ॉर्म|फ़ॉर्म|फॉर्म)|ಸಂಪರ್ಕ (?:ಫಾರ್ಮ್|ನಮೂನೆ)/u],
  ["features", "Online payment", /ऑनलाइन (?:पेमेंट|भुगतान)|ಆನ್\u200c?ಲೈನ್ (?:ಪಾವತಿ|ಪೇಮೆಂಟ್)|online (?:payment|pay) (?:chahiye|beku)/iu],
  ["features", "Photo gallery", /(?:फ़ोटो|फ़ोटो|फोटो) (?:गैलरी|गेलरी)|ಫೋಟೋ ಗ್ಯಾಲರಿ/u],
  ["features", "Login", /लॉग ?इन|ಲಾಗಿನ್/u],
  ["pages", "Home page", /होम ?पेज|ಮುಖಪುಟ|ಹೋಮ್ ಪೇಜ್/u],
  ["pages", "Menu page", /मेन्यू (?:पेज|पन्ना)|ಮೆನು (?:ಪುಟ|ಪೇಜ್)/u],
  ["pages", "Contact page", /संपर्क (?:पेज|पन्ना)|ಸಂಪರ್ಕ ಪುಟ/u],
  ["text", "Text and content", /(?:टेक्स्ट|लिखा हुआ|कंटेंट)[^।,.\n]{0,25}(?:भेज|दूंगा|दूँगा|देंगे|दूंगी)[\p{Script=Devanagari}]*|(?:ವಿಷಯ|ಪಠ್ಯ|ಟೆಕ್ಸ್ಟ್)[^,.\n]{0,25}(?:ಕಳುಹಿಸ|ಕೊಡ)[\p{Script=Kannada}]*|\b(?:text|content) (?:[a-z]+ )?(?:bhej (?:dunga|dungi|denge)|dunga|denge|kalisuttene|kodtini)\b/iu],
  ["revisions", "Revision rounds", /(?:\d+|एक|दो|तीन) (?:बार )?(?:बदलाव|सुधार)|(?:\d+|ಒಂದು|ಎರಡು|ಮೂರು) (?:ಬಾರಿ )?ಬದಲಾವಣೆ(?:ಗಳು)?/u],
  ["deadline", "", /\b\d{1,2} tarikh (?:tak|se pehle)|(?:\d{1,2}|[०-९]{1,2}) तारीख (?:तक|से पहले)|(?:\d{1,2}|[೦-೯]{1,2}) ತಾರೀ(?:ಖ|ಕ)ಿನ(?:ೊಳಗೆ| ಒಳಗೆ)/iu],
];

function indicWords(r: string): Found[] {
  return INDIC.flatMap(([id, field, find]) => {
    const m = find.exec(r);
    if (!m) return [];
    // "नहीं चाहिए" and "ಬೇಡ" belong to the same words, so the quote keeps them.
    const clause = clauseAround(r, m.index, m.index + m[0].length).trim();
    const no = NEGATION.test(clause) && clause.length <= 90;
    const quote = no ? clause : m[0];
    // A day of the month without a month is not a full date.
    if (id === "deadline") return [make(id, quote, { clear: false, reason: `“${quote}” doesn't say which month.`, about: ["date", quote] })];
    return [make(id, quote, { field, value: quote.trim() })];
  });
}

export function ruleCandidates(texts: string[], ctx: Context): Candidate[] {
  return texts.flatMap((r, message) =>
    [...indic(r), ...project(r), ...pages(r), ...features(r), ...supplies(r), ...budget(r), ...deadline(r), ...others(r), ...vagueWords(r)].map(
      ({ about, ...found }) => ({
        ...found,
        message,
        question: about ? ASK_ABOUT[about[0]][ctx.language](about[1]) : askIn(found.decision, ctx),
      }),
    ),
  );
}
