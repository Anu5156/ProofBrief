import type { Language } from "../language";
import type { Category } from "../project";
import type { DecisionId } from "./checklist";
import type { Context } from "./types";

// Questions for the client, in the client's language.
// The Hindi and Kannada lines were drafted with AI. A fluent speaker should check them.

type Lines = Record<DecisionId, string>;

const QUESTIONS: Record<Language, Lines> = {
  en: {
    constraints: "Are there any rules or limits we must follow?",
    objective: "What result do you hope this project will bring you?",
    deliverables: "Which other items should we hand over?",
    quantities: "How many do you need exactly?",
    quality: "How will we know that this is good enough? A number or an example helps.",
    technology: "Which tools or platforms must we use, if any?",
    integrations: "Which other services should it connect to, and do you have accounts for them?",
    testing: "What should be tested, and who will test it?",
    clientTasks: "What will you provide, and by when?",
    builderTasks: "What else do you expect us to do?",
    payment: "How and when will the payment be made?",
    approval: "Who will approve the work?",
    delivery: "In which format should we hand over the finished work?",
    project: "What exactly would you like us to make, and what should it do for you?",
    pages: "Which pages do you need?",
    features: "What should people be able to do on it?",
    style: "Could you share two examples you like, so we understand the style you want?",
    images: "Who will provide the photos and images?",
    text: "Who will write and provide the text?",
    deadline: "What date does it need to be ready?",
    budget: "What is your budget for this project?",
    done: "What must be working for you to call it finished, and who will approve it?",
    hosting: "Do you already have a domain name and hosting, or should we set them up?",
    revisions: "How many rounds of changes would you like to include?",
  },
  hi: {
    constraints: "क्या कोई नियम या सीमाएँ हैं जिनका हमें ध्यान रखना है?",
    objective: "इस काम से आप क्या नतीजा चाहते हैं?",
    deliverables: "हमें और क्या-क्या बनाकर देना है?",
    quantities: "आपको ठीक-ठीक कितने चाहिए?",
    quality: "हमें कैसे पता चलेगा कि यह ठीक है? कोई संख्या या उदाहरण बताएँ।",
    technology: "क्या हमें कोई खास टूल या प्लेटफ़ॉर्म इस्तेमाल करना है?",
    integrations: "इसे किन दूसरी सेवाओं से जोड़ना है, और क्या उनके अकाउंट आपके पास हैं?",
    testing: "क्या-क्या जाँचना है, और जाँच कौन करेगा?",
    clientTasks: "आप क्या-क्या देंगे, और कब तक?",
    builderTasks: "आप हमसे और क्या काम चाहते हैं?",
    payment: "भुगतान कैसे और कब होगा?",
    approval: "काम को मंज़ूरी कौन देगा?",
    delivery: "तैयार काम किस फ़ॉर्मेट में चाहिए?",
    project: "आप हमसे ठीक-ठीक क्या बनवाना चाहते हैं, और उससे आपका क्या काम होना चाहिए?",
    pages: "आपको कौन-कौन से पेज चाहिए?",
    features: "लोग इस पर क्या-क्या कर सकें?",
    style: "क्या आप अपनी पसंद के दो उदाहरण भेज सकते हैं, ताकि हम आपकी पसंद का स्टाइल समझ सकें?",
    images: "फोटो और तस्वीरें कौन देगा?",
    text: "इसका टेक्स्ट कौन लिखकर देगा?",
    deadline: "यह किस तारीख तक तैयार चाहिए?",
    budget: "इस काम के लिए आपका बजट कितना है?",
    done: "क्या-क्या चालू होने पर आप इसे पूरा मानेंगे, और मंज़ूरी कौन देगा?",
    hosting: "क्या आपके पास डोमेन और होस्टिंग पहले से है, या हम उसका इंतज़ाम करें?",
    revisions: "कितनी बार बदलाव शामिल होने चाहिए?",
  },
  kn: {
    constraints: "ನಾವು ಪಾಲಿಸಬೇಕಾದ ನಿಯಮಗಳು ಅಥವಾ ಮಿತಿಗಳು ಇವೆಯೇ?",
    objective: "ಈ ಕೆಲಸದಿಂದ ನಿಮಗೆ ಯಾವ ಫಲಿತಾಂಶ ಬೇಕು?",
    deliverables: "ನಾವು ಇನ್ನೂ ಏನೇನು ಮಾಡಿ ಕೊಡಬೇಕು?",
    quantities: "ನಿಮಗೆ ನಿಖರವಾಗಿ ಎಷ್ಟು ಬೇಕು?",
    quality: "ಇದು ಸರಿಯಾಗಿದೆ ಎಂದು ಹೇಗೆ ತಿಳಿಯುವುದು? ಒಂದು ಸಂಖ್ಯೆ ಅಥವಾ ಉದಾಹರಣೆ ಕೊಡಿ.",
    technology: "ನಾವು ಯಾವುದಾದರೂ ನಿರ್ದಿಷ್ಟ ಟೂಲ್ ಅಥವಾ ಪ್ಲಾಟ್‌ಫಾರ್ಮ್ ಬಳಸಬೇಕೇ?",
    integrations: "ಇದನ್ನು ಬೇರೆ ಯಾವ ಸೇವೆಗಳಿಗೆ ಜೋಡಿಸಬೇಕು, ಮತ್ತು ಅವುಗಳ ಖಾತೆ ನಿಮ್ಮ ಬಳಿ ಇದೆಯೇ?",
    testing: "ಏನೇನು ಪರೀಕ್ಷಿಸಬೇಕು, ಮತ್ತು ಯಾರು ಪರೀಕ್ಷಿಸುತ್ತಾರೆ?",
    clientTasks: "ನೀವು ಏನೇನು ಕೊಡುತ್ತೀರಿ, ಮತ್ತು ಯಾವಾಗ?",
    builderTasks: "ನಮ್ಮಿಂದ ಇನ್ನೂ ಯಾವ ಕೆಲಸ ನಿರೀಕ್ಷಿಸುತ್ತೀರಿ?",
    payment: "ಹಣ ಪಾವತಿ ಹೇಗೆ ಮತ್ತು ಯಾವಾಗ ಆಗುತ್ತದೆ?",
    approval: "ಕೆಲಸಕ್ಕೆ ಯಾರು ಒಪ್ಪಿಗೆ ಕೊಡುತ್ತಾರೆ?",
    delivery: "ಮುಗಿದ ಕೆಲಸವನ್ನು ಯಾವ ರೂಪದಲ್ಲಿ ಕೊಡಬೇಕು?",
    project: "ನಾವು ನಿಮಗಾಗಿ ನಿಖರವಾಗಿ ಏನು ತಯಾರಿಸಬೇಕು?",
    pages: "ನಿಮಗೆ ಯಾವ ಯಾವ ಪುಟಗಳು ಬೇಕು?",
    features: "ಜನರು ಇದರಲ್ಲಿ ಏನೇನು ಮಾಡಲು ಸಾಧ್ಯವಾಗಬೇಕು?",
    style: "ನಿಮಗೆ ಇಷ್ಟವಾದ ಎರಡು ಉದಾಹರಣೆಗಳನ್ನು ಕಳುಹಿಸುತ್ತೀರಾ? ಆಗ ನಿಮಗೆ ಬೇಕಾದ ಶೈಲಿ ನಮಗೆ ಅರ್ಥವಾಗುತ್ತದೆ.",
    images: "ಫೋಟೋಗಳನ್ನು ಯಾರು ಕೊಡುತ್ತಾರೆ?",
    text: "ಪಠ್ಯವನ್ನು ಯಾರು ಬರೆದು ಕೊಡುತ್ತಾರೆ?",
    deadline: "ಇದು ಯಾವ ದಿನಾಂಕದೊಳಗೆ ಸಿದ್ಧವಾಗಬೇಕು?",
    budget: "ಈ ಕೆಲಸಕ್ಕೆ ನಿಮ್ಮ ಬಜೆಟ್ ಎಷ್ಟು?",
    done: "ಏನೇನು ಕೆಲಸ ಮಾಡಿದರೆ ಇದು ಮುಗಿದಂತೆ, ಮತ್ತು ಯಾರು ಒಪ್ಪಿಗೆ ಕೊಡುತ್ತಾರೆ?",
    hosting: "ನಿಮ್ಮ ಬಳಿ ಈಗಾಗಲೇ ಡೊಮೇನ್ ಮತ್ತು ಹೋಸ್ಟಿಂಗ್ ಇದೆಯೇ, ಅಥವಾ ನಾವು ವ್ಯವಸ್ಥೆ ಮಾಡಬೇಕೇ?",
    revisions: "ಎಷ್ಟು ಬಾರಿ ಬದಲಾವಣೆಗಳು ಸೇರಿರಬೇಕು?",
  },
};

const BY_CATEGORY: Partial<Record<Category, Partial<Record<DecisionId, Record<Language, string>>>>> = {
  app: {
    pages: { en: "Which screens do you need?", hi: "ऐप में कौन-कौन सी स्क्रीन चाहिए?", kn: "ಆ್ಯಪ್‌ನಲ್ಲಿ ಯಾವ ಯಾವ ಸ್ಕ್ರೀನ್‌ಗಳು ಬೇಕು?" },
    hosting: { en: "Do you already have Google Play or App Store accounts, or should we set them up?", hi: "क्या आपके पास Google Play या App Store अकाउंट है, या हम बनाएँ?", kn: "ನಿಮ್ಮ ಬಳಿ Google Play ಅಥವಾ App Store ಖಾತೆ ಇದೆಯೇ, ಅಥವಾ ನಾವು ಮಾಡಬೇಕೇ?" },
  },
  software: {
    pages: { en: "Which screens do you need?", hi: "इसमें कौन-कौन सी स्क्रीन चाहिए?", kn: "ಇದರಲ್ಲಿ ಯಾವ ಯಾವ ಸ್ಕ್ರೀನ್‌ಗಳು ಬೇಕು?" },
    hosting: { en: "Where should it run, and who has the accounts for that?", hi: "यह कहाँ चलेगा, और उसके अकाउंट किसके पास हैं?", kn: "ಇದು ಎಲ್ಲಿ ಚಲಿಸಬೇಕು, ಮತ್ತು ಅದರ ಖಾತೆಗಳು ಯಾರ ಬಳಿ ಇವೆ?" },
  },
  design: {
    pages: { en: "Which sizes and file formats do you need?", hi: "आपको कौन से साइज़ और फ़ाइल फ़ॉर्मेट चाहिए?", kn: "ನಿಮಗೆ ಯಾವ ಅಳತೆ ಮತ್ತು ಫೈಲ್ ಫಾರ್ಮ್ಯಾಟ್‌ಗಳು ಬೇಕು?" },
  },
  content: {
    pages: { en: "How many pieces do you need, and how long should each one be?", hi: "आपको कितने लेख या पोस्ट चाहिए, और हर एक कितना लंबा हो?", kn: "ನಿಮಗೆ ಎಷ್ಟು ಬರಹಗಳು ಬೇಕು, ಮತ್ತು ಪ್ರತಿಯೊಂದು ಎಷ್ಟು ಉದ್ದ ಇರಬೇಕು?" },
  },
  video: {
    pages: { en: "How long should it be, and where will it be shown?", hi: "वीडियो कितना लंबा हो, और कहाँ दिखाया जाएगा?", kn: "ವಿಡಿಯೋ ಎಷ್ಟು ಉದ್ದ ಇರಬೇಕು, ಮತ್ತು ಎಲ್ಲಿ ತೋರಿಸಲಾಗುತ್ತದೆ?" },
    text: { en: "Who will write the script?", hi: "स्क्रिप्ट कौन लिखेगा?", kn: "ಸ್ಕ್ರಿಪ್ಟ್ ಯಾರು ಬರೆಯುತ್ತಾರೆ?" },
  },
};

export const ask = (id: DecisionId, language: Language, category: Category): string =>
  BY_CATEGORY[category]?.[id]?.[language] ?? QUESTIONS[language][id];

/** The same, with the wording of a template if it has its own. */
export const askIn = (id: DecisionId, ctx: Context): string => ctx.template?.rename.find((r) => r.id === id)?.question || ask(id, ctx.language, ctx.category);

type WithWord = Record<Language, (w: string) => string>;
export const ASK_ABOUT = {
  style: {
    en: (w) => `Could you share two examples you like, so we understand what “${w}” means to you?`,
    hi: (w) => `“${w}” से आपका क्या मतलब है? क्या आप अपनी पसंद के दो उदाहरण भेज सकते हैं?`,
    kn: (w) => `“${w}” ಎಂದರೆ ನಿಮ್ಮ ಅರ್ಥವೇನು? ನಿಮಗೆ ಇಷ್ಟವಾದ ಎರಡು ಉದಾಹರಣೆಗಳನ್ನು ಕಳುಹಿಸುತ್ತೀರಾ?`,
  },
  date: {
    en: (w) => `Which exact date do you mean by “${w}”?`,
    hi: (w) => `“${w}” से आपका मतलब कौन सी तारीख है?`,
    kn: (w) => `“${w}” ಎಂದರೆ ನಿಖರವಾಗಿ ಯಾವ ದಿನಾಂಕ?`,
  },
  list: {
    en: () => "What else should be on the list? Please name everything you need.",
    hi: () => "इस सूची में और क्या-क्या होना चाहिए? कृपया सब कुछ बताएँ।",
    kn: () => "ಈ ಪಟ್ಟಿಯಲ್ಲಿ ಇನ್ನೂ ಏನೇನು ಇರಬೇಕು? ದಯವಿಟ್ಟು ಎಲ್ಲವನ್ನೂ ತಿಳಿಸಿ.",
  },
  feature: {
    en: (w) => `What exactly should “${w}” do?`,
    hi: (w) => `“${w}” में ठीक-ठीक क्या होना चाहिए?`,
    kn: (w) => `“${w}” ನಿಖರವಾಗಿ ಏನು ಮಾಡಬೇಕು?`,
  },
  order: {
    en: () => "Should they pay online, or send an order that you confirm?",
    hi: () => "क्या ग्राहक ऑनलाइन भुगतान करें, या ऑर्डर भेजें जिसे आप मंज़ूर करें?",
    kn: () => "ಗ್ರಾಹಕರು ಆನ್‌ಲೈನ್‌ನಲ್ಲಿ ಹಣ ಪಾವತಿಸಬೇಕೇ, ಅಥವಾ ನೀವು ಒಪ್ಪುವ ಆರ್ಡರ್ ಕಳುಹಿಸಬೇಕೇ?",
  },
  pay: {
    en: () => "Which ways to pay do you need: UPI, cards, cash on delivery or others?",
    hi: () => "भुगतान के कौन से तरीके चाहिए: UPI, कार्ड, कैश ऑन डिलीवरी या कुछ और?",
    kn: () => "ಯಾವ ಪಾವತಿ ವಿಧಾನಗಳು ಬೇಕು: UPI, ಕಾರ್ಡ್, ಕ್ಯಾಶ್ ಆನ್ ಡೆಲಿವರಿ ಅಥವಾ ಬೇರೆ?",
  },
  book: {
    en: () => "Should bookings be instant, or a request that you confirm?",
    hi: () => "क्या बुकिंग तुरंत पक्की हो, या आप पहले मंज़ूरी दें?",
    kn: () => "ಬುಕಿಂಗ್ ತಕ್ಷಣ ಖಚಿತವಾಗಬೇಕೇ, ಅಥವಾ ನೀವು ಮೊದಲು ಒಪ್ಪಬೇಕೇ?",
  },
  account: {
    en: () => "Who needs an account, and what should they see after signing in?",
    hi: () => "अकाउंट किसे चाहिए, और लॉग इन करने के बाद उन्हें क्या दिखना चाहिए?",
    kn: () => "ಯಾರಿಗೆ ಖಾತೆ ಬೇಕು, ಮತ್ತು ಲಾಗಿನ್ ಆದ ನಂತರ ಅವರಿಗೆ ಏನು ಕಾಣಿಸಬೇಕು?",
  },
  measure: {
    en: (w) => `How will we know that it is “${w}” enough? A number or an example helps.`,
    hi: (w) => `हमें कैसे पता चलेगा कि यह “${w}” है? कोई संख्या या उदाहरण बताएँ।`,
    kn: (w) => `ಇದು “${w}” ಎಂದು ನಮಗೆ ಹೇಗೆ ತಿಳಿಯುತ್ತದೆ? ಒಂದು ಸಂಖ್ಯೆ ಅಥವಾ ಉದಾಹರಣೆ ಕೊಡಿ.`,
  },
  quantity: {
    en: (w) => `You wrote “${w}”. How many exactly?`,
    hi: (w) => `आपने “${w}” लिखा है। ठीक-ठीक कितने?`,
    kn: (w) => `ನೀವು “${w}” ಎಂದು ಬರೆದಿದ್ದೀರಿ. ನಿಖರವಾಗಿ ಎಷ್ಟು?`,
  },
  endless: {
    en: () => "How many rounds of changes should the price include?",
    hi: () => "कीमत में कितनी बार बदलाव शामिल होने चाहिए?",
    kn: () => "ಬೆಲೆಯಲ್ಲಿ ಎಷ್ಟು ಬಾರಿ ಬದಲಾವಣೆಗಳು ಸೇರಿರಬೇಕು?",
  },
  proposal: {
    en: (w) => `We suggest “${w}”. Is that right for you?`,
    hi: (w) => `हमारा सुझाव है “${w}”। क्या यह आपके लिए ठीक है?`,
    kn: (w) => `ನಮ್ಮ ಸಲಹೆ “${w}”. ಇದು ನಿಮಗೆ ಸರಿಯೇ?`,
  },
  /** After an answer such as "maybe online payment". */
  decided: {
    en: (w) => `You wrote “${w}”. Is that decided, or still open?`,
    hi: (w) => `आपने “${w}” लिखा है। क्या यह तय है, या अभी सोचना है?`,
    kn: (w) => `ನೀವು “${w}” ಎಂದು ಬರೆದಿದ್ದೀರಿ. ಇದು ನಿರ್ಧಾರವಾಗಿದೆಯೇ, ಅಥವಾ ಇನ್ನೂ ಯೋಚಿಸಬೇಕೇ?`,
  },
  amount: {
    en: () => "What is the most you can spend? One amount is enough.",
    hi: () => "आप ज़्यादा से ज़्यादा कितना खर्च कर सकते हैं? बस एक रकम बता दें।",
    kn: () => "ನೀವು ಹೆಚ್ಚೆಂದರೆ ಎಷ್ಟು ಖರ್ಚು ಮಾಡಬಹುದು? ಒಂದು ಮೊತ್ತ ಹೇಳಿದರೆ ಸಾಕು.",
  },
  conflict: {
    en: (w) => `You mentioned ${w}. Which one is right?`,
    hi: (w) => `आपने ${w} दोनों बताए। इनमें से कौन सा सही है?`,
    kn: (w) => `ನೀವು ${w} ಎರಡನ್ನೂ ಹೇಳಿದ್ದೀರಿ. ಯಾವುದು ಸರಿ?`,
  },
} satisfies Record<string, WithWord>;
export type AskAbout = keyof typeof ASK_ABOUT;
