import type { Language } from "../language";
import type { DecisionId } from "./checklist";

// How much each open decision matters, and why.

export const LEVELS = { critical: "Critical", important: "Important", optional: "Optional" } as const;
export type Level = keyof typeof LEVELS;
export const LEVEL_IDS = Object.keys(LEVELS) as Level[];

type Impact = {
  level: Level;
  /** Nobody can start building without the answer. */
  blocks?: true;
  /** Shown to the user, never sent to the client. */
  why: string;
  /** The answer to these changes this question, so they are asked first. */
  after?: DecisionId[];
};

export const IMPACT: Record<DecisionId, Impact> = {
  project: { level: "critical", blocks: true, why: "Every other answer depends on what is being made." },
  features: { level: "critical", blocks: true, why: "This decides what you build. A wrong guess means building it twice.", after: ["project"] },
  pages: { level: "critical", blocks: true, why: "This sets the size of the work, and so the price.", after: ["project"] },
  technology: { level: "critical", blocks: true, why: "Changing the tool later means starting again.", after: ["project"] },
  integrations: { level: "critical", blocks: true, why: "Accounts with other services can take days to open.", after: ["features"] },
  deadline: { level: "critical", why: "Without a date you can't plan the work or say if it is possible." },
  text: { level: "important", why: "Waiting for text is a common reason for late projects.", after: ["pages"] },
  images: { level: "important", why: "If nobody owns this task, the design waits.", after: ["pages"] },
  objective: { level: "important", why: "It helps you choose what to leave out.", after: ["project"] },
  deliverables: { level: "important", why: "An item nobody listed becomes unpaid work.", after: ["project"] },
  quantities: { level: "important", why: "The number changes the time and the price.", after: ["features", "pages"] },
  clientTasks: { level: "important", why: "Your work may have to wait for theirs." },
  builderTasks: { level: "important", why: "Extra work should be agreed before the price is." },
  budget: { level: "important", why: "It tells you which version of the project is possible." },
  payment: { level: "important", why: "Agreeing on this early avoids an argument at the end.", after: ["budget"] },
  done: { level: "important", why: "Without it, the project can go on for ever.", after: ["features"] },
  approval: { level: "important", why: "Two people with different opinions can stop the project." },
  delivery: { level: "important", why: "The wrong file format means doing the last step again.", after: ["project"] },
  constraints: { level: "important", why: "A rule you learn about late can undo finished work." },
  quality: { level: "important", why: "Without a number or an example, nobody can test it.", after: ["features"] },
  style: { level: "important", why: "Taste is hard to guess. Examples save rounds of changes." },
  testing: { level: "optional", why: "It can be planned while you build.", after: ["features"] },
  hosting: { level: "optional", why: "You need it at launch, not on the first day.", after: ["project"] },
  revisions: { level: "optional", why: "A limit keeps small changes from adding up." },
};

/** What to ask once the client has answered. In the client's language, because it is sent to them. */
export const FOLLOW_UPS: Partial<Record<DecisionId, Record<Language, string>>> = {
  project: { en: "Who will use it most, and what will they do first?", hi: "इसे सबसे ज़्यादा कौन इस्तेमाल करेगा, और वे सबसे पहले क्या करेंगे?", kn: "ಇದನ್ನು ಹೆಚ್ಚಾಗಿ ಯಾರು ಬಳಸುತ್ತಾರೆ, ಮತ್ತು ಅವರು ಮೊದಲು ಏನು ಮಾಡುತ್ತಾರೆ?" },
  features: { en: "Which feature matters most if time runs short?", hi: "समय कम पड़े, तो सबसे ज़रूरी फ़ीचर कौन सा है?", kn: "ಸಮಯ ಕಡಿಮೆಯಾದರೆ, ಯಾವ ಫೀಚರ್ ಅತಿ ಮುಖ್ಯ?" },
  pages: { en: "What should each one show?", hi: "हर एक में क्या-क्या दिखना चाहिए?", kn: "ಪ್ರತಿಯೊಂದರಲ್ಲಿ ಏನೇನು ತೋರಿಸಬೇಕು?" },
  technology: { en: "Who will look after it once it is finished?", hi: "काम पूरा होने के बाद इसे कौन संभालेगा?", kn: "ಕೆಲಸ ಮುಗಿದ ಮೇಲೆ ಇದನ್ನು ಯಾರು ನೋಡಿಕೊಳ್ಳುತ್ತಾರೆ?" },
  integrations: { en: "Who can give us access to that account?", hi: "उस अकाउंट का एक्सेस हमें कौन दे सकता है?", kn: "ಆ ಖಾತೆಗೆ ನಮಗೆ ಪ್ರವೇಶ ಯಾರು ಕೊಡಬಹುದು?" },
  deadline: { en: "Is something happening on that date, or can it move by a few days?", hi: "क्या उस दिन कुछ खास है, या तारीख कुछ दिन आगे-पीछे हो सकती है?", kn: "ಆ ದಿನ ಏನಾದರೂ ವಿಶೇಷ ಇದೆಯೇ, ಅಥವಾ ದಿನಾಂಕ ಕೆಲವು ದಿನ ಬದಲಾಗಬಹುದೇ?" },
  text: { en: "By what date will the text be ready?", hi: "टेक्स्ट किस तारीख तक तैयार होगा?", kn: "ಪಠ್ಯ ಯಾವ ದಿನಾಂಕದೊಳಗೆ ಸಿದ್ಧವಾಗುತ್ತದೆ?" },
  images: { en: "By what date will the photos be ready?", hi: "फोटो किस तारीख तक तैयार होंगी?", kn: "ಫೋಟೋಗಳು ಯಾವ ದಿನಾಂಕದೊಳಗೆ ಸಿದ್ಧವಾಗುತ್ತವೆ?" },
  quantities: { en: "Will that number grow in the next year?", hi: "क्या अगले एक साल में यह संख्या बढ़ेगी?", kn: "ಮುಂದಿನ ಒಂದು ವರ್ಷದಲ್ಲಿ ಈ ಸಂಖ್ಯೆ ಹೆಚ್ಚಾಗುತ್ತದೆಯೇ?" },
  budget: { en: "If it costs more, what could we leave out?", hi: "अगर खर्च ज़्यादा हो, तो हम क्या छोड़ सकते हैं?", kn: "ವೆಚ್ಚ ಹೆಚ್ಚಾದರೆ, ನಾವು ಯಾವುದನ್ನು ಬಿಡಬಹುದು?" },
  payment: { en: "Who should the bill be sent to?", hi: "बिल किसे भेजना है?", kn: "ಬಿಲ್ ಯಾರಿಗೆ ಕಳುಹಿಸಬೇಕು?" },
  done: { en: "How many days do you need to check the finished work?", hi: "तैयार काम जाँचने के लिए आपको कितने दिन चाहिए?", kn: "ಮುಗಿದ ಕೆಲಸ ಪರಿಶೀಲಿಸಲು ನಿಮಗೆ ಎಷ್ಟು ದಿನ ಬೇಕು?" },
  approval: { en: "Does anyone else need to see it before you say yes?", hi: "आपके हाँ कहने से पहले क्या किसी और को भी देखना है?", kn: "ನೀವು ಒಪ್ಪುವ ಮೊದಲು ಬೇರೆ ಯಾರಾದರೂ ನೋಡಬೇಕೇ?" },
  quality: { en: "On which phone or computer will you check this?", hi: "आप इसे किस फ़ोन या कंप्यूटर पर जाँचेंगे?", kn: "ಇದನ್ನು ನೀವು ಯಾವ ಫೋನ್ ಅಥವಾ ಕಂಪ್ಯೂಟರ್‌ನಲ್ಲಿ ಪರಿಶೀಲಿಸುತ್ತೀರಿ?" },
  style: { en: "What do you like about those examples?", hi: "उन उदाहरणों में आपको क्या अच्छा लगा?", kn: "ಆ ಉದಾಹರಣೆಗಳಲ್ಲಿ ನಿಮಗೆ ಏನು ಇಷ್ಟವಾಯಿತು?" },
  hosting: { en: "Who has the login for it?", hi: "उसका लॉगिन किसके पास है?", kn: "ಅದರ ಲಾಗಿನ್ ಯಾರ ಬಳಿ ಇದೆ?" },
  revisions: { en: "How should we charge for changes after that?", hi: "उसके बाद के बदलावों का खर्च कैसे तय करें?", kn: "ಅದರ ನಂತರದ ಬದಲಾವಣೆಗಳಿಗೆ ಶುಲ್ಕ ಹೇಗೆ ನಿಗದಿ ಮಾಡೋಣ?" },
};
