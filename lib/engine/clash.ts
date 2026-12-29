import type { DecisionId } from "./checklist";
import { NEGATION, TAKE_OUT } from "./lexicon";
import { sameWord, words } from "./text";

// Can two statements both be true? Plain code decides, so the same words always give the same result.
// Returns why they can't, in words for the user, or null if they can.

export type Statement = { value: string; text: string };

const SMALL = new Set("a an the of in with is are be to for by and on at it its my our your we you i will should must please".split(" "));
const facts = (s: string) => words(s).filter((w) => !SMALL.has(w));
const same = (a: string[], b: string[]) => a.every((x) => b.some((y) => sameWord(x, y))) && b.every((x) => a.some((y) => sameWord(x, y)));

/** "50 products" and "80 products": one subject, two numbers. */
function otherNumber(a: string, b: string): boolean {
  const split = (s: string) => ({ names: facts(s).filter((w) => !/\d/.test(w)), numbers: facts(s).filter((w) => /\d/.test(w)) });
  const [x, y] = [split(a), split(b)];
  return x.names.length > 0 && x.numbers.length > 0 && y.numbers.length > 0 && same(x.names, y.names) && x.numbers.join() !== y.numbers.join();
}

/** Months count by their first three letters. A year that only one side gives is not a difference. */
function otherDate(a: string, b: string): boolean {
  const part = (s: string) => facts(s).map((w) => w.replace(/^(\p{L}{3})\p{L}*$/u, "$1"));
  const [x, y] = [part(a), part(b)];
  const years = [x, y].map((p) => p.find((w) => /^\d{4}$/.test(w)));
  if (years[0] && years[1] && years[0] !== years[1]) return true;
  const short = [x, y].map((p) => p.filter((w) => !/^\d{4}$/.test(w)));
  return !(short[0].every((w) => short[1].includes(w)) && short[1].every((w) => short[0].includes(w)));
}

const numbers = (s: string) => words(s).filter((w) => /\d/.test(w));

/** Only one tool from each group can carry the project. React with Next.js is one choice, so both are not listed. */
const ONE_OF: RegExp[][] = [
  [/wordpress/i, /shopify/i, /\bwix\b/i, /webflow/i, /squarespace/i],
  [/\breact\b(?! native)|next\.?js/i, /angular/i, /\bvue/i],
  [/flutter/i, /react native/i],
  [/mongodb/i, /mysql/i, /postgres/i, /firebase/i, /supabase/i],
];
const otherTool = (a: string, b: string) =>
  ONE_OF.some((group) => {
    const [x, y] = [group.findIndex((g) => g.test(a)), group.findIndex((g) => g.test(b))];
    return x >= 0 && y >= 0 && x !== y;
  });

/** Wishes that pull in opposite directions. */
const LOOKS: [RegExp, RegExp][] = [
  [/\bdark\b|black background/i, /\b(?:light|white|bright) (?:theme|background|mode|look|colou?rs?)\b/i],
  [/\bcolou?rful|(?:bright|bold|lots of|many) colou?rs/i, /black and white|\bminimal(?:ist)?\b|\bplain\b|only (?:one|two) colou?rs?/i],
  [/\b(?:playful|fun|funny|cartoon\w*|childlike)\b/i, /\b(?:formal|serious|corporate|professional)\b/i],
  [/(?:lots of|many|some|with|add) animations?|\banimated\b/i, /(?:no|without) animations?|\bstatic\b/i],
];
const FEATURES: [RegExp, RegExp][] = [
  [/pay(?:ments?)? online|online payments?|payment gateway|pay by (?:card|upi)/i, /(?:cash on delivery|cash) only|only cash|no online payments?|pay (?:in cash )?at the (?:shop|store|counter)/i],
  [/(?:instant|automatic) booking|book instantly/i, /(?:confirm|approve) (?:each|every|the) booking|booking requests?/i],
  [/(?:must|have to|need to) (?:log ?in|sign ?up|register)|members only|login required/i, /without (?:logging in|login|an account|signing up)|no login|guest checkout/i],
];
const opposite = (pairs: [RegExp, RegExp][], a: string, b: string) => pairs.some(([x, y]) => (x.test(a) && y.test(b) && !y.test(a)) || (y.test(a) && x.test(b) && !y.test(b)));

const mainColour = (s: string) => /\b(?:main|primary|brand) colou?rs?\s+(?:is|are|should be|must be|will be|:)?\s*(\p{L}+)/iu.exec(s)?.[1].toLowerCase();

const owner = (s: string) => (/\bbuilder\b/i.test(s) ? "builder" : /\bclient\b/i.test(s) ? "client" : null);

/** Who has the last word: "My partner will approve" and "approved by my partner". */
const approver = (s: string) => {
  const m = /^(?:(?:my|our)\s+)?(\p{L}+)\s+(?:will|must|has to|have to|needs? to)\s+(?:approve|sign off)|\bapproved\s+by\s+(?:(?:my|our)\s+)?(\p{L}+)/iu.exec(s.trim());
  const who = (m?.[1] ?? m?.[2])?.toLowerCase();
  return who === "me" ? "i" : who === "us" ? "we" : who;
};

const advance = (s: string) => /(\d{1,3})\s?%\s*(?:in\s+)?(?:advance|up ?front|before)/i.exec(s)?.[1];
const LATE = /\b(?:no advance|after (?:the )?(?:work|project|completion|delivery|launch|it is (?:done|finished|ready))|(?:only )?(?:at the end|on completion|on delivery|when (?:it is |the work is )?(?:done|finished)))\b/i;
const formats = (s: string) => new Set((s.match(/\b(?:png|pdf|svg|psd|jpe?g|ai|mp4)\b/gi) ?? []).map((x) => x.toLowerCase().replace("jpeg", "jpg")));

const isOff = (s: string) => NEGATION.test(s) || TAKE_OUT.test(s);

export function clash(id: DecisionId, a: Statement, b: Statement): string | null {
  const [x, y] = [a.value || a.text, b.value || b.text];
  switch (id) {
    case "budget":
      return numbers(x).length && numbers(y).length && numbers(x).join() !== numbers(y).join() ? "These are two different amounts." : null;
    case "deadline":
      return otherDate(x, y) ? "These are two different dates." : null;
    case "revisions":
      return numbers(x).length && numbers(y).length && numbers(x).join() !== numbers(y).join() ? "These are two different numbers of rounds." : null;
    case "pages":
      return otherNumber(x, y) ? "These are two different page counts." : null;
    case "quantities":
    case "quality":
      return otherNumber(x, y) ? "These are two different numbers for the same thing." : null;
    case "technology":
      return otherTool(x, y) ? "The project can be built with one of these, not both." : null;
    case "style": {
      const [p, q] = [mainColour(a.text), mainColour(b.text)];
      if (p && q && p !== q) return "There can be only one main colour.";
      return opposite(LOOKS, a.text, b.text) ? "These two looks work against each other." : null;
    }
    case "features":
      return opposite(FEATURES, a.text, b.text) ? "The feature can't work in both ways." : null;
    case "images":
    case "text":
    case "clientTasks":
    case "builderTasks": {
      const [p, q] = [owner(x), owner(y)];
      const task = (s: string) => facts(s).filter((w) => !/^(?:client|builder|provides?|writes?|sends?)$/.test(w));
      return p && q && p !== q && (id === "images" || id === "text" || same(task(x), task(y))) ? "One says the client does this, and the other says you do." : null;
    }
    case "payment": {
      const [p, q] = [advance(x), advance(y)];
      if (p && q && p !== q) return "The advance is different.";
      return (p && !q && LATE.test(y) && !/\brest\b|\bremaining\b/i.test(y)) || (q && !p && LATE.test(x) && !/\brest\b|\bremaining\b/i.test(x)) ? "One asks for an advance, and the other pays only at the end." : null;
    }
    case "delivery": {
      const [p, q] = [formats(x), formats(y)];
      const only = /\bonly\b/i.test(x) || /\bonly\b/i.test(y);
      if (only && p.size && q.size && ([...p].some((f) => !q.has(f)) || [...q].some((f) => !p.has(f)))) return "One allows only certain file formats, and the other names more.";
      return same(facts(x).filter((w) => !NO.has(w)), facts(y).filter((w) => !NO.has(w))) && isOff(x) !== isOff(y) ? "One says yes, and the other says no." : null;
    }
    case "approval": {
      const [p, q] = [approver(x), approver(y)];
      return p && q && p !== q && !(["i", "we"].includes(p) && ["i", "we"].includes(q)) ? "Two different people have the last word." : null;
    }
    case "hosting":
      return isOff(x) !== isOff(y) && facts(x).some((w) => /domain|hosting/.test(w) && facts(y).includes(w)) ? "One says they have it, and the other says they don't." : null;
    default:
      return null;
  }
}
const NO = new Set(["no", "not", "don't", "do", "without", "need"]);
