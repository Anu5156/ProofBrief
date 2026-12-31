import type { Analysis, Point, TrailStep } from "../schema";
import { explain, findVague, type Vague } from "./ambiguity";
import { clash } from "./clash";
import { askedFor, decision, DECISION_IDS } from "./checklist";
import { AMOUNT, CHANGE, FULL_DATE, HEDGE, LIMIT, NEGATION, TAKE_OUT } from "./lexicon";
import { askIn, ASK_ABOUT } from "./phrases";
import { openChoice } from "./rules";
import { splitCompound } from "./split";
import { clauseAround, findQuote, sameWord, sentenceAround, sentenceCase, words } from "./text";
import type { Candidate, Context } from "./types";

// The evidence checks. No quote, no confirmation.
// Four checks, all plain code, so the same input always gives the same result.
//   1. Is the quote really in a message?
//   2. Does the quote support the detail?
//   3. Is the wording definite, and do the messages agree?
//   4. Is any checklist decision left out?

/** Words our own summaries use. They carry no new facts. */
const NEUTRAL = new Set(
  "a an the of for to and or in on with by is are be will it its their this that as at from no not client builder customer customers visitor visitors user users people provide provides supply supplies send sends need needs want wants can page pages new के का की को है में और एक लिए ಒಂದು ಮತ್ತು".split(" "),
);

type Quote = { text: string; start: number; end: number };

export function unsupportedWord(value: string, quote: string): string | null {
  const said = words(quote);
  return words(value).find((w) => !NEUTRAL.has(w) && !said.some((s) => sameWord(w, s))) ?? null;
}

const PASSED = { found: true, supported: true, definite: true } as const;
const SAID = "The client says this in the message.";

/** "People should be able to order cakes" becomes "Order cakes". */
export const LEAD_IN = /^(?:\p{L}+\s+)?(?:should|must|can|could|will|need to|want to)\s+(?:be able to\s+)?/iu;

/** A failed check, and a detail the client never said if that was the cause. */
type Problem = { failed: "supported" | "definite"; reason: string; inferred?: string; vague?: Vague[] };

/** For these, a vague word anywhere in the quote matters. For the rest, only if it is part of the value. */
const WHOLE_QUOTE = new Set(["features", "quality", "style", "deliverables", "quantities", "revisions", "done", "payment", "testing"]);

/** Vague words inside a quote that the client did not explain. */
const vagueIn = (message: string, q: Quote) => findVague(message).filter((v) => !v.settled && v.start < q.end && q.start < v.end);

/** "No blog" and "Without a blog". */
const isNo = (value: string) => /^(?:no|without)\s/i.test(value) || (!/[a-z]/i.test(value) && NEGATION.test(value));

/** Returns what is wrong with a point, or null if it passes checks 2 and 3. */
export function doubt(c: Candidate, quote: Quote, message: string): Problem | null {
  const definite = (reason: string): Problem => ({ failed: "definite", reason });
  const value = c.value.trim();

  // Check 2 comes first, so a guess is always recorded as a guess.
  const extra = value && unsupportedWord(value, quote.text);
  if (extra) return { failed: "supported", reason: c.clear ? `The client didn't say “${extra}”, so we can't confirm it.` : c.reason || `The client didn't say “${extra}”.`, inferred: value };

  // The project line may contain "modern". The style point covers that word.
  const vague = c.decision === "project" ? [] : vagueIn(message, quote).filter((v) => !c.clear || WHOLE_QUOTE.has(c.decision) || value.toLowerCase().includes(v.word.toLowerCase()));
  if (vague.length) return { failed: "definite", reason: explain(message, vague[0]), vague };
  if (!c.clear) return definite(c.reason || "This could be read in more than one way.");
  if (!value) return definite("The message doesn't settle this.");

  const clause = clauseAround(message, quote.start, quote.end);
  const hedge = HEDGE.exec(clause);
  if (hedge) return definite(`“${hedge[0].trim()}” shows this isn't decided yet.`);
  if (NEGATION.test(clause) && !NEGATION.test(value)) return definite("The sentence says “no” or “not”, so check what the client means.");
  const out = c.decision === "project" || isNo(value) ? null : TAKE_OUT.exec(clause);
  if (out) return definite(`“${out[0].trim()}” takes something out, so check what the client means.`);
  const limit = LIMIT.exec(clause);
  if (limit && c.decision !== "project" && !LIMIT.test(value) && !(c.decision === "budget" && /only/i.test(limit[0]))) {
    return definite(`“${limit[0]}” changes the meaning, so check what the client wants.`);
  }
  if (c.decision === "deadline" && !FULL_DATE.test(quote.text)) return definite(`“${quote.text}” is not a full date.`);
  if (c.decision === "budget" && !AMOUNT.test(quote.text)) return definite(`“${quote.text}” is not an amount.`);
  return null;
}

/** Keeps words such as "only" or "up to", so a short value never changes the meaning. */
function keepMeaning(c: Candidate, quote: Quote): Candidate {
  if (c.decision === "project" || !c.value.trim() || LIMIT.test(c.value) || !LIMIT.test(quote.text)) return c;
  return { ...c, value: sentenceCase(quote.text.replace(LEAD_IN, "")) };
}

/** The same requirement in other words: "a contact form" and "Contact forms". */
export function sameThing(a: string, b: string): boolean {
  const facts = (s: string) => words(s.replace(LEAD_IN, "")).filter((w) => !NEUTRAL.has(w));
  const [x, y] = [facts(a), facts(b)];
  const inside = (p: string[], q: string[]) => p.every((w) => q.some((v) => sameWord(w, v)));
  return x.length > 0 && y.length > 0 && inside(x, y) && inside(y, x);
}

/** True if new wording says exactly what the client confirmed, no more and no less. */
export function sameMeaning(next: string, value: string): boolean {
  // "Client provides the photos" and "Builder provides the photos" differ in the one word that matters.
  const who = (s: string) => ["client", "builder"].filter((w) => new RegExp(`\\b${w}\\b`, "i").test(s)).join();
  return who(next) === who(value) && sameThing(next, value) && NEGATION.test(next) === NEGATION.test(value) && LIMIT.test(next) === LIMIT.test(value);
}

const addWords = (p: Point, more: Point["ambiguities"]) => {
  for (const a of more) if (!p.ambiguities.some((x) => x.word.toLowerCase() === a.word.toLowerCase())) p.ambiguities.push(a);
};

type Kept = Point & { decision: Candidate["decision"]; at: number };
const overlaps = (a: Kept, id: string, q: Quote) =>
  [a.quote, ...a.others].some((o) => o !== null && o.messageId === id && o.start < q.end && q.start < o.end);

/** The first place where the client uses one of these words, with the part of the sentence around it. */
export function mention(text: string, list: string[]): (Quote & { word: string }) | null {
  if (!list.length) return null;
  const find = new RegExp(`(?<![\\p{L}\\p{N}])(?:${list.map((w) => w.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")).join("|")})(?:s|es)?(?![\\p{L}\\p{N}\\p{M}])`, "iu");
  const m = find.exec(text);
  if (!m) return null;
  const clause = clauseAround(text, m.index, m.index + m[0].length).trim();
  const at = clause.length <= 90 ? text.lastIndexOf(clause, m.index) : -1;
  return at >= 0 && at + clause.length >= m.index + m[0].length ? { word: m[0], text: clause, start: at, end: at + clause.length } : { word: m[0], text: m[0], start: m.index, end: m.index + m[0].length };
}

/** Where the questions of a template come among the standard ones. */
const PRIORITY = { critical: 21, important: 31, optional: 59 };

/** Things a client can ask for in one message and drop in the next. */
const CAN_DROP = new Set<string>(["pages", "features", "deliverables", "integrations", "technology", "quality"]);

/** "Order cakes" may mean paying online or sending an enquiry. "Customers can pay online" answers that. */
function settleOrders(points: Kept[]) {
  const online = /\b(?:pay(?:ment)?s?\s+online|online\s+pay(?:ment)?s?)\b/i;
  const paid = points.find((p) => p.decision === "features" && p.status === "confirmed" && !isNo(p.value) && online.test(p.value));
  if (!paid?.quote) return;
  for (const p of points) {
    // Only a point whose single doubt is how the order is paid. A vague or undecided one stays open.
    const onlyPayment = p.decision === "features" && p.status === "unclear" && !p.conflict && !p.ambiguities.length &&
      p.checks?.supported !== false && /\b(?:pay|payment|enquiry|inquiry)\b/i.test(p.reason);
    if (!onlyPayment || !p.quote || !openChoice(p.quote.text) || !/\b(?:order|buy|purchase|shop)/i.test(p.quote.text) || HEDGE.test(p.quote.text) || NEGATION.test(p.quote.text)) continue;
    const value = sentenceCase(p.quote.text.replace(LEAD_IN, ""));
    Object.assign(p, { status: "confirmed", value, checks: PASSED, inferred: null, reason: `The client also says “${paid.quote.text}”.` });
    p.others.push({ ...paid.quote });
    p.trail.push({ messageId: paid.quote.messageId, words: paid.quote.text, start: paid.quote.start, kind: "clarified", status: "confirmed", value, deliverables: [], because: "" });
  }
}

export function checkEvidence(
  messages: { id: string; text: string }[],
  fromAi: Candidate[],
  fromRules: Candidate[],
  ctx: Context,
): Pick<Analysis, "points" | "rejected"> {
  const rejected: Analysis["rejected"] = [];
  const kept: Kept[] = [];

  const locate = (c: Candidate): { at: number; quote: Quote } | null => {
    // Look in the message it names first, then in the others.
    const order = [c.message, ...messages.keys()].filter((n, i, all) => messages[n] && all.indexOf(n) === i);
    for (const at of order) {
      const quote = findQuote(messages[at].text, c.quote);
      if (quote) return { at, quote };
    }
    return null;
  };

  type Placed = { c: Candidate; isRule: boolean; at: number; quote: Quote };

  /** Opens a point because its statements can't all be true. */
  const oppose = (p: Kept, rivals: Point["rivals"], why: string) => {
    const number = (messageId: string) => messages.findIndex((m) => m.id === messageId) + 1;
    const inWords = ["budget", "deadline", "quantities", "revisions"].includes(p.decision) ? (x: Point["rivals"][number]) => x.value : (x: Point["rivals"][number]) => x.quote.text;
    const list = rivals.filter((x, i) => rivals.findIndex((y) => y.quote.messageId === x.quote.messageId && y.quote.start === x.quote.start) === i);
    const [last, ...rest] = [...list].reverse();
    const and = { en: "and", hi: "और", kn: "ಮತ್ತು" }[ctx.language];
    Object.assign(p, {
      reason: `${why} The client wrote ${list.map((x) => `“${x.quote.text}” (message ${number(x.quote.messageId)})`).join(" and ")}.`,
      question: ASK_ABOUT.conflict[ctx.language](`${rest.reverse().map((x) => `“${inWords(x)}”`).join(", ")} ${and} “${inWords(last)}”`),
      status: "unclear", value: "", checks: { found: true, supported: true, definite: false }, conflict: true, rivals: list, inferred: null, ambiguities: [], deliverables: [],
    });
  };

  const admit = ({ c, isRule, at, quote }: Placed) => {
    const { id, text } = messages[at];
    const here = { messageId: id, ...quote };
    c = keepMeaning(c, quote);
    const d = decision(c.decision, ctx.category, ctx.template);
    const problem = doubt(c, quote, text);
    const value = problem ? "" : c.value.trim();
    const same = kept.filter((p) => p.decision === c.decision);
    const reader = isRule ? ("rules" as const) : ("ai" as const);
    const ambiguities = (problem?.vague ?? []).map((v) => ({ word: v.word, why: explain(text, v), clarify: v.term.clarify }));
    const change = CHANGE.exec(sentenceAround(text, quote.start, quote.end))?.[0] ?? "";
    /** Said after the point's own quote, in a later message or further on in the same one. */
    const after = (p: Kept) => at > p.at || (at === p.at && quote.start > p.quote!.start);

    const alsoFound = (p: Kept) => {
      if (!p.foundBy.includes(reader)) p.foundBy.push(reader);
    };
    /** Writes down what this message did to the point. One step for each message. */
    const note = (p: Kept, kind: TrailStep["kind"]) => {
      const last = p.trail.at(-1);
      if (last?.messageId === id) {
        Object.assign(last, { status: p.status, value: p.value, deliverables: [...p.deliverables], because: kind === "updated" ? change : "" }, last.kind === "repeated" ? { kind, words: quote.text, start: quote.start } : {}, kind === "updated" ? { because: change } : {});
      } else p.trail.push({ messageId: id, words: quote.text, start: quote.start, kind, status: p.status, value: p.value, deliverables: [...p.deliverables], because: kind === "updated" ? change : "" });
    };
    const again = (p: Kept, kind: TrailStep["kind"] = "repeated") => {
      p.others.push(here);
      alsoFound(p);
      note(p, kind);
    };
    /** The client has settled it now, so this quote becomes the proof. The old words stay in the trail. */
    const settle = (p: Kept, kind: TrailStep["kind"], others: Kept["others"] = []) => {
      Object.assign(p, {
        quote: here, at, status: "confirmed", value, reason: c.reason || SAID, inferred: null, ambiguities: [], checks: PASSED, conflict: false, others,
        rivals: [], foundBy: [reader], deliverables: c.deliverables.filter((x) => x.trim() && !isNo(value) && !unsupportedWord(x, quote.text)),
      });
      note(p, kind);
    };
    /** Both statements stay, each with its own proof. We never pick one. */
    const contradict = (p: Kept, why: string) => {
      const mine = { value: value || quote.text, quote: here };
      const theirs = p.conflict ? p.rivals : [{ value: p.value || p.quote!.text, quote: { messageId: p.quote!.messageId, text: p.quote!.text, start: p.quote!.start, end: p.quote!.end } }];
      oppose(p, [...theirs, mine], why);
      p.others.push(...(p.others.some((o) => o.messageId === id && o.start === quote.start) ? [] : [here]));
      alsoFound(p);
      note(p, "contradicted");
    };

    const covered = same.find((p) => overlaps(p, id, quote));
    if (covered) return alsoFound(covered);
    // One phrase, such as "we'll send the logo and photos", may prove several of the client's tasks.
    if (isRule && d.many && c.decision !== "clientTasks" && c.decision !== "style" && kept.some((p) => overlaps(p, id, quote))) return;

    // Can this be true together with what the client said before?
    const statement = { value, text: quote.text };
    for (const p of same) {
      if (problem && !["style", "features"].includes(c.decision)) continue;
      const before = p.conflict ? p.rivals.map((x) => ({ value: x.value, text: x.quote.text }))
        : p.status === "confirmed" ? [{ value: p.value, text: p.quote!.text }]
        : c.decision === "style" || c.decision === "features" ? [p.quote!, ...p.others].map((q) => ({ value: "", text: q.text })) : [];
      const why = before.map((b) => clash(c.decision, b, statement)).find(Boolean);
      if (!why) continue;
      if (change && !problem && after(p)) {
        // "WordPress" would be the wrong name for a point that now says Shopify.
        if (c.decision === "technology") p.field = d.field;
        return settle(p, "updated");
      }
      return contradict(p, why);
    }

    if (!problem && CAN_DROP.has(c.decision)) {
      const gone = isNo(value);
      const about = (p: Kept) => sameThing(p.value || p.quote!.text, value);
      // "We don't need the gallery" after "a photo gallery", or the other way round.
      const turned = kept.find((p) => CAN_DROP.has(p.decision) && about(p) && isNo(p.value) !== gone);
      if (turned) return turned.at < at || (change && after(turned)) ? settle(turned, gone ? "removed" : "updated") : contradict(turned, "One says yes, and the other says no.");
      // One page out of "Home, menu and contact pages".
      const whole = gone ? kept.find((p) => p.at < at && p.deliverables.length > 1 && p.deliverables.some((x) => sameThing(x, value))) : undefined;
      if (whole) {
        whole.deliverables = whole.deliverables.filter((x) => !sameThing(x, value));
        whole.value = sentenceCase(whole.deliverables.join(", "));
        note(whole, "updated");
      }
    }

    if (d.many) {
      // "Modern, like apple.com" explains the "modern" of an earlier message.
      const explains = (p: Kept) => !problem && p.at < at && p.status === "unclear" && !p.conflict && p.ambiguities.some((a) => words(quote.text).join(" ").includes(words(a.word).join(" ")));
      const vague = same.find(explains);
      if (vague) {
        const left = vague.ambiguities.filter((a) => !words(quote.text).join(" ").includes(words(a.word).join(" ")));
        if (!left.length) return settle(vague, "clarified");
        vague.ambiguities = left;
        note(vague, "unclear");
      }
      const openStyle = c.decision === "style" && problem ? same.find((p) => p.status === "unclear") : undefined;
      if (openStyle) {
        // "Modern" and "clean" are one conversation about style, not two.
        const news = ambiguities.some((a) => !openStyle.ambiguities.some((x) => x.word.toLowerCase() === a.word.toLowerCase()));
        addWords(openStyle, ambiguities);
        return again(openStyle, news ? "unclear" : "repeated");
      }
      // The client said this before. Keep one point, with every place they said it.
      const twin = same.find((p) => sameThing(p.value || p.quote!.text, c.value || quote.text) && isNo(p.value) === isNo(value));
      if (twin) {
        // The clear mention becomes the main quote.
        if (twin.status === "unclear" && !problem) return settle(twin, twin.at < at ? "clarified" : "repeated", [twin.quote!, ...twin.others]);
        return again(twin);
      }
    }
    if (!d.many && same.length) {
      const before = same[0];
      if (problem) {
        if (before.status === "confirmed") {
          // "Actually, we need it sooner" puts a settled date in doubt again.
          if (change && before.at < at) contradict(before, "The client may have changed their mind, but gives nothing definite.");
          return;
        }
        if (before.conflict) return again(before);
        // A second vague word, such as "clean" after "modern".
        const news = ambiguities.some((a) => !before.ambiguities.some((x) => x.word.toLowerCase() === a.word.toLowerCase()));
        addWords(before, ambiguities);
        return again(before, news ? "unclear" : "repeated");
      }
      if (before.conflict) return change && after(before) ? settle(before, "updated") : again(before, "contradicted");
      // A definite answer replaces a vague one, for example a date that follows "ASAP".
      if (before.status !== "confirmed") return settle(before, before.at < at ? "clarified" : "repeated");
      if (sameThing(before.value, value)) return again(before);
      if (change && before.at < at && c.decision !== "project") return settle(before, "updated");
      return;
    }

    // Our own rules choose their names from a fixed list, so those are safe.
    const named = c.field.trim() && (isRule || !unsupportedWord(c.field, quote.text));
    const inTheirWords = c.decision === "features" ? sentenceCase(quote.text.replace(LEAD_IN, "").slice(0, 40)) : d.field;
    const point: Kept = {
      decision: c.decision,
      at,
      id: d.many ? `${d.id}${same.length || ""}` : d.id,
      field: !d.many ? d.field : named ? sentenceCase(c.field.trim()) : inTheirWords,
      value,
      checks: !problem ? PASSED
        : problem.failed === "supported" ? { found: true, supported: false, definite: null }
        : { found: true, supported: c.value.trim() ? true : null, definite: false },
      // The AI's own name for the point may be the guess, such as "Online payment" for "order cakes".
      inferred: problem?.inferred ?? (problem && !isRule && d.many && !named && c.field.trim() ? c.field.trim() : null),
      foundBy: [reader],
      status: problem ? "unclear" : "confirmed",
      quote: here,
      others: [],
      conflict: false,
      rivals: [],
      trail: [],
      ambiguities,
      reason: problem?.reason ?? (c.reason || SAID),
      question: c.question.trim() || (c.decision === "features" ? ASK_ABOUT.feature[ctx.language](sentenceCase(quote.text.replace(LEAD_IN, ""))) : null) || askIn(d.id, ctx),
      priority: d.priority,
      deliverables: problem ? [] : c.deliverables.filter((x) => x.trim() && !unsupportedWord(x, quote.text)),
    };
    kept.push(point);
    note(point, isNo(value) && at > 0 ? "removed" : "new");
  };

  const place = (isRule: boolean) => (c: Candidate): Placed[] => {
    const found = locate(c);
    if (!found && !isRule) rejected.push({ field: c.field.trim() || decision(c.decision, ctx.category, ctx.template).field, value: c.value.trim(), quote: c.quote.trim() });
    return found ? [{ c, isRule, ...found }] : [];
  };
  // Message by message, the way the client wrote them. In each message the AI goes first, then our rules.
  [...fromAi.flatMap(splitCompound).flatMap(place(false)), ...fromRules.flatMap(splitCompound).flatMap(place(true))]
    .sort((a, b) => a.at - b.at)
    .forEach(admit);

  settleOrders(kept);

  // "3 pages" and five named pages can't both be right.
  const count = kept.find((p) => p.decision === "pages" && p.status === "confirmed" && /^\S+ (?:pages?|screens?)$/i.test(p.value));
  const named = kept.filter((p) => p.decision === "pages" && p.status === "confirmed" && p !== count && p.deliverables.length);
  const most = Number(count && words(count.value).find((w) => /^\d+$/.test(w)));
  const names = named.flatMap((p) => p.deliverables);
  if (count && most && names.length > most) {
    const rivals = [count, ...named].sort((a, b) => a.at - b.at || a.quote!.start - b.quote!.start).map((p) => ({ value: p.value, quote: { ...p.quote! } }));
    oppose(count, rivals, `They ask for ${most} but name ${names.length}: ${names.join(", ")}.`);
    count.others.push(...named.map((p) => ({ ...p.quote! })));
    const newest = [count, ...named].reduce((a, b) => (b.at > a.at ? b : a));
    const last = count.trail.at(-1)!;
    const step = { status: count.status, value: "", deliverables: [], kind: "contradicted" as const, because: "" };
    if (newest.at > count.at) count.trail.push({ ...step, messageId: messages[newest.at].id, words: newest.quote!.text, start: newest.quote!.start });
    else Object.assign(last, step);
  }

  // Check 4: every decision with no point at all is missing.
  const covered = new Set(kept.map((p) => p.decision));
  const missing: Point[] = askedFor(ctx.category, ctx.template)
    .filter((d) => !covered.has(d.id))
    .map((d) => ({
      id: d.id, decision: d.id, field: d.field, value: "", status: "missing", quote: null, others: [], conflict: false, rivals: [], trail: [], ambiguities: [], checks: null, inferred: null, foundBy: [],
      reason: d.missing, question: askIn(d.id, ctx), priority: d.priority, deliverables: [],
    }));
  // The decisions that the project type adds. A word about one is a lead, not an answer, so it is never more than Unclear.
  const extras = (ctx.template?.checks ?? []).flatMap((t): Point[] => {
    const says = messages.flatMap((m, at) => { const words = mention(m.text, t.words); return words ? [{ at, id: m.id, ...words }] : []; });
    if (kept.some((p) => p.decision === t.decision && [p.quote!, ...p.others].some((q) => mention(q.text, t.words)))) return [];
    const [first, ...rest] = says;
    const quote = (q: (typeof says)[number]) => ({ messageId: q.id, text: q.text, start: q.start, end: q.end });
    return [{
      id: t.id, decision: t.decision, field: t.field, value: "", others: rest.map(quote), conflict: false, rivals: [], ambiguities: [], inferred: null, question: t.question, priority: PRIORITY[t.level], deliverables: [],
      extra: { level: t.level, why: t.why, risk: t.risk, action: t.action },
      ...(first
        ? {
          status: "unclear" as const, quote: quote(first), checks: { found: true as const, supported: null, definite: false }, foundBy: ["rules" as const], reason: `The client mentions “${first.word}”, but we can't tell what they decided.`,
          trail: says.map((q, i) => ({ messageId: q.id, words: q.text, start: q.start, kind: i ? "repeated" as const : "new" as const, status: "unclear" as const, value: "", deliverables: [], because: "" })),
        }
        : { status: "missing" as const, quote: null, checks: null, foundBy: [], trail: [], reason: `The client says nothing about this: ${t.field.toLowerCase()}.` }),
    }];
  });

  const order: string[] = [...DECISION_IDS];
  const points = [...kept.map(({ at: _at, ...p }) => p), ...missing, ...extras].sort(
    (a, b) => order.indexOf(a.decision) - order.indexOf(b.decision),
  );
  return { points, rejected };
}
