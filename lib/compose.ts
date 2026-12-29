import type { Language } from "./language";

// Messages to the client, written by plain code from what the project holds.
// Nothing here sends anything. Unsettled points are never written as agreed.
// The Hindi and Kannada lines were drafted with AI. A fluent speaker should check them.

export const KINDS = {
  clarify: { name: "Clarification questions", about: "Ask what is still open." },
  reply: { name: "Reply to the client", about: "Say what you understood, and ask what you still need." },
  summary: { name: "Project summary", about: "Where the project stands today." },
  scope: { name: "Scope change", about: "Point out what differs from the approved scope." },
  change: { name: "Change request", about: "Ask the client to accept or reject a change." },
  approval: { name: "Approval request", about: "Ask the client to approve what is written down." },
  requirements: { name: "Requirement confirmation", about: "Check each confirmed requirement with the client." },
  kickoff: { name: "Project kickoff", about: "Announce that the work is starting." },
  delivery: { name: "Delivery confirmation", about: "Say what you are handing over." },
  meeting: { name: "Meeting summary", about: "Write down what was decided after a call or a meeting." },
} as const;
export type Kind = keyof typeof KINDS;
export const KIND_IDS = Object.keys(KINDS) as Kind[];
export const FORMATS = { whatsapp: "WhatsApp", email: "Email" } as const;
export type Format = keyof typeof FORMATS;
export const TONES = { friendly: "Friendly", formal: "Formal", concise: "Concise" } as const;
export type Tone = keyof typeof TONES;

export type Line = { field: string; value: string };
export type Difference = { field: string; before: string; after: string };
export type Facts = {
  title: string;
  confirmed: Line[];
  /** Points still open, as the question to ask. */
  questions: string[];
  open: string[];
  /** Your own ideas that the client hasn't agreed to. */
  ideas: Line[];
  changes: Difference[];
  /** The newest change request that isn't finished. */
  request: { id: string; rows: Difference[]; effect: string } | null;
  scopeSaved: boolean;
  deliverables: { name: string; done: boolean }[];
};
export type Input = {
  kind: Kind; format: Format; tone: Tone; language: Language; facts: Facts;
  clientName: string; yourName: string;
  /** Only for a meeting summary, one item on each line. */
  meeting: { date: string; decided: string; next: string };
};
export type Draft = { subject: string; body: string } | { empty: string };

type Text = {
  hello: Record<Tone, (n: string) => string>;
  sign: Record<Tone, string>;
  none: string;
  was: string;
  now: string;
  effect: string;
  about: (title: string) => string;
  subject: Record<Kind, string>;
  head: Record<"confirmed" | "questions" | "open" | "ideas" | "changes" | "give" | "later" | "decided" | "next", string>;
  intro: Record<Kind, [friendly: string, formal: string]>;
  ask: Record<Kind, [friendly: string, formal: string, concise: string]>;
};

const TEXT: Record<Language, Text> = {
  en: {
    hello: { friendly: (n) => `Hi${n && ` ${n}`}!`, formal: (n) => (n ? `Dear ${n},` : "Hello,"), concise: (n) => `Hi${n && ` ${n}`},` },
    sign: { friendly: "Thanks,", formal: "Yours sincerely,", concise: "Thanks," },
    none: "not set", was: "was", now: "now", effect: "Effect on time or price", about: (t) => `Project: ${t}`,
    subject: { clarify: "A few questions", reply: "About your message", summary: "Project summary", scope: "Changes to what we agreed", change: "Change request", approval: "Please approve", requirements: "Please confirm the requirements", kickoff: "Starting the project", delivery: "Delivery", meeting: "Meeting summary" },
    head: { confirmed: "Confirmed", questions: "Questions", open: "Still open", ideas: "My suggestions, not agreed yet", changes: "What is different", give: "Handing over", later: "Not finished yet", decided: "What we decided", next: "Next steps" },
    intro: {
      clarify: ["Before I go further, could you help me with a few things?", "Please could you clarify the following points?"],
      reply: ["Thanks for your message. Here is what I understood.", "Thank you for your message. This is my understanding of it."],
      summary: ["Here is where the project stands.", "Please find below the present position of the project."],
      scope: ["I compared your latest message with the scope we agreed, and some things differ.", "I have compared your latest message with the approved scope and found the following differences."],
      change: ["Here is the change written down, so we both work from the same list.", "Please find the proposed change to the approved scope below."],
      approval: ["Could you check this and tell me if it's right?", "Please review the following for your approval."],
      requirements: ["I want to be sure I've got your requirements right.", "Please confirm that the following requirements are correct."],
      kickoff: ["Good news, I'm ready to start. Here is what I'll work from.", "I am ready to begin the work. It will be based on the following."],
      delivery: ["I'm handing over the work below.", "Please find the details of the delivery below."],
      meeting: ["Thanks for your time. Here is what I noted.", "Thank you for your time. My record of our discussion follows."],
    },
    ask: {
      clarify: ["Short answers are fine.", "I look forward to your answers.", "Short answers are fine."],
      reply: ["Tell me if I got anything wrong.", "Please tell me if any of this is incorrect.", "Correct me if needed."],
      summary: ["Tell me if anything looks wrong.", "Please let me know of any correction.", "Any corrections?"],
      scope: ["Which should we follow? Nothing changes until we both agree.", "Please state which version applies. Nothing changes until we both agree.", "Which do we follow?"],
      change: ["Please reply “Yes” to accept this change, or “No” to keep things as they are.", "Please reply “Yes” to approve this change, or “No” to keep the approved scope.", "Reply Yes or No."],
      approval: ["If it's right, reply “Approved”. If not, tell me what to change.", "Please reply “Approved”, or state the corrections needed.", "Reply “Approved” or send changes."],
      requirements: ["Please reply “Yes”, or correct the line that's wrong.", "Please reply “Confirmed”, or correct any item.", "Reply Yes, or correct."],
      kickoff: ["If anything has changed, tell me now.", "Please tell me of any change before work proceeds.", "Any changes?"],
      delivery: ["Please check it and reply “Received”, or tell me what's wrong.", "Please verify the delivery and confirm receipt, or report any problem.", "Please confirm receipt."],
      meeting: ["If I missed something, tell me.", "Please let me know if this record is incomplete or incorrect.", "Anything missing?"],
    },
  },
  hi: {
    hello: { friendly: (n) => `नमस्ते${n && ` ${n}`}!`, formal: (n) => (n ? `आदरणीय ${n},` : "नमस्कार,"), concise: (n) => `नमस्ते${n && ` ${n}`},` },
    sign: { friendly: "धन्यवाद,", formal: "सादर,", concise: "धन्यवाद," },
    none: "तय नहीं", was: "पहले", now: "अब", effect: "समय या कीमत पर असर", about: (t) => `प्रोजेक्ट: ${t}`,
    subject: { clarify: "कुछ सवाल", reply: "आपके मैसेज के बारे में", summary: "प्रोजेक्ट का सार", scope: "तय बातों में बदलाव", change: "बदलाव का अनुरोध", approval: "कृपया मंज़ूरी दें", requirements: "कृपया ज़रूरतें पक्की करें", kickoff: "काम की शुरुआत", delivery: "काम की डिलीवरी", meeting: "बातचीत का सार" },
    head: { confirmed: "पक्की बातें", questions: "सवाल", open: "अभी तय नहीं", ideas: "मेरे सुझाव, अभी मंज़ूर नहीं", changes: "क्या अलग है", give: "सौंपा जा रहा है", later: "अभी पूरा नहीं", decided: "क्या तय हुआ", next: "अगले कदम" },
    intro: {
      clarify: ["आगे बढ़ने से पहले कुछ बातें बता दीजिए।", "कृपया नीचे की बातें स्पष्ट करें।"],
      reply: ["आपके मैसेज के लिए धन्यवाद। मैंने यह समझा है।", "आपके संदेश के लिए धन्यवाद। मेरी समझ इस प्रकार है।"],
      summary: ["प्रोजेक्ट अभी यहाँ तक पहुँचा है।", "प्रोजेक्ट की वर्तमान स्थिति नीचे दी गई है।"],
      scope: ["आपका नया मैसेज तय बातों से कुछ जगह अलग है।", "नए संदेश और मंज़ूर दायरे में निम्न अंतर हैं।"],
      change: ["बदलाव नीचे लिखा है, ताकि हम एक ही सूची से चलें।", "मंज़ूर दायरे में प्रस्तावित बदलाव नीचे है।"],
      approval: ["कृपया देखकर बताइए कि यह सही है या नहीं।", "कृपया मंज़ूरी के लिए निम्न की जाँच करें।"],
      requirements: ["मैं पक्का करना चाहता हूँ कि आपकी ज़रूरतें सही समझी हैं।", "कृपया पुष्टि करें कि निम्न ज़रूरतें सही हैं।"],
      kickoff: ["मैं काम शुरू करने के लिए तैयार हूँ। इन बातों पर काम होगा।", "कार्य आरंभ किया जा रहा है। आधार इस प्रकार है।"],
      delivery: ["नीचे का काम आपको सौंपा जा रहा है।", "डिलीवरी का विवरण नीचे दिया गया है।"],
      meeting: ["आपके समय के लिए धन्यवाद। मैंने यह नोट किया।", "आपके समय के लिए धन्यवाद। हमारी चर्चा का विवरण इस प्रकार है।"],
    },
    ask: {
      clarify: ["छोटे जवाब भी चलेंगे।", "आपके उत्तर की प्रतीक्षा रहेगी।", "छोटे जवाब चलेंगे।"],
      reply: ["कुछ गलत हो तो बताइए।", "कोई त्रुटि हो तो कृपया बताएँ।", "गलती हो तो बताएँ।"],
      summary: ["कुछ गलत लगे तो बताइए।", "कोई सुधार हो तो कृपया बताएँ।", "कोई सुधार?"],
      scope: ["किसे मानें? दोनों की सहमति के बिना कुछ नहीं बदलेगा।", "कृपया बताएँ कि कौन सा लागू होगा। दोनों की सहमति के बिना कुछ नहीं बदलेगा।", "किसे मानें?"],
      change: ["बदलाव मंज़ूर हो तो “हाँ”, नहीं तो “नहीं” लिखें।", "कृपया “हाँ” या “नहीं” में अपना निर्णय दें।", "हाँ या नहीं?"],
      approval: ["सही हो तो “मंज़ूर” लिखें, नहीं तो बदलाव बताइए।", "कृपया “मंज़ूर” लिखें या आवश्यक सुधार बताएँ।", "“मंज़ूर” लिखें या बदलाव बताएँ।"],
      requirements: ["सही हो तो “हाँ” लिखें, या गलत लाइन सुधारें।", "कृपया पुष्टि करें या सुधार बताएँ।", "हाँ, या सुधार बताएँ।"],
      kickoff: ["कुछ बदला हो तो अभी बताइए।", "कार्य आगे बढ़ने से पहले कोई बदलाव हो तो बताएँ।", "कोई बदलाव?"],
      delivery: ["कृपया जाँचकर “मिल गया” लिखें, या दिक्कत बताएँ।", "कृपया जाँच कर प्राप्ति की पुष्टि करें।", "मिलने की पुष्टि करें।"],
      meeting: ["कुछ छूट गया हो तो बताइए।", "विवरण अधूरा या गलत हो तो कृपया बताएँ।", "कुछ छूटा?"],
    },
  },
  kn: {
    hello: { friendly: (n) => `ನಮಸ್ಕಾರ${n && ` ${n}`}!`, formal: (n) => (n ? `ಮಾನ್ಯ ${n},` : "ನಮಸ್ಕಾರ,"), concise: (n) => `ನಮಸ್ಕಾರ${n && ` ${n}`},` },
    sign: { friendly: "ಧನ್ಯವಾದಗಳು,", formal: "ಇಂತಿ,", concise: "ಧನ್ಯವಾದಗಳು," },
    none: "ನಿಗದಿಯಾಗಿಲ್ಲ", was: "ಮೊದಲು", now: "ಈಗ", effect: "ಸಮಯ ಅಥವಾ ಬೆಲೆಯ ಮೇಲೆ ಪರಿಣಾಮ", about: (t) => `ಪ್ರಾಜೆಕ್ಟ್: ${t}`,
    subject: { clarify: "ಕೆಲವು ಪ್ರಶ್ನೆಗಳು", reply: "ನಿಮ್ಮ ಸಂದೇಶದ ಬಗ್ಗೆ", summary: "ಪ್ರಾಜೆಕ್ಟ್ ಸಾರಾಂಶ", scope: "ಒಪ್ಪಿದ ವಿಷಯಗಳಲ್ಲಿ ಬದಲಾವಣೆ", change: "ಬದಲಾವಣೆಯ ಕೋರಿಕೆ", approval: "ದಯವಿಟ್ಟು ಒಪ್ಪಿಗೆ ನೀಡಿ", requirements: "ದಯವಿಟ್ಟು ಅಗತ್ಯಗಳನ್ನು ಖಚಿತಪಡಿಸಿ", kickoff: "ಕೆಲಸದ ಆರಂಭ", delivery: "ಕೆಲಸದ ಹಸ್ತಾಂತರ", meeting: "ಮಾತುಕತೆಯ ಸಾರಾಂಶ" },
    head: { confirmed: "ಖಚಿತವಾದವು", questions: "ಪ್ರಶ್ನೆಗಳು", open: "ಇನ್ನೂ ನಿರ್ಧಾರವಾಗಿಲ್ಲ", ideas: "ನನ್ನ ಸಲಹೆಗಳು, ಇನ್ನೂ ಒಪ್ಪಿಲ್ಲ", changes: "ಏನು ಬೇರೆಯಾಗಿದೆ", give: "ಹಸ್ತಾಂತರಿಸುತ್ತಿರುವುದು", later: "ಇನ್ನೂ ಮುಗಿದಿಲ್ಲ", decided: "ನಾವು ನಿರ್ಧರಿಸಿದ್ದು", next: "ಮುಂದಿನ ಹೆಜ್ಜೆಗಳು" },
    intro: {
      clarify: ["ಮುಂದುವರಿಯುವ ಮೊದಲು ಕೆಲವು ವಿಷಯಗಳನ್ನು ತಿಳಿಸಿ.", "ದಯವಿಟ್ಟು ಕೆಳಗಿನ ವಿಷಯಗಳನ್ನು ಸ್ಪಷ್ಟಪಡಿಸಿ."],
      reply: ["ನಿಮ್ಮ ಸಂದೇಶಕ್ಕೆ ಧನ್ಯವಾದ. ನಾನು ಹೀಗೆ ಅರ್ಥಮಾಡಿಕೊಂಡಿದ್ದೇನೆ.", "ನಿಮ್ಮ ಸಂದೇಶಕ್ಕೆ ಧನ್ಯವಾದಗಳು. ನನ್ನ ತಿಳುವಳಿಕೆ ಹೀಗಿದೆ."],
      summary: ["ಪ್ರಾಜೆಕ್ಟ್ ಈಗ ಇಲ್ಲಿಯವರೆಗೆ ಬಂದಿದೆ.", "ಪ್ರಾಜೆಕ್ಟ್‌ನ ಪ್ರಸ್ತುತ ಸ್ಥಿತಿ ಕೆಳಗಿದೆ."],
      scope: ["ನಿಮ್ಮ ಹೊಸ ಸಂದೇಶ ಒಪ್ಪಿದ ವಿಷಯಗಳಿಗಿಂತ ಕೆಲವೆಡೆ ಬೇರೆಯಾಗಿದೆ.", "ಹೊಸ ಸಂದೇಶ ಮತ್ತು ಒಪ್ಪಿದ ವ್ಯಾಪ್ತಿಯ ನಡುವೆ ಈ ವ್ಯತ್ಯಾಸಗಳಿವೆ."],
      change: ["ನಾವಿಬ್ಬರೂ ಒಂದೇ ಪಟ್ಟಿಯಿಂದ ಕೆಲಸ ಮಾಡಲು ಬದಲಾವಣೆಯನ್ನು ಬರೆದಿದ್ದೇನೆ.", "ಒಪ್ಪಿದ ವ್ಯಾಪ್ತಿಗೆ ಪ್ರಸ್ತಾವಿತ ಬದಲಾವಣೆ ಕೆಳಗಿದೆ."],
      approval: ["ಇದು ಸರಿಯಿದೆಯೇ ಎಂದು ನೋಡಿ ತಿಳಿಸಿ.", "ದಯವಿಟ್ಟು ಒಪ್ಪಿಗೆಗಾಗಿ ಕೆಳಗಿನದನ್ನು ಪರಿಶೀಲಿಸಿ."],
      requirements: ["ನಿಮ್ಮ ಅಗತ್ಯಗಳನ್ನು ಸರಿಯಾಗಿ ಅರ್ಥಮಾಡಿಕೊಂಡಿದ್ದೇನೆಯೇ ಎಂದು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ.", "ಕೆಳಗಿನ ಅಗತ್ಯಗಳು ಸರಿಯಾಗಿವೆ ಎಂದು ದಯವಿಟ್ಟು ಖಚಿತಪಡಿಸಿ."],
      kickoff: ["ನಾನು ಕೆಲಸ ಶುರುಮಾಡಲು ಸಿದ್ಧ. ಈ ವಿಷಯಗಳ ಮೇಲೆ ಕೆಲಸ ನಡೆಯುತ್ತದೆ.", "ಕೆಲಸ ಆರಂಭಿಸಲಾಗುತ್ತಿದೆ. ಅದರ ಆಧಾರ ಹೀಗಿದೆ."],
      delivery: ["ಕೆಳಗಿನ ಕೆಲಸವನ್ನು ನಿಮಗೆ ಒಪ್ಪಿಸುತ್ತಿದ್ದೇನೆ.", "ಹಸ್ತಾಂತರದ ವಿವರ ಕೆಳಗಿದೆ."],
      meeting: ["ನಿಮ್ಮ ಸಮಯಕ್ಕೆ ಧನ್ಯವಾದ. ನಾನು ಇದನ್ನು ಬರೆದುಕೊಂಡಿದ್ದೇನೆ.", "ನಿಮ್ಮ ಸಮಯಕ್ಕೆ ಧನ್ಯವಾದಗಳು. ನಮ್ಮ ಚರ್ಚೆಯ ವಿವರ ಹೀಗಿದೆ."],
    },
    ask: {
      clarify: ["ಚಿಕ್ಕ ಉತ್ತರಗಳೂ ಸಾಕು.", "ನಿಮ್ಮ ಉತ್ತರಗಳನ್ನು ನಿರೀಕ್ಷಿಸುತ್ತೇನೆ.", "ಚಿಕ್ಕ ಉತ್ತರ ಸಾಕು."],
      reply: ["ಏನಾದರೂ ತಪ್ಪಿದ್ದರೆ ತಿಳಿಸಿ.", "ಯಾವುದಾದರೂ ತಪ್ಪಿದ್ದರೆ ದಯವಿಟ್ಟು ತಿಳಿಸಿ.", "ತಪ್ಪಿದ್ದರೆ ತಿಳಿಸಿ."],
      summary: ["ಏನಾದರೂ ತಪ್ಪೆನಿಸಿದರೆ ತಿಳಿಸಿ.", "ತಿದ್ದುಪಡಿ ಇದ್ದರೆ ದಯವಿಟ್ಟು ತಿಳಿಸಿ.", "ತಿದ್ದುಪಡಿ ಇದೆಯೇ?"],
      scope: ["ಯಾವುದನ್ನು ಅನುಸರಿಸೋಣ? ಇಬ್ಬರೂ ಒಪ್ಪುವವರೆಗೆ ಏನೂ ಬದಲಾಗುವುದಿಲ್ಲ.", "ಯಾವುದು ಅನ್ವಯಿಸುತ್ತದೆ ಎಂದು ತಿಳಿಸಿ. ಇಬ್ಬರ ಒಪ್ಪಿಗೆ ಇಲ್ಲದೆ ಏನೂ ಬದಲಾಗುವುದಿಲ್ಲ.", "ಯಾವುದು?"],
      change: ["ಬದಲಾವಣೆ ಒಪ್ಪಿಗೆಯಾದರೆ “ಹೌದು”, ಇಲ್ಲದಿದ್ದರೆ “ಇಲ್ಲ” ಎಂದು ಬರೆಯಿರಿ.", "ದಯವಿಟ್ಟು “ಹೌದು” ಅಥವಾ “ಇಲ್ಲ” ಎಂದು ನಿಮ್ಮ ನಿರ್ಧಾರ ತಿಳಿಸಿ.", "ಹೌದು ಅಥವಾ ಇಲ್ಲ?"],
      approval: ["ಸರಿಯಿದ್ದರೆ “ಒಪ್ಪಿಗೆ” ಎಂದು ಬರೆಯಿರಿ, ಇಲ್ಲದಿದ್ದರೆ ಬದಲಾವಣೆ ತಿಳಿಸಿ.", "ದಯವಿಟ್ಟು “ಒಪ್ಪಿಗೆ” ನೀಡಿ ಅಥವಾ ತಿದ್ದುಪಡಿ ತಿಳಿಸಿ.", "“ಒಪ್ಪಿಗೆ” ಅಥವಾ ಬದಲಾವಣೆ ತಿಳಿಸಿ."],
      requirements: ["ಸರಿಯಿದ್ದರೆ “ಹೌದು” ಎನ್ನಿ, ಅಥವಾ ತಪ್ಪಾದ ಸಾಲನ್ನು ತಿದ್ದಿ.", "ದಯವಿಟ್ಟು ಖಚಿತಪಡಿಸಿ ಅಥವಾ ತಿದ್ದುಪಡಿ ತಿಳಿಸಿ.", "ಹೌದು, ಅಥವಾ ತಿದ್ದಿ."],
      kickoff: ["ಏನಾದರೂ ಬದಲಾಗಿದ್ದರೆ ಈಗಲೇ ತಿಳಿಸಿ.", "ಕೆಲಸ ಮುಂದುವರಿಯುವ ಮೊದಲು ಬದಲಾವಣೆ ಇದ್ದರೆ ತಿಳಿಸಿ.", "ಬದಲಾವಣೆ ಇದೆಯೇ?"],
      delivery: ["ಪರಿಶೀಲಿಸಿ “ತಲುಪಿದೆ” ಎಂದು ಬರೆಯಿರಿ, ಅಥವಾ ತೊಂದರೆ ತಿಳಿಸಿ.", "ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ ಸ್ವೀಕೃತಿಯನ್ನು ಖಚಿತಪಡಿಸಿ.", "ಸ್ವೀಕೃತಿ ತಿಳಿಸಿ."],
      meeting: ["ಏನಾದರೂ ಬಿಟ್ಟುಹೋಗಿದ್ದರೆ ತಿಳಿಸಿ.", "ವಿವರ ಅಪೂರ್ಣ ಅಥವಾ ತಪ್ಪಾಗಿದ್ದರೆ ದಯವಿಟ್ಟು ತಿಳಿಸಿ.", "ಏನಾದರೂ ಬಿಟ್ಟಿದೆಯೇ?"],
    },
  },
};

type Block = { head: string; lines: string[]; numbered?: boolean };
const lines = (s: string) => s.split("\n").map((x) => x.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim()).filter(Boolean);

/** The parts between the opening and the closing line, or why there is nothing to write. */
function blocks({ kind, tone, facts: f, meeting }: Input, t: Text): Block[] | string {
  const pair = (l: Line) => `${l.field}: ${l.value}`;
  const differ = (d: Difference) => `${d.field}: ${t.was} ${d.before || t.none}, ${t.now} ${d.after || t.none}`;
  const confirmed = { head: t.head.confirmed, lines: f.confirmed.map(pair) };
  const questions = { head: t.head.questions, lines: f.questions, numbered: true };
  const ideas = { head: t.head.ideas, lines: f.ideas.map(pair) };
  const open = { head: t.head.open, lines: f.open };
  switch (kind) {
    case "clarify":
      return f.questions.length ? [questions] : "There are no open questions to ask.";
    case "reply":
      return f.confirmed.length || f.questions.length ? [confirmed, questions] : "There is nothing to reply with yet.";
    case "summary":
      return f.confirmed.length || f.open.length ? [confirmed, open, ...(tone === "concise" ? [] : [ideas])] : "There is nothing to summarise yet.";
    case "scope":
      if (!f.scopeSaved) return "Save an approved scope first, on the Scope tab. Then differences show up here.";
      return f.changes.length ? [{ head: t.head.changes, lines: f.changes.map(differ), numbered: true }] : "Nothing differs from the approved scope.";
    case "change": {
      if (f.request) return [{ head: f.request.id, lines: f.request.rows.map(differ), numbered: true }, { head: t.effect, lines: f.request.effect ? [f.request.effect] : [] }];
      return f.changes.length ? [{ head: t.head.changes, lines: f.changes.map(differ), numbered: true }] : "There is no change to ask about. Try one in the simulator on the Scope tab.";
    }
    case "approval":
      return f.confirmed.length ? [confirmed, { head: t.head.give, lines: f.deliverables.map((d) => d.name) }, open] : "Nothing is confirmed yet, so there is nothing to approve.";
    case "requirements":
      return f.confirmed.length ? [{ ...confirmed, numbered: true }] : "Nothing is confirmed yet.";
    case "kickoff":
      return f.confirmed.length ? [confirmed, { head: t.head.give, lines: f.deliverables.map((d) => d.name) }, open] : "Nothing is confirmed yet, so it is too early to start.";
    case "delivery": {
      const done = f.deliverables.filter((d) => d.done).map((d) => d.name);
      return done.length ? [{ head: t.head.give, lines: done }, { head: t.head.later, lines: f.deliverables.filter((d) => !d.done).map((d) => d.name) }] : "Nothing is marked done yet. Tick the work on the Delivery tab first.";
    }
    case "meeting": {
      const decided = lines(meeting.decided);
      const next = lines(meeting.next);
      return decided.length || next.length ? [{ head: t.head.decided, lines: decided }, { head: t.head.next, lines: next }, open] : "Write what you decided, or the next steps, in the boxes above.";
    }
  }
}

export function compose(input: Input): Draft {
  const { kind, format, tone, language, facts } = input;
  const t = TEXT[language];
  const body = blocks(input, t);
  if (typeof body === "string") return { empty: body };
  // WhatsApp shows *text* in bold.
  const head = (h: string) => (format === "whatsapp" ? `*${h.replace(/\*/g, "")}*` : `${h}:`);
  const part = (b: Block) => [head(b.head), ...b.lines.map((l, i) => `${b.numbered ? `${i + 1}.` : "-"} ${l}`)].join("\n");
  const formal = tone === "formal" ? 1 : 0;
  const title = facts.title.trim();
  const date = kind === "meeting" && input.meeting.date ? ` (${input.meeting.date})` : "";
  const subject = `${t.subject[kind]}${title ? `: ${title}` : ""}${date}`;
  const out = [
    t.hello[tone](input.clientName.trim()),
    tone === "concise" ? `${t.subject[kind]}${date}.` : t.intro[kind][formal],
    ...(tone !== "concise" && format === "whatsapp" && title ? [t.about(title)] : []),
    ...body.filter((b) => b.lines.length).map(part),
    t.ask[kind][tone === "concise" ? 2 : formal],
  ];
  const name = input.yourName.trim();
  if (format === "email") out.push(`${t.sign[tone]}${name ? `\n${name}` : ""}`);
  else if (name) out.push(name);
  return { subject: format === "email" ? subject : "", body: out.join("\n\n") };
}
