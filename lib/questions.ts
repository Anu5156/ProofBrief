import { findEdges, type Edge } from "./dependencies";
import type { DecisionId } from "./engine/checklist";
import { FOLLOW_UPS, IMPACT, type Level } from "./engine/impact";
import type { Language } from "./language";
import { keyOf, levelOf, openQuestions, sameText, type EditablePoint } from "./points";

// The questions for the client: which to ask, in what order, and why.

/** A client answers a short list. A long one waits. */
export const MOST = 5;

export type Question = {
  /** Stays the same when messages are added or removed. */
  id: string;
  point: EditablePoint;
  /** Other open points that the same answer settles. */
  also: EditablePoint[];
  text: string;
  level: Level;
  blocks: boolean;
  why: string;
  /** Open points to settle first, because their answer changes this question. */
  after: string[];
  followUp: string;
  /** Set if the user's own wording asks for something the client already answered. */
  answered: string;
};

const ABOUT: Partial<Record<DecisionId, RegExp>> = {
  budget: /\bbudget\b/i,
  deadline: /\b(?:deadline|(?:what|which) (?:exact )?date|when do you need (?:it|this))\b/i,
  images: /\bwho\b.*\b(?:photos?|images?|pictures?)\b/i,
  text: /\bwho\b.*\b(?:text|content|copy)\b/i,
};

function alreadyAnswered(p: EditablePoint, points: EditablePoint[]): string {
  if (sameText(p.question, p.original.question)) return "";
  for (const [id, find] of Object.entries(ABOUT)) {
    if (id === p.decision || !find.test(p.question)) continue;
    const same = points.filter((x) => x.decision === id);
    if (same.length && same.every((x) => x.status === "confirmed")) return `${same[0].field}: ${same[0].value}`;
  }
  return "";
}

/** `edges` are the dependencies with the user's own changes. Without them, the usual ones count. */
export function buildQuestions(points: EditablePoint[], language: Language, edges: Pick<Edge, "from" | "to" | "blocks">[] = findEdges(points)): Question[] {
  const open = openQuestions(points);
  const parents = (p: EditablePoint) => {
    const to = new Set(edges.filter((e) => e.blocks && e.from === keyOf(p.original)).map((e) => e.to));
    return open.filter((x) => x !== p && to.has(keyOf(x.original)));
  };
  // Most important first, but never before a question that it depends on.
  const order = new Set<EditablePoint>();
  const visit = (p: EditablePoint, path: EditablePoint[] = []) => {
    if (order.has(p) || path.includes(p)) return; // The user may have made a circle.
    parents(p).forEach((x) => visit(x, [...path, p]));
    order.add(p);
  };
  open.forEach((p) => visit(p));

  const out: Question[] = [];
  for (const p of order) {
    const text = p.question.trim();
    // "…and who will approve it?" is already part of the question about finishing.
    const twin = out.find((q) => text && (sameText(q.text, text)
      || (p.decision === "approval" && q.point.decision === "done" && p.status === "missing" && sameText(q.text, q.point.original.question))));
    if (twin) {
      twin.also.push(p);
      continue;
    }
    const impact = IMPACT[p.decision as DecisionId];
    out.push({
      id: keyOf(p.original), point: p, also: [], text,
      level: levelOf(p),
      blocks: p.extra ? p.extra.level === "critical" : (impact?.blocks ?? false),
      why: p.conflict ? "The client gave two different answers. If you pick the wrong one, the work is wrong." : (p.extra?.why ?? impact?.why ?? ""),
      after: [...new Set(parents(p).map((x) => x.field))],
      // Our suggestion is a yes or no question, so there is nothing to follow up.
      followUp: p.proposal || p.conflict || p.extra ? "" : (FOLLOW_UPS[p.decision as DecisionId]?.[language] ?? ""),
      answered: alreadyAnswered(p, points),
    });
  }
  return out;
}

export type Choice = "on" | "off" | "removed";

/** Never more than five. What the user ticked wins over what we picked. */
export function pick(questions: Question[], choices: Record<string, Choice>): Question[] {
  const usable = questions.filter((q) => q.text && choices[q.id] !== "removed");
  const mine = usable.filter((q) => choices[q.id] === "on").slice(0, MOST);
  const ours = usable.slice(0, MOST).filter((q) => !choices[q.id]).slice(0, MOST - mine.length);
  return usable.filter((q) => mine.includes(q) || ours.includes(q));
}

export const listText = (questions: Question[]): string => questions.map((q, i) => `${i + 1}. ${q.text}`).join("\n");

export type Channel = "whatsapp" | "email";
export type Tone = "friendly" | "formal";
export type MessageInput = {
  questions: Question[]; channel: Channel; tone: Tone; language: Language;
  /** Empty if the user left them out. */
  clientName: string; yourName: string; title: string;
};

type Words = {
  subject: (title: string) => string;
  hello: Record<Tone, (name: string) => string>;
  open: Record<Channel, Record<Tone, string>>;
  close: Record<Channel, Record<Tone, string>>;
  sign: Record<Tone, string>;
};
// The Hindi and Kannada lines were drafted with AI. A fluent speaker should check them.
const WORDS: Record<Language, Words> = {
  en: {
    subject: (t) => (t ? `A few questions about your project: ${t}` : "A few questions about your project"),
    hello: { friendly: (n) => `Hi${n && ` ${n}`}!`, formal: (n) => (n ? `Dear ${n},` : "Hello,") },
    open: {
      whatsapp: { friendly: "Thanks for your message. Before I start, could you help me with this?", formal: "Thank you for your request. Please could you answer the following?" },
      email: {
        friendly: "Thanks for telling me about your project. I read your message carefully, and a few points could be read in more than one way. Your answers will help me give you the right price and date.",
        formal: "Thank you for your request. I have read it carefully, and a few points need your decision before the work can be planned. Please could you answer the following?",
      },
    },
    close: {
      whatsapp: { friendly: "Short answers are fine. Thank you!", formal: "Thank you for your time." },
      email: { friendly: "Short answers are fine. If a call is easier, tell me when suits you.", formal: "Once I have your answers, I will send you a written brief to approve." },
    },
    sign: { friendly: "Thanks,", formal: "Yours sincerely," },
  },
  hi: {
    subject: () => "आपके प्रोजेक्ट के बारे में कुछ सवाल",
    hello: { friendly: (n) => `नमस्ते${n && ` ${n}`}!`, formal: (n) => (n ? `आदरणीय ${n},` : "नमस्कार,") },
    open: {
      whatsapp: { friendly: "आपके मैसेज के लिए धन्यवाद। काम शुरू करने से पहले क्या आप इनके जवाब दे सकते हैं?", formal: "आपके अनुरोध के लिए धन्यवाद। कृपया इन सवालों के जवाब दें।" },
      email: {
        friendly: "अपने प्रोजेक्ट के बारे में बताने के लिए धन्यवाद। मैंने आपका मैसेज ध्यान से पढ़ा। कुछ बातें साफ़ हो जाएँ, तो मैं सही कीमत और तारीख बता सकूँ।",
        formal: "आपके अनुरोध के लिए धन्यवाद। काम की योजना बनाने से पहले कुछ बातों पर आपका निर्णय चाहिए। कृपया इन सवालों के जवाब दें।",
      },
    },
    close: {
      whatsapp: { friendly: "छोटे जवाब भी चलेंगे। धन्यवाद!", formal: "आपके समय के लिए धन्यवाद।" },
      email: { friendly: "छोटे जवाब भी चलेंगे। फ़ोन पर बात करना आसान हो, तो समय बता दें।", formal: "आपके जवाब मिलने पर, मंज़ूरी के लिए लिखित ब्रीफ़ भेजा जाएगा।" },
    },
    sign: { friendly: "धन्यवाद,", formal: "सादर," },
  },
  kn: {
    subject: () => "ನಿಮ್ಮ ಪ್ರಾಜೆಕ್ಟ್ ಬಗ್ಗೆ ಕೆಲವು ಪ್ರಶ್ನೆಗಳು",
    hello: { friendly: (n) => `ನಮಸ್ಕಾರ${n && ` ${n}`}!`, formal: (n) => (n ? `ಮಾನ್ಯ ${n},` : "ನಮಸ್ಕಾರ,") },
    open: {
      whatsapp: { friendly: "ನಿಮ್ಮ ಸಂದೇಶಕ್ಕೆ ಧನ್ಯವಾದ. ಕೆಲಸ ಶುರು ಮಾಡುವ ಮೊದಲು ಇವುಗಳಿಗೆ ಉತ್ತರ ಕೊಡುತ್ತೀರಾ?", formal: "ನಿಮ್ಮ ವಿನಂತಿಗೆ ಧನ್ಯವಾದಗಳು. ದಯವಿಟ್ಟು ಈ ಪ್ರಶ್ನೆಗಳಿಗೆ ಉತ್ತರಿಸಿ." },
      email: {
        friendly: "ನಿಮ್ಮ ಪ್ರಾಜೆಕ್ಟ್ ಬಗ್ಗೆ ತಿಳಿಸಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದ. ನಿಮ್ಮ ಸಂದೇಶವನ್ನು ಗಮನವಿಟ್ಟು ಓದಿದ್ದೇನೆ. ಕೆಲವು ವಿಷಯಗಳು ಸ್ಪಷ್ಟವಾದರೆ, ಸರಿಯಾದ ಬೆಲೆ ಮತ್ತು ದಿನಾಂಕ ತಿಳಿಸಬಹುದು.",
        formal: "ನಿಮ್ಮ ವಿನಂತಿಗೆ ಧನ್ಯವಾದಗಳು. ಕೆಲಸವನ್ನು ಯೋಜಿಸುವ ಮೊದಲು ಕೆಲವು ವಿಷಯಗಳಲ್ಲಿ ನಿಮ್ಮ ನಿರ್ಧಾರ ಬೇಕು. ದಯವಿಟ್ಟು ಈ ಪ್ರಶ್ನೆಗಳಿಗೆ ಉತ್ತರಿಸಿ.",
      },
    },
    close: {
      whatsapp: { friendly: "ಚಿಕ್ಕ ಉತ್ತರಗಳೂ ಸಾಕು. ಧನ್ಯವಾದ!", formal: "ನಿಮ್ಮ ಸಮಯಕ್ಕೆ ಧನ್ಯವಾದಗಳು." },
      email: { friendly: "ಚಿಕ್ಕ ಉತ್ತರಗಳೂ ಸಾಕು. ಫೋನ್‌ನಲ್ಲಿ ಮಾತನಾಡುವುದು ಸುಲಭವಾದರೆ, ಸಮಯ ತಿಳಿಸಿ.", formal: "ನಿಮ್ಮ ಉತ್ತರಗಳು ಬಂದ ನಂತರ, ನಿಮ್ಮ ಒಪ್ಪಿಗೆಗಾಗಿ ಲಿಖಿತ ವಿವರ ಕಳುಹಿಸಲಾಗುತ್ತದೆ." },
    },
    sign: { friendly: "ಧನ್ಯವಾದಗಳು,", formal: "ಇಂತಿ," },
  },
};

/** A message that is ready to send. Empty if there is nothing to ask. */
export function writeMessage(m: MessageInput): string {
  if (!m.questions.length) return "";
  const w = WORDS[m.language];
  // Our title says "the client's bakery". To the client it is "your bakery".
  const title = m.title === "Untitled project" ? "" : m.title.replace(/\bthe client['’]s\b/gi, "your");
  const [name, me] = [m.clientName.trim(), m.yourName.trim()];
  const list = m.questions.length === 1 ? m.questions[0].text : listText(m.questions);
  const email = m.channel === "email";
  return [
    ...(email ? [`${{ en: "Subject", hi: "विषय", kn: "ವಿಷಯ" }[m.language]}: ${w.subject(title)}`, ""] : []),
    ...(email ? [w.hello[m.tone](name), "", w.open.email[m.tone]] : [`${w.hello[m.tone](name)} ${w.open.whatsapp[m.tone]}`]),
    "", list, "",
    w.close[m.channel][m.tone],
    ...(email ? ["", w.sign[m.tone], ...(me ? [me] : [])] : me ? [me] : []),
  ].join("\n");
}
