import type { DecisionId } from "./engine/checklist";
import type { Category } from "./project";
import type { Check, RiskPattern, Template, TemplateLink } from "./template";

// The built-in project types. This is general knowledge about projects, written by us. It was not measured on real ones.
// The Hindi and Kannada questions were drafted with AI. A fluent speaker should check them.

type Level = Check["level"];
const c = (id: string, decision: DecisionId, level: Level, field: string, words: string, question: [en: string, hi: string, kn: string], why: string, risk: string, action: string, on = true): Check => ({
  id: `t-${id}`, decision, level, field, words: words.split(", "), question: { en: question[0], hi: question[1], kn: question[2] }, why, risk, action, on,
});
const off = (x: Check): Check => ({ ...x, on: false });

const roles = c("roles", "features", "important", "User roles", "admin, staff, manager, role, employee, cashier",
  ["Who will use it, and what may each person see or change?", "इसे कौन-कौन इस्तेमाल करेगा, और कौन क्या देख या बदल सकता है?", "ಇದನ್ನು ಯಾರು ಬಳಸುತ್ತಾರೆ, ಮತ್ತು ಯಾರು ಏನನ್ನು ನೋಡಬಹುದು ಅಥವಾ ಬದಲಾಯಿಸಬಹುದು?"],
  "Each kind of user needs their own screens and rights.", "Nobody has said who may see or change what", "List each kind of user and what they may do.");
const signin = c("signin", "features", "important", "Signing in", "login, log in, sign in, sign up, otp, password",
  ["How should people sign in: phone number, email or a company account?", "लोग कैसे लॉग इन करें: फ़ोन नंबर, ईमेल या कंपनी के अकाउंट से?", "ಜನರು ಹೇಗೆ ಲಾಗಿನ್ ಆಗಬೇಕು: ಫೋನ್ ಸಂಖ್ಯೆ, ಇಮೇಲ್ ಅಥವಾ ಕಂಪನಿಯ ಖಾತೆ?"],
  "It decides how accounts and lost passwords work.", "Nobody has said how people sign in", "Agree on one way to sign in, and on what happens if somebody loses access.");
const oldData = c("old-data", "clientTasks", "important", "Existing data", "excel, spreadsheet, google sheets, old data, existing data, old records",
  ["Is there old data to move in, and in which form is it?", "क्या पुराना डेटा इसमें डालना है, और वह किस रूप में है?", "ಹಳೆಯ ಮಾಹಿತಿಯನ್ನು ಇದಕ್ಕೆ ಸೇರಿಸಬೇಕೇ, ಮತ್ತು ಅದು ಯಾವ ರೂಪದಲ್ಲಿದೆ?"],
  "Cleaning and moving old data is often forgotten work.", "Old data may have to be moved, and nobody has mentioned it", "Ask for a small sample of the data before you give a price.");
const systems = c("systems", "integrations", "important", "Systems to connect", "tally, erp, crm, api, integrate, integration, connect",
  ["Which systems must it exchange data with, if any?", "क्या इसे किसी दूसरे सिस्टम से डेटा लेना या देना है? किससे?", "ಇದು ಬೇರೆ ಯಾವ ಸಿಸ್ಟಮ್‌ಗಳೊಂದಿಗೆ ಮಾಹಿತಿ ಹಂಚಿಕೊಳ್ಳಬೇಕು?"],
  "Each connection needs access, and depends on somebody else.", "Other systems may have to be connected", "Ask for the names of the systems, and who can give access.");
const support = c("support", "builderTasks", "optional", "Help after launch", "maintenance, support, after launch, amc",
  ["What help do you expect after launch, and for how long?", "लॉन्च के बाद कैसी मदद चाहिए, और कब तक?", "ಬಿಡುಗಡೆಯ ನಂತರ ಯಾವ ಸಹಾಯ ಬೇಕು, ಮತ್ತು ಎಷ್ಟು ಸಮಯ?"],
  "Without an end date, small fixes can go on for ever.", "There is no end date for help after launch", "Write down what is included, and until when.");
const privacy = c("privacy", "constraints", "important", "Personal data", "privacy, personal data, consent, confidential, patient data, medical records",
  ["Will it hold personal data, and who may see it?", "क्या इसमें लोगों की निजी जानकारी होगी, और उसे कौन देख सकता है?", "ಇದರಲ್ಲಿ ಜನರ ವೈಯಕ್ತಿಕ ಮಾಹಿತಿ ಇರುತ್ತದೆಯೇ, ಮತ್ತು ಅದನ್ನು ಯಾರು ನೋಡಬಹುದು?"],
  "There are laws about personal data, and they change the design.", "Personal data may be involved, and nobody has mentioned it", "Ask what data is stored. For the legal side, ask somebody who knows the law.");
const audience = c("audience", "objective", "important", "Who it is for", "audience, target group, target customers, our customers, students, parents, families, young people",
  ["Who should this speak to? Age, place or interests help.", "यह किन लोगों के लिए है? उम्र, जगह या रुचि बताएँ।", "ಇದು ಯಾರಿಗಾಗಿ? ವಯಸ್ಸು, ಸ್ಥಳ ಅಥವಾ ಆಸಕ್ತಿ ತಿಳಿಸಿ."],
  "The right style depends on who will look at it.", "Nobody has said who this is for", "Ask the client to describe one typical customer.");
const ownership = c("ownership", "constraints", "important", "Ownership", "ownership, copyright, trademark, own the rights",
  ["Who should own the final design, and do you plan to register it as a trademark?", "फ़ाइनल डिज़ाइन का मालिक कौन होगा, और क्या आप इसे ट्रेडमार्क कराना चाहते हैं?", "ಅಂತಿಮ ವಿನ್ಯಾಸದ ಮಾಲೀಕತ್ವ ಯಾರದು, ಮತ್ತು ಅದನ್ನು ಟ್ರೇಡ್‌ಮಾರ್ಕ್ ಮಾಡುವ ಯೋಚನೆ ಇದೆಯೇ?"],
  "It decides which fonts and images you may use.", "Nobody has said who owns the final design", "Agree on it in writing. For trademarks, ask somebody who knows the law.");
const printUse = c("print", "constraints", "important", "Print or screen", "print, printed, printing, online, instagram, social media, signboard",
  ["Will it be printed, shown on a screen, or both? Who prints it?", "यह छपेगा, स्क्रीन पर दिखेगा, या दोनों? छपाई कौन करेगा?", "ಇದನ್ನು ಮುದ್ರಿಸಲಾಗುತ್ತದೆಯೇ, ಪರದೆಯಲ್ಲಿ ತೋರಿಸಲಾಗುತ್ತದೆಯೇ, ಅಥವಾ ಎರಡೂ? ಯಾರು ಮುದ್ರಿಸುತ್ತಾರೆ?"],
  "Print needs other colours, sizes and files than a screen.", "Nobody has said where it will be used", "Ask where it will be used before you choose colours and sizes.");
const concepts = c("concepts", "quantities", "important", "Number of ideas", "concepts, options, ideas, drafts, versions",
  ["How many different ideas would you like to see first?", "आप पहले कितने अलग-अलग आइडिया देखना चाहेंगे?", "ಮೊದಲು ಎಷ್ಟು ಬೇರೆ ಬೇರೆ ಐಡಿಯಾಗಳನ್ನು ನೋಡಲು ಬಯಸುತ್ತೀರಿ?"],
  "Each new idea is a design of its own.", "There is no limit on the number of ideas", "Agree on a number, such as three.");
const finalFiles = c("files", "delivery", "important", "Final files", "svg, png, pdf, vector, source file, ai file, psd, figma",
  ["Which files do you need at the end, and do you need the editable ones?", "आख़िर में कौन सी फ़ाइलें चाहिए, और क्या एडिट होने वाली फ़ाइलें भी चाहिए?", "ಕೊನೆಯಲ್ಲಿ ಯಾವ ಫೈಲ್‌ಗಳು ಬೇಕು, ಮತ್ತು ಬದಲಾಯಿಸಬಹುದಾದ ಫೈಲ್‌ಗಳೂ ಬೇಕೇ?"],
  "Editable files are often expected, but not mentioned.", "Nobody has said which files are handed over", "Write down the formats, and whether editable files are included.");
const reports = c("reports", "builderTasks", "optional", "Reports", "report, monthly report, weekly report, analytics",
  ["Which results should we report, and how often?", "हमें कौन से नतीजे बताने हैं, और कितनी बार?", "ನಾವು ಯಾವ ಫಲಿತಾಂಶಗಳನ್ನು ತಿಳಿಸಬೇಕು, ಮತ್ತು ಎಷ್ಟು ಬಾರಿ?"],
  "Reports take time in every single month.", "Nobody has said which reports are expected", "Agree on the numbers, and on how often you send them.");

const link = (from: string, to: string, kind: TemplateLink["kind"], why: string): TemplateLink => ({ from, to, kind, why });
const sign = (severity: RiskPattern["severity"], title: string, words: string, why: string, action: string): RiskPattern => ({ title, words: words.split(", "), why, action, severity });
const BIG = sign("high", "The client compares it with a very large product", "like amazon, like flipkart, like uber, like swiggy, like zomato, like airbnb, like facebook, like instagram, like netflix", "Products like these are built by very large teams over many years.", "Ask which two or three parts they like, and agree on those only.");
const PROMISE = sign("high", "The client expects a guaranteed result", "guarantee, guaranteed, first on google, top of google, rank first, go viral, sure results", "Nobody can promise what a search engine or the public will do.", "Agree on the work you will do, not on a result that others decide.");
const PERFECT = sign("high", "The client expects it to be always right", "100%, always right, never wrong, no mistakes, fully accurate, perfect", "Software that learns from data makes mistakes.", "Agree on how often it may be wrong, and on what happens then.");
const COPY = sign("medium", "The client asks for something that looks like another brand", "same as, copy of, exactly like, just like, similar to", "Copying another brand can cause legal trouble.", "Ask what they like about it, and design something of your own.");
const ENDLESS = sign("medium", "The client expects unlimited work", "unlimited, as many as needed, until we like it, until i like it", "There is no point at which the work ends.", "Agree on a number of rounds, and on what happens after that.");
const FOUND = sign("medium", "Photos or music may belong to somebody else", "from google, from the internet, from youtube, any song", "Most pictures and songs online can't be used freely.", "Use your own, or ones with a licence.");
const RUSH = sign("medium", "The client asks for it at once", "today, tomorrow, tonight, in two days, by evening", "There may be no time left to check the work.", "Agree on what is left out if the date can't move.");

type Seed = Omit<Template, "detect" | "skip" | "rename"> & Partial<Pick<Template, "skip" | "rename">>;
const make = (t: Seed): Template => ({ detect: [], skip: [], rename: [], ...t });
const t = (id: string, name: string, base: Category, about: string, rest: Omit<Seed, "id" | "name" | "base" | "about">): Template => make({ id, name, base, about, ...rest });

export const BUILT_IN: Template[] = [
  t("website", "Website", "website", "A site that people read: a business site, a portfolio, a landing page or a blog.", {
    checks: [
      c("editing", "builderTasks", "optional", "Changes after launch", "update it myself, edit it myself, change it myself, admin panel", ["Who will change the text and photos after launch?", "लॉन्च के बाद टेक्स्ट और फोटो कौन बदलेगा?", "ಬಿಡುಗಡೆಯ ನಂತರ ಪಠ್ಯ ಮತ್ತು ಫೋಟೋಗಳನ್ನು ಯಾರು ಬದಲಾಯಿಸುತ್ತಾರೆ?"], "If the client changes it, they need an easy editor.", "Nobody has said who updates the site later", "Ask it before you choose the tool.", false),
      c("languages", "quality", "optional", "Languages", "hindi, kannada, english, languages, bilingual", ["In which languages should the site be?", "वेबसाइट किन भाषाओं में चाहिए?", "ವೆಬ್‌ಸೈಟ್ ಯಾವ ಭಾಷೆಗಳಲ್ಲಿ ಬೇಕು?"], "Each language means all the text once more.", "More than one language may be needed", "Agree on the languages, and on who translates.", false),
      c("old-site", "constraints", "optional", "The old website", "old website, current website, existing website, redesign", ["Do you have a website now, and what must be kept from it?", "क्या अभी कोई वेबसाइट है, और उसमें से क्या रखना है?", "ಈಗ ವೆಬ್‌ಸೈಟ್ ಇದೆಯೇ, ಮತ್ತು ಅದರಿಂದ ಏನನ್ನು ಉಳಿಸಿಕೊಳ್ಳಬೇಕು?"], "Old pages, links and email addresses can break.", "An old site may have to be moved", "Ask for the address and the login of the old site.", false),
    ],
    deliverables: ["Finished website", "Short guide for making changes", "Backup of the site"],
    links: [link("style", "objective", "content", "The goal decides what the look must do."), link("t-editing", "technology", "technical", "Not every tool is easy for the client."), link("t-languages", "text", "content", "The text must exist before it can be translated.")],
    criteria: [{ for: "style", text: "The client has approved the design of one page before the other pages are built." }, { for: "t-editing", text: "The client has changed one text and one photo without our help." }, { for: "t-languages", text: "A person who speaks each language has read every page." }, { for: "t-old-site", text: "Every page that was agreed on has moved, and the old addresses still work." }],
    patterns: [BIG, PROMISE, FOUND],
  }),
  t("mobile", "Mobile app", "app", "An app that people install on a phone.", {
    checks: [
      c("platforms", "technology", "critical", "Android, iPhone or both", "android, iphone, ios, play store, app store", ["Should it work on Android, on iPhone or on both?", "यह Android पर चाहिए, iPhone पर, या दोनों पर?", "ಇದು Android, iPhone ಅಥವಾ ಎರಡರಲ್ಲೂ ಬೇಕೇ?"], "Two systems mean more building and more testing.", "Nobody has said which phones it must work on", "Settle this before you give a price."),
      c("notifications", "features", "optional", "Notifications", "notification, reminder, alert", ["When should the app send a notification?", "ऐप कब नोटिफ़िकेशन भेजे?", "ಆ್ಯಪ್ ಯಾವಾಗ ನೋಟಿಫಿಕೇಶನ್ ಕಳುಹಿಸಬೇಕು?"], "Each message needs a rule for when it is sent.", "Notifications may be expected", "List each message, and when it is sent."),
      c("offline", "quality", "optional", "Use without internet", "offline, without internet, no internet", ["Must any part work without internet?", "क्या कोई हिस्सा बिना इंटरनेट के चलना चाहिए?", "ಯಾವುದಾದರೂ ಭಾಗ ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದೆ ಕೆಲಸ ಮಾಡಬೇಕೇ?"], "Working offline changes how the whole app stores data.", "The app may have to work without internet", "Ask it early. It is hard to add later."),
      support,
    ],
    deliverables: ["App ready for the store", "Store text and screenshots", "Source code"],
    links: [link("hosting", "t-platforms", "delivery", "Each store needs its own account."), link("testing", "t-platforms", "technical", "You test on the phones that the app must support."), link("quality", "t-platforms", "technical", "Speed and size differ on each system.")],
    criteria: [{ for: "t-platforms", text: "The app installs and opens on one real phone of each agreed kind." }, { for: "t-notifications", text: "Each agreed notification arrives on a test phone at the right moment." }, { for: "t-offline", text: "The agreed parts still work in flight mode." }, { for: "style", text: "The client has approved the design of three main screens before the rest is built." }],
    patterns: [BIG, PERFECT, sign("medium", "The store decides when the app goes live", "launch day, go live on, live by", "Apple and Google check every app first, and can refuse it.", "Plan extra days for the store's check, and don't promise the exact day.")],
  }),
  t("web-app", "Web application", "software", "Software that people use in a browser, such as a portal or a booking system.", {
    skip: ["images", "text"],
    checks: [roles, signin, oldData, systems, off(privacy), off(support)],
    deliverables: ["Finished web application", "Source code", "Guide for the administrator"],
    links: [link("t-signin", "t-roles", "technical", "The roles decide who needs an account."), link("hosting", "t-old-data", "technical", "The amount of data decides where it can run."), link("t-privacy", "t-old-data", "content", "You must know the data before you can protect it.")],
    criteria: [{ for: "t-roles", text: "A test user of each role sees only what that role may see." }, { for: "t-signin", text: "A new user can sign in, sign out and get back in after losing the password." }, { for: "t-old-data", text: "The number of records after the move is the same as before, and ten of them were checked one by one." }, { for: "t-systems", text: "One test record goes to each connected system and comes back correctly." }],
    patterns: [BIG, PERFECT],
  }),
  t("software", "Software", "software", "Business software, a desktop program or an internal tool.", {
    skip: ["images", "text", "style"],
    checks: [
      c("where", "technology", "critical", "Where it must run", "windows, mac, linux, laptop, desktop, computer, server, cloud", ["On which computers must it run, and is internet always there?", "यह किन कंप्यूटरों पर चलना चाहिए, और क्या इंटरनेट हमेशा रहता है?", "ಇದು ಯಾವ ಕಂಪ್ಯೂಟರ್‌ಗಳಲ್ಲಿ ಚಲಿಸಬೇಕು, ಮತ್ತು ಇಂಟರ್ನೆಟ್ ಯಾವಾಗಲೂ ಇರುತ್ತದೆಯೇ?"], "It decides how the software is built and installed.", "Nobody has said where the software must run", "Ask which computers they have before you choose the tools."),
      roles, oldData, systems, off(support),
      c("today", "objective", "important", "How it is done today", "today we, right now we, currently, by hand, manually, on paper", ["How do you do this work today, and what is the biggest problem?", "अभी यह काम कैसे होता है, और सबसे बड़ी दिक्कत क्या है?", "ಈಗ ಈ ಕೆಲಸವನ್ನು ಹೇಗೆ ಮಾಡುತ್ತೀರಿ, ಮತ್ತು ದೊಡ್ಡ ಸಮಸ್ಯೆ ಏನು?"], "It shows what the software must do better.", "We don't know how the work is done today", "Watch one person do the work once."),
    ],
    deliverables: ["Installed software", "Source code", "User guide", "Training for the team"],
    links: [link("t-roles", "t-today", "basis", "The way they work now shows who does what."), link("hosting", "t-where", "technical", "You need to know the computers first."), link("t-systems", "t-where", "technical", "Some connections only work in one place.")],
    criteria: [{ for: "t-where", text: "The software installs and opens on one computer that the client uses every day." }, { for: "t-roles", text: "A test user of each role sees only what that role may see." }, { for: "t-old-data", text: "The number of records after the move is the same as before, and ten of them were checked one by one." }, { for: "t-systems", text: "One test record goes to each connected system and comes back correctly." }, { for: "builderTasks", text: "One person from the client's team has done the whole task alone after the training." }],
    patterns: [PERFECT, sign("high", "The client wants to replace everything at once", "replace everything, whole system, entire business, all departments, everything in one", "Large changes in one step often fail or take much longer.", "Suggest one department or one task first.")],
  }),
  t("ui-ux", "UI/UX design", "design", "The design of screens for an app or a site, without building it.", {
    skip: ["images"],
    rename: [{ id: "pages", field: "Screens to design", question: { en: "Which screens should we design, and for phone, laptop or both?", hi: "हमें कौन सी स्क्रीन डिज़ाइन करनी हैं, और फ़ोन के लिए, लैपटॉप के लिए या दोनों के लिए?", kn: "ನಾವು ಯಾವ ಸ್ಕ್ರೀನ್‌ಗಳನ್ನು ವಿನ್ಯಾಸಗೊಳಿಸಬೇಕು, ಮತ್ತು ಫೋನ್, ಲ್ಯಾಪ್‌ಟಾಪ್ ಅಥವಾ ಎರಡಕ್ಕೂ?" } }],
    checks: [
      audience,
      c("prototype", "deliverables", "important", "Clickable prototype", "prototype, clickable, mockup, wireframe", ["Do you need a version you can click through, or only pictures of the screens?", "क्या आपको क्लिक करके देखने वाला नमूना चाहिए, या सिर्फ़ स्क्रीन की तस्वीरें?", "ನಿಮಗೆ ಕ್ಲಿಕ್ ಮಾಡಿ ನೋಡಬಹುದಾದ ಮಾದರಿ ಬೇಕೇ, ಅಥವಾ ಸ್ಕ್ರೀನ್‌ಗಳ ಚಿತ್ರಗಳು ಸಾಕೇ?"], "A clickable version takes much more time.", "A clickable version may be expected", "Agree on it before you give a price."),
      finalFiles,
      c("builder", "constraints", "important", "Who builds it", "developer, our team, dev team, react, flutter", ["Who will build it from our design, and what do they need from us?", "हमारे डिज़ाइन से इसे कौन बनाएगा, और उन्हें हमसे क्या चाहिए?", "ನಮ್ಮ ವಿನ್ಯಾಸದಿಂದ ಇದನ್ನು ಯಾರು ತಯಾರಿಸುತ್ತಾರೆ, ಮತ್ತು ಅವರಿಗೆ ನಮ್ಮಿಂದ ಏನು ಬೇಕು?"], "The builder needs sizes, colours and rules, not only pictures.", "Nobody has said who builds it from the design", "Talk to the developer once before you start."),
      c("user-test", "testing", "optional", "Testing with users", "usability, user testing, user research, test with users", ["Should we test the design with real users, and who finds them?", "क्या असली लोगों के साथ डिज़ाइन जाँचना है, और उन्हें कौन ढूँढेगा?", "ನಿಜವಾದ ಬಳಕೆದಾರರೊಂದಿಗೆ ವಿನ್ಯಾಸವನ್ನು ಪರೀಕ್ಷಿಸಬೇಕೇ, ಮತ್ತು ಅವರನ್ನು ಯಾರು ಹುಡುಕುತ್ತಾರೆ?"], "Finding people to test with takes time.", "Tests with users may be expected", "Agree on the number of people, and on who invites them.", false),
    ],
    deliverables: ["Design of every screen", "Clickable prototype", "Colours, fonts and buttons in one file"],
    links: [link("t-prototype", "pages", "delivery", "You need the list of screens first."), link("style", "t-audience", "content", "The look must fit the people who use it."), link("t-files", "t-builder", "delivery", "The developer decides which files are useful."), link("t-user-test", "t-prototype", "technical", "People test the clickable version.")],
    criteria: [{ for: "t-prototype", text: "A person who has never seen it can finish the main task in the prototype without help." }, { for: "t-files", text: "The developer has opened the design file and has every size, colour and font." }, { for: "style", text: "The client has approved two screens before the rest are designed." }, { for: "t-user-test", text: "The agreed number of people did the main task, and every problem is written down." }],
    patterns: [COPY, ENDLESS, sign("medium", "The client may expect a finished product", "working app, ready to use, live app, launch it", "A design can't be installed or used.", "Say clearly that building it isn't included.")],
  }),
  t("graphic", "Graphic design", "design", "Posters, flyers, packaging, banners and social media pictures.", {
    checks: [printUse, audience, finalFiles, c("brand-rules", "constraints", "optional", "Brand rules", "brand colours, brand colors, brand guidelines, brand book, our colours, our colors", ["Do you have a logo, colours or fonts we must use?", "क्या कोई लोगो, रंग या फ़ॉन्ट हैं जो हमें इस्तेमाल करने हैं?", "ನಾವು ಬಳಸಲೇಬೇಕಾದ ಲೋಗೋ, ಬಣ್ಣ ಅಥವಾ ಫಾಂಟ್ ಇದೆಯೇ?"], "A design that breaks the brand has to be done again.", "Brand rules may exist, and nobody has mentioned them", "Ask for the logo and the colours before the first draft.")],
    deliverables: ["Final design", "File for the printer", "Versions for social media"],
    links: [link("pages", "t-print", "technical", "Print and screen use different sizes."), link("t-files", "t-print", "delivery", "The printer needs other files than a screen."), link("style", "t-audience", "content", "The look must fit the people who see it.")],
    criteria: [{ for: "t-print", text: "One test print, or one test on a phone, shows the right colours and no cut-off text." }, { for: "t-files", text: "The client or the printer has opened every final file." }, { for: "t-brand-rules", text: "The logo, colours and fonts are the ones that the client sent." }, { for: "style", text: "The client has chosen one of the first drafts in writing." }],
    patterns: [COPY, ENDLESS, FOUND, RUSH],
  }),
  t("logo", "Logo design", "design", "One logo, with the files to use it everywhere.", {
    skip: ["images", "text"],
    checks: [
      c("name", "constraints", "critical", "Exact name on the logo", "the name is, our name is, called, named, tagline, slogan", ["What exactly should the logo say? Please write it with capitals and spaces, as you want it.", "लोगो पर ठीक-ठीक क्या लिखना है? कृपया वैसे ही लिखें जैसा आपको चाहिए।", "ಲೋಗೋದಲ್ಲಿ ನಿಖರವಾಗಿ ಏನು ಬರೆಯಬೇಕು? ನಿಮಗೆ ಬೇಕಾದಂತೆಯೇ ಬರೆದು ಕಳುಹಿಸಿ."], "A wrong letter means doing the whole logo again.", "We don't have the exact name for the logo", "Get the name in writing, and copy it from there."),
      concepts, printUse, finalFiles, off(ownership),
    ],
    deliverables: ["Final logo", "Version in one colour", "Small version for phones", "Editable logo file"],
    links: [link("t-concepts", "t-name", "content", "You need the name before you can draw."), link("t-files", "t-print", "delivery", "A signboard needs other files than a website.")],
    criteria: [{ for: "t-name", text: "The name on the logo is letter for letter what the client wrote." }, { for: "t-concepts", text: "The client has seen the agreed number of ideas and chosen one in writing." }, { for: "t-print", text: "The logo can still be read at the size of a phone icon and in one colour." }, { for: "t-files", text: "The client has opened every agreed file." }],
    patterns: [COPY, ENDLESS, RUSH],
  }),
  t("branding", "Branding", "design", "A whole brand: logo, colours, fonts and how to use them.", {
    skip: ["images"],
    checks: [
      c("values", "objective", "critical", "What the brand stands for", "values, mission, stands for, personality, our story", ["Which three words should people think of when they see your brand?", "आपका ब्रांड देखकर लोगों के मन में कौन से तीन शब्द आने चाहिए?", "ನಿಮ್ಮ ಬ್ರ್ಯಾಂಡ್ ನೋಡಿದಾಗ ಜನರಿಗೆ ಯಾವ ಮೂರು ಪದಗಳು ನೆನಪಾಗಬೇಕು?"], "Every choice of colour and font follows from this.", "Nobody has said what the brand stands for", "Agree on three words before the first design."),
      audience,
      c("items", "deliverables", "important", "Where the brand is used", "visiting card, business card, letterhead, packaging, signboard, uniform, social media, menu card", ["On which things will the brand appear? For example cards, packaging or a signboard.", "ब्रांड किन चीज़ों पर दिखेगा? जैसे कार्ड, पैकेजिंग या बोर्ड।", "ಬ್ರ್ಯಾಂಡ್ ಯಾವ ವಸ್ತುಗಳ ಮೇಲೆ ಕಾಣಿಸುತ್ತದೆ? ಉದಾಹರಣೆಗೆ ಕಾರ್ಡ್, ಪ್ಯಾಕೇಜಿಂಗ್ ಅಥವಾ ಬೋರ್ಡ್."], "Each item is a design of its own.", "Nobody has listed what must be designed", "Make a full list, with a number for each item."),
      c("keep", "constraints", "important", "What must stay", "existing logo, current logo, old logo, rebrand, keep the", ["Is there anything from your current look that must stay?", "क्या आपके मौजूदा लुक में से कुछ रखना ज़रूरी है?", "ನಿಮ್ಮ ಈಗಿನ ವಿನ್ಯಾಸದಲ್ಲಿ ಉಳಿಸಿಕೊಳ್ಳಲೇಬೇಕಾದದ್ದು ಏನಾದರೂ ಇದೆಯೇ?"], "Customers may already know the old look.", "Parts of the old look may have to stay", "Ask for everything they use now."),
      finalFiles, off(ownership),
    ],
    deliverables: ["Logo in all versions", "Brand guide with colours and fonts", "Design for cards and letters", "Social media pictures"],
    links: [link("style", "t-values", "content", "The look must show what the brand stands for."), link("t-items", "t-values", "basis", "The brand comes before the things it is printed on."), link("t-files", "t-items", "delivery", "Each item needs its own files.")],
    criteria: [{ for: "t-values", text: "The client has agreed in writing to the words that describe the brand." }, { for: "t-items", text: "Every item on the agreed list has a final design." }, { for: "t-files", text: "Somebody outside the team has made one new design with only the brand guide." }, { for: "t-keep", text: "Everything that had to stay is still there." }],
    patterns: [COPY, ENDLESS],
  }),
  t("marketing", "Digital marketing", "content", "Ads, social media, search and email campaigns.", {
    rename: [{ id: "pages", field: "Number of posts and ads", question: { en: "How many posts or ads do you need each month?", hi: "हर महीने कितनी पोस्ट या विज्ञापन चाहिए?", kn: "ಪ್ರತಿ ತಿಂಗಳು ಎಷ್ಟು ಪೋಸ್ಟ್ ಅಥವಾ ಜಾಹೀರಾತುಗಳು ಬೇಕು?" } }],
    checks: [
      c("result", "objective", "critical", "The result to reach", "leads, sales, followers, enquiries, sign-ups, bookings, more customers", ["What should the campaign bring: enquiries, sales or followers? How many would be good?", "इस अभियान से क्या मिलना चाहिए: पूछताछ, बिक्री या फ़ॉलोअर? कितने अच्छे रहेंगे?", "ಈ ಪ್ರಚಾರದಿಂದ ಏನು ಸಿಗಬೇಕು: ವಿಚಾರಣೆಗಳು, ಮಾರಾಟ ಅಥವಾ ಫಾಲೋವರ್‌ಗಳು? ಎಷ್ಟು ಆದರೆ ಚೆನ್ನ?"], "You can't plan ads without knowing what they are for.", "Nobody has said what the campaign must reach", "Agree on one number to watch, without promising it."),
      c("channels", "deliverables", "critical", "Channels", "instagram, facebook, google ads, youtube, whatsapp, linkedin, seo, email campaign", ["Where should we be active: Instagram, Google, email or somewhere else?", "हमें कहाँ काम करना है: Instagram, Google, ईमेल या कहीं और?", "ನಾವು ಎಲ್ಲಿ ಕೆಲಸ ಮಾಡಬೇಕು: Instagram, Google, ಇಮೇಲ್ ಅಥವಾ ಬೇರೆಡೆ?"], "Each channel needs its own work every week.", "Nobody has said which channels to use", "Start with one or two."),
      c("ad-money", "constraints", "critical", "Money for the ads", "ad budget, ads budget, ad spend, spend on ads, boost", ["How much will you pay for the ads themselves, on top of our work?", "हमारे काम के अलावा, सिर्फ़ विज्ञापनों पर कितना खर्च करेंगे?", "ನಮ್ಮ ಕೆಲಸದ ಹೊರತಾಗಿ, ಜಾಹೀರಾತುಗಳಿಗೆ ಮಾತ್ರ ಎಷ್ಟು ಖರ್ಚು ಮಾಡುತ್ತೀರಿ?"], "Clients often think that the price includes the ads.", "The client may think that the price includes the ads", "Write the two amounts down separately."),
      audience,
      c("access", "clientTasks", "important", "Access to the accounts", "ad account, business manager, page access, our page, our account", ["Do you have the accounts already, and who can give us access?", "क्या अकाउंट पहले से हैं, और हमें एक्सेस कौन दे सकता है?", "ಖಾತೆಗಳು ಈಗಾಗಲೇ ಇವೆಯೇ, ಮತ್ತು ನಮಗೆ ಯಾರು ಅನುಮತಿ ಕೊಡಬಹುದು?"], "Nothing can start before the access works.", "Access to the accounts isn't settled", "Ask for access as a helper, never for a password."),
      reports,
    ],
    deliverables: ["Plan for the first month", "Posts and ads", "Monthly report"],
    links: [link("t-channels", "t-result", "basis", "The goal decides where you should be."), link("t-ad-money", "t-channels", "approval", "Each channel has its own prices."), link("t-access", "t-channels", "service", "You need access to the channels you chose."), link("pages", "t-channels", "content", "Each channel needs its own kind of post.")],
    criteria: [{ for: "t-result", text: "The agreed number is measured every month and shown in the report. It is not a promise." }, { for: "t-channels", text: "The agreed number of posts or ads was published on each channel." }, { for: "t-access", text: "The accounts belong to the client, and we work with our own access." }, { for: "t-reports", text: "The client has received the report on the agreed day." }],
    patterns: [PROMISE, sign("high", "The client asks for followers or reviews that aren't real", "buy followers, fake reviews, fake followers, paid reviews", "It breaks the rules of the platforms, and it misleads people.", "Say no, and offer an honest plan instead."), FOUND],
  }),
  t("content", "Content creation", "content", "Articles, website text, captions, newsletters and scripts.", {
    rename: [{ id: "style", field: "Tone of voice", question: { en: "How should it sound? A text that you like helps most.", hi: "यह कैसा लगना चाहिए? आपकी पसंद का कोई लेख भेजें तो सबसे अच्छा।", kn: "ಇದು ಯಾವ ಧ್ವನಿಯಲ್ಲಿ ಇರಬೇಕು? ನಿಮಗೆ ಇಷ್ಟವಾದ ಒಂದು ಬರಹ ಕಳುಹಿಸಿದರೆ ಒಳ್ಳೆಯದು." } }],
    skip: ["text"],
    checks: [
      c("topics", "deliverables", "critical", "Topics", "topics, subjects, themes, write about", ["Which topics should we write about, and who chooses them?", "किन विषयों पर लिखना है, और उन्हें कौन चुनेगा?", "ಯಾವ ವಿಷಯಗಳ ಬಗ್ಗೆ ಬರೆಯಬೇಕು, ಮತ್ತು ಅವುಗಳನ್ನು ಯಾರು ಆಯ್ಕೆ ಮಾಡುತ್ತಾರೆ?"], "Nobody can write before the topics are agreed.", "The topics aren't settled", "Agree on a list before the first text."),
      audience,
      c("facts", "clientTasks", "important", "Who checks the facts", "facts, fact check, expert, our doctor, our engineer", ["Who can answer our questions and check that the facts are right?", "हमारे सवालों के जवाब कौन देगा और तथ्य कौन जाँचेगा?", "ನಮ್ಮ ಪ್ರಶ್ನೆಗಳಿಗೆ ಯಾರು ಉತ್ತರಿಸುತ್ತಾರೆ, ಮತ್ತು ಮಾಹಿತಿ ಸರಿಯಿದೆಯೇ ಎಂದು ಯಾರು ಪರಿಶೀಲಿಸುತ್ತಾರೆ?"], "Wrong facts hurt the client, not only the writer.", "Nobody is named to check the facts", "Ask for one person who knows the subject."),
      c("search", "constraints", "optional", "Search words", "seo, keywords, search words", ["Are there search words that the text must use?", "क्या कुछ खास सर्च शब्द टेक्स्ट में होने चाहिए?", "ಪಠ್ಯದಲ್ಲಿ ಇರಲೇಬೇಕಾದ ಹುಡುಕಾಟದ ಪದಗಳು ಇವೆಯೇ?"], "Search words change how a text is planned.", "Search words may be expected", "Ask for the list, or agree on who makes it."),
      c("publish", "builderTasks", "optional", "Publishing", "publish, upload, schedule the posts", ["Should we also publish it, or only send you the text?", "क्या हमें इसे प्रकाशित भी करना है, या सिर्फ़ टेक्स्ट भेजना है?", "ನಾವು ಇದನ್ನು ಪ್ರಕಟಿಸಬೇಕೇ, ಅಥವಾ ಪಠ್ಯವನ್ನು ಮಾತ್ರ ಕಳುಹಿಸಬೇಕೇ?"], "Publishing needs access, pictures and time.", "The client may expect you to publish it too", "Write down where your work ends."),
    ],
    deliverables: ["Finished texts", "List of topics", "Titles and short descriptions"],
    links: [link("pages", "t-topics", "basis", "The topics decide how many texts are needed."), link("style", "t-audience", "content", "The tone must fit the readers."), link("t-search", "t-topics", "content", "The search words follow from the topics.")],
    criteria: [{ for: "t-topics", text: "There is one finished text for every agreed topic." }, { for: "t-facts", text: "The named person has checked every fact and number." }, { for: "style", text: "The client has approved the tone of one text before the others are written." }, { for: "t-search", text: "Every agreed search word is used in a sentence that sounds natural." }],
    patterns: [PROMISE, FOUND, ENDLESS],
  }),
  t("ai", "AI or machine learning", "software", "Software that predicts, sorts, recommends or answers.", {
    skip: ["images", "text", "style", "pages"],
    checks: [
      c("task", "objective", "critical", "What it should decide", "predict, detect, classify, recommend, recognise, recognize, answer questions, forecast", ["What exactly should it predict or decide, and who uses the answer?", "इसे ठीक-ठीक क्या अनुमान लगाना या तय करना है, और जवाब कौन इस्तेमाल करेगा?", "ಇದು ನಿಖರವಾಗಿ ಏನನ್ನು ಊಹಿಸಬೇಕು ಅಥವಾ ನಿರ್ಧರಿಸಬೇಕು, ಮತ್ತು ಉತ್ತರವನ್ನು ಯಾರು ಬಳಸುತ್ತಾರೆ?"], "Without one clear task, nobody can say if it works.", "Nobody has said what the AI must decide", "Write it as one question with a clear answer."),
      c("data", "clientTasks", "critical", "Data to learn from", "dataset, data, records, labelled, labeled, past orders, history", ["Which data do you have, how much is there, and may we use it?", "आपके पास कौन सा डेटा है, कितना है, और क्या हम उसे इस्तेमाल कर सकते हैं?", "ನಿಮ್ಮ ಬಳಿ ಯಾವ ಮಾಹಿತಿ ಇದೆ, ಎಷ್ಟಿದೆ, ಮತ್ತು ನಾವು ಅದನ್ನು ಬಳಸಬಹುದೇ?"], "The result can't be better than the data.", "We don't know if there is enough good data", "Look at a sample before you promise anything."),
      c("accuracy", "quality", "critical", "How good is good enough", "accuracy, accurate, precision, error rate, correct", ["How often may it be wrong, and how do we measure that?", "यह कितनी बार ग़लत हो सकता है, और हम इसे कैसे मापें?", "ಇದು ಎಷ್ಟು ಬಾರಿ ತಪ್ಪಾಗಬಹುದು, ಮತ್ತು ಅದನ್ನು ಹೇಗೆ ಅಳೆಯುವುದು?"], "It is never always right, so you need a limit.", "Nobody has said how good the result must be", "Compare it with how well people do the same task today."),
      c("mistakes", "constraints", "important", "When it is wrong", "mistake, human check, manual check, double check", ["What happens when it is wrong, and does a person check the answer?", "जब यह ग़लत हो तो क्या होगा, और क्या कोई व्यक्ति जवाब जाँचेगा?", "ಇದು ತಪ್ಪಾದಾಗ ಏನಾಗುತ್ತದೆ, ಮತ್ತು ಒಬ್ಬ ವ್ಯಕ್ತಿ ಉತ್ತರವನ್ನು ಪರಿಶೀಲಿಸುತ್ತಾರೆಯೇ?"], "Some mistakes only annoy. Others hurt people.", "Nobody has said what happens after a mistake", "Decide which answers a person must check."),
      privacy,
      c("upkeep", "builderTasks", "optional", "Keeping it up to date", "retrain, monitor, keep it updated", ["Who checks it after launch, and who trains it again?", "लॉन्च के बाद इसे कौन देखेगा, और दोबारा कौन सिखाएगा?", "ಬಿಡುಗಡೆಯ ನಂತರ ಇದನ್ನು ಯಾರು ಗಮನಿಸುತ್ತಾರೆ, ಮತ್ತು ಮತ್ತೆ ಯಾರು ತರಬೇತಿ ಕೊಡುತ್ತಾರೆ?"], "It gets worse when the world changes.", "Nobody is named to look after it", "Agree on a check every few months."),
    ],
    deliverables: ["Working model", "Test report with its mistakes", "Source code", "Description of the data"],
    links: [link("t-data", "t-task", "basis", "The task decides which data is useful."), link("t-accuracy", "t-task", "technical", "You can only measure a clear task."), link("t-mistakes", "t-task", "basis", "The task decides how bad a mistake is."), link("features", "t-task", "technical", "The screens follow from the task."), link("t-privacy", "t-data", "content", "You must know the data before you can protect it.")],
    criteria: [{ for: "t-accuracy", text: "The agreed limit is met on test data that was never used for training." }, { for: "t-task", text: "Ten real cases, chosen by the client, get a useful answer." }, { for: "t-mistakes", text: "A wrong answer can be reported and corrected by a person." }, { for: "t-privacy", text: "No personal data is in the test files or the logs." }],
    patterns: [PERFECT, sign("high", "The AI may make decisions about people", "hire, hiring, loan, diagnose, diagnosis, medical advice, credit score, reject applicants", "Mistakes here can hurt somebody, and there may be special laws.", "Keep a person in charge of the final decision, and ask somebody who knows the law."), sign("medium", "The client may have no data yet", "no data, collect the data, will collect, don't have data", "Collecting and labelling data can take longer than the rest.", "Plan the data as a project of its own.")],
  }),
  t("data", "Data analytics", "software", "Dashboards, reports and answers from data.", {
    skip: ["images", "text", "style", "pages"],
    checks: [
      c("questions", "objective", "critical", "Questions to answer", "insight, trend, kpi, compare, which product, find out why", ["Which three questions should the data answer?", "डेटा से किन तीन सवालों के जवाब चाहिए?", "ಮಾಹಿತಿಯಿಂದ ಯಾವ ಮೂರು ಪ್ರಶ್ನೆಗಳಿಗೆ ಉತ್ತರ ಬೇಕು?"], "Charts without a question help nobody.", "Nobody has said which questions to answer", "Agree on three questions, and on who will use the answers."),
      c("sources", "clientTasks", "critical", "Where the data comes from", "excel, spreadsheet, google sheets, database, crm, tally, sales data, data", ["Where is the data now, and who can give us access?", "डेटा अभी कहाँ है, और एक्सेस कौन दे सकता है?", "ಮಾಹಿತಿ ಈಗ ಎಲ್ಲಿದೆ, ಮತ್ತು ಯಾರು ಅನುಮತಿ ಕೊಡಬಹುದು?"], "Nothing can start before you see the data.", "We don't have access to the data yet", "Ask for a sample first, without names or phone numbers."),
      c("output", "delivery", "important", "Dashboard or report", "dashboard, power bi, tableau, report, looker", ["Do you want a live dashboard, or a report that we send?", "आपको लाइव डैशबोर्ड चाहिए, या हम रिपोर्ट भेजें?", "ನಿಮಗೆ ಲೈವ್ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ಬೇಕೇ, ಅಥವಾ ನಾವು ವರದಿ ಕಳುಹಿಸಬೇಕೇ?"], "A live dashboard needs upkeep. A report is done once.", "Nobody has said in which form the answers come", "Show one simple example of each."),
      c("refresh", "quality", "important", "How often it updates", "daily, weekly, monthly, real time, real-time, live data", ["How often must the numbers be updated?", "आँकड़े कितनी बार अपडेट होने चाहिए?", "ಅಂಕಿಅಂಶಗಳು ಎಷ್ಟು ಬಾರಿ ಅಪ್‌ಡೇಟ್ ಆಗಬೇಕು?"], "Live numbers cost much more than weekly ones.", "Nobody has said how fresh the numbers must be", "Ask what they would do differently with newer numbers."),
      c("meaning", "constraints", "important", "What each number means", "definition, how we calculate, formula, count as", ["How do you calculate the main numbers today? For example, what counts as a sale?", "आप मुख्य आँकड़े अभी कैसे निकालते हैं? जैसे, बिक्री किसे मानते हैं?", "ಮುಖ್ಯ ಅಂಕಿಗಳನ್ನು ಈಗ ಹೇಗೆ ಲೆಕ್ಕ ಹಾಕುತ್ತೀರಿ? ಉದಾಹರಣೆಗೆ, ಯಾವುದನ್ನು ಮಾರಾಟ ಎನ್ನುತ್ತೀರಿ?"], "Two teams often count the same thing in two ways.", "People may count the same thing in different ways", "Write one sentence for each number, and get it approved."),
      privacy,
    ],
    deliverables: ["Dashboard or report", "List of what each number means", "Cleaned data", "Short training"],
    links: [link("t-sources", "t-questions", "basis", "The questions decide which data is needed."), link("t-meaning", "t-questions", "basis", "You define the numbers that answer the questions."), link("t-refresh", "t-sources", "technical", "It can't be fresher than its source."), link("t-output", "t-questions", "delivery", "The questions decide the best form.")],
    criteria: [{ for: "t-questions", text: "The client can answer each of the agreed questions in under one minute." }, { for: "t-sources", text: "Three totals are the same as in the client's own records." }, { for: "t-refresh", text: "A change in the source appears within the agreed time." }, { for: "t-meaning", text: "The client has approved the meaning of every number in writing." }],
    patterns: [PERFECT, sign("medium", "The data may be messy", "messy, duplicate, missing values, not clean, different files, many files", "Cleaning data often takes most of the time.", "Look at a sample, and plan the cleaning as its own step.")],
  }),
  t("consulting", "Consulting", "other", "Advice, an audit, a plan or a workshop.", {
    skip: ["images", "text", "style"],
    checks: [
      c("problem", "objective", "critical", "The problem to solve", "problem, issue, challenge, improve, reduce, increase", ["Which problem should we solve, and how do you notice it today?", "हमें कौन सी समस्या हल करनी है, और वह आज कैसे दिखती है?", "ನಾವು ಯಾವ ಸಮಸ್ಯೆಯನ್ನು ಪರಿಹರಿಸಬೇಕು, ಮತ್ತು ಅದು ಇಂದು ಹೇಗೆ ಕಾಣಿಸುತ್ತದೆ?"], "Advice without a clear problem goes in every direction.", "The problem isn't clear", "Write the problem in one sentence, and let the client correct it."),
      c("result", "deliverables", "critical", "What they get at the end", "report, plan, recommendations, presentation, workshop, strategy, audit", ["What should you have in your hands at the end: a report, a plan or a workshop?", "आख़िर में आपके हाथ में क्या होना चाहिए: रिपोर्ट, योजना या वर्कशॉप?", "ಕೊನೆಯಲ್ಲಿ ನಿಮ್ಮ ಕೈಯಲ್ಲಿ ಏನಿರಬೇಕು: ವರದಿ, ಯೋಜನೆ ಅಥವಾ ಕಾರ್ಯಾಗಾರ?"], "Advice is hard to check without something to hold.", "Nobody has said what is handed over", "Agree on the form and the length."),
      c("advice-only", "constraints", "important", "Advice only, or help doing it", "implement, implementation, carry it out, execute", ["Should we only advise, or also help to carry it out?", "क्या हमें सिर्फ़ सलाह देनी है, या उसे लागू करने में भी मदद करनी है?", "ನಾವು ಸಲಹೆ ಮಾತ್ರ ಕೊಡಬೇಕೇ, ಅಥವಾ ಅದನ್ನು ಜಾರಿಗೆ ತರಲೂ ಸಹಾಯ ಮಾಡಬೇಕೇ?"], "Doing it is a much larger job than advising.", "The client may expect help with doing it too", "Write down where your work ends."),
      c("people", "clientTasks", "important", "People to talk to", "interview, stakeholder, talk to our, department heads", ["Whom can we talk to, and who arranges the meetings?", "हम किनसे बात कर सकते हैं, और मुलाक़ातें कौन तय करेगा?", "ನಾವು ಯಾರೊಂದಿಗೆ ಮಾತನಾಡಬಹುದು, ಮತ್ತು ಭೇಟಿಗಳನ್ನು ಯಾರು ಏರ್ಪಡಿಸುತ್ತಾರೆ?"], "Waiting for people is the most common delay.", "Nobody has said who will talk to you", "Ask for names and free days before you plan."),
      c("meetings", "quantities", "important", "Meetings and visits", "meetings, visits, calls, sessions, on site, on-site", ["How many meetings or visits do you expect, and where?", "आप कितनी मीटिंग या विज़िट चाहते हैं, और कहाँ?", "ಎಷ್ಟು ಸಭೆಗಳು ಅಥವಾ ಭೇಟಿಗಳು ಬೇಕು, ಮತ್ತು ಎಲ್ಲಿ?"], "Each visit costs a day.", "There is no limit on meetings", "Agree on a number, and on who pays for travel."),
      c("secret", "constraints", "optional", "Confidential information", "confidential, nda, secret, private", ["Is anything confidential, and do we need to sign something first?", "क्या कुछ गोपनीय है, और क्या पहले कुछ साइन करना होगा?", "ಏನಾದರೂ ಗೌಪ್ಯವಾಗಿದೆಯೇ, ಮತ್ತು ಮೊದಲು ಏನಾದರೂ ಸಹಿ ಮಾಡಬೇಕೇ?"], "You may see numbers that others must not.", "Confidential information may be involved", "Settle it before you see any numbers."),
    ],
    deliverables: ["Written report", "Plan with steps and dates", "Presentation of the results"],
    links: [link("t-result", "t-problem", "basis", "The problem decides what kind of answer helps."), link("t-people", "t-problem", "content", "You talk to the people who have the problem."), link("t-advice-only", "t-result", "delivery", "First agree on the advice, then on the help."), link("t-meetings", "t-people", "delivery", "The people decide how many meetings you need.")],
    criteria: [{ for: "t-problem", text: "The client has agreed in writing to the description of the problem." }, { for: "t-result", text: "Every recommendation says what to do, who does it and by when." }, { for: "t-people", text: "Everybody on the agreed list has been heard." }, { for: "t-meetings", text: "The agreed number of meetings has taken place, each with short notes." }],
    patterns: [PROMISE, sign("medium", "The client may already want a certain answer", "just confirm, prove that, we already know, make them agree", "Honest advice may say something else.", "Say at the start that the result is open.")],
  }),
  t("ecommerce", "E-commerce", "website", "A site that sells: products, payments and delivery.", {
    checks: [
      c("products", "quantities", "important", "Number of products", "products, items, sku, designs, varieties", ["How many products will you sell at the start, and do sizes or colours differ?", "शुरू में कितने प्रोडक्ट बेचेंगे, और क्या साइज़ या रंग अलग-अलग हैं?", "ಆರಂಭದಲ್ಲಿ ಎಷ್ಟು ಉತ್ಪನ್ನಗಳನ್ನು ಮಾರುತ್ತೀರಿ, ಮತ್ತು ಅಳತೆ ಅಥವಾ ಬಣ್ಣ ಬೇರೆ ಬೇರೆ ಇದೆಯೇ?"], "Every product needs a photo, a text and a price.", "Nobody has said how many products there are", "Agree on a number, and on who enters them."),
      c("pay", "features", "critical", "Ways to pay", "upi, card, cod, cash on delivery, pay online, online payment, net banking, payment gateway", ["Which ways to pay do you need: UPI, cards, cash on delivery or others?", "भुगतान के कौन से तरीके चाहिए: UPI, कार्ड, कैश ऑन डिलीवरी या कुछ और?", "ಯಾವ ಪಾವತಿ ವಿಧಾನಗಳು ಬೇಕು: UPI, ಕಾರ್ಡ್, ಕ್ಯಾಶ್ ಆನ್ ಡೆಲಿವರಿ ಅಥವಾ ಬೇರೆ?"], "A shop can't open before people can pay.", "Nobody has said how customers pay", "Ask for the ways to pay, and who opens the payment account."),
      c("shipping", "constraints", "important", "Delivery to customers", "shipping, courier, delivery charge, home delivery, ship to, deliver to", ["Where do you deliver, what does it cost, and which courier do you use?", "आप कहाँ डिलीवर करते हैं, कितना खर्च है, और कौन सा कूरियर है?", "ಎಲ್ಲಿಗೆ ಡೆಲಿವರಿ ಮಾಡುತ್ತೀರಿ, ಎಷ್ಟು ವೆಚ್ಚ, ಮತ್ತು ಯಾವ ಕೊರಿಯರ್ ಬಳಸುತ್ತೀರಿ?"], "The checkout must add the right delivery price.", "The delivery rules aren't settled", "Ask for the areas, the prices and the courier."),
      c("returns", "constraints", "optional", "Returns and refunds", "returns, refund, exchange, cancel an order", ["What happens if a customer wants to return something?", "अगर ग्राहक कुछ लौटाना चाहे तो क्या होगा?", "ಗ್ರಾಹಕರು ಏನನ್ನಾದರೂ ಹಿಂತಿರುಗಿಸಲು ಬಯಸಿದರೆ ಏನಾಗುತ್ತದೆ?"], "Customers look for it before they buy.", "There are no rules for returns", "Ask for the rules in writing, and put them on the site."),
      c("orders", "builderTasks", "optional", "Handling the orders", "manage orders, stock, inventory, order status", ["Who looks after the orders and the stock, and do they need training?", "ऑर्डर और स्टॉक कौन संभालेगा, और क्या उन्हें ट्रेनिंग चाहिए?", "ಆರ್ಡರ್ ಮತ್ತು ಸ್ಟಾಕ್ ಅನ್ನು ಯಾರು ನೋಡಿಕೊಳ್ಳುತ್ತಾರೆ, ಮತ್ತು ಅವರಿಗೆ ತರಬೇತಿ ಬೇಕೇ?"], "Somebody must act on every order.", "Nobody is named to look after the orders", "Show that person the order screen once."),
    ],
    deliverables: ["Finished shop", "Products entered in the shop", "Guide for orders and stock", "Pages for delivery and returns"],
    links: [link("t-shipping", "t-products", "delivery", "Size and weight decide the delivery price."), link("t-returns", "t-shipping", "delivery", "Returns use the same courier."), link("t-orders", "t-products", "content", "You need the products before you manage the stock."), link("images", "t-products", "content", "Each product needs its own photo.")],
    criteria: [{ for: "t-pay", text: "One real order of a small amount is paid with each agreed way, and the money arrives." }, { for: "t-products", text: "The agreed number of products is in the shop, each with a photo, a text and a price." }, { for: "t-shipping", text: "The checkout shows the right delivery price for three test addresses." }, { for: "t-returns", text: "A customer can find the rules for returns before paying." }, { for: "t-orders", text: "The named person has handled one test order from start to finish." }],
    patterns: [BIG, PROMISE, sign("medium", "The client may still have to open a payment account", "no gst, don't have gst, not registered, no bank account", "Payment companies ask for papers, and that takes time.", "Ask for this first. The shop can't open without it.")],
  }),
  t("video", "Video and photo", "video", "Promo videos, event videos, animation and photo shoots.", {
    checks: [
      c("shoot", "clientTasks", "important", "Place and day of the shoot", "location, shoot, on site, venue", ["Where and when can we film, and who will be there?", "हम कहाँ और कब शूट कर सकते हैं, और वहाँ कौन होगा?", "ನಾವು ಎಲ್ಲಿ ಮತ್ತು ಯಾವಾಗ ಚಿತ್ರೀಕರಿಸಬಹುದು, ಮತ್ತು ಅಲ್ಲಿ ಯಾರು ಇರುತ್ತಾರೆ?"], "A missed day costs the whole team.", "The place and day of the shoot aren't settled", "Agree on a second date in case of rain."),
      c("music", "constraints", "optional", "Music and voice", "music, song, voice over, voiceover, narration", ["Which music or voice do you want, and who pays for the licence?", "कैसा संगीत या आवाज़ चाहिए, और लाइसेंस का पैसा कौन देगा?", "ಯಾವ ಸಂಗೀತ ಅಥವಾ ಧ್ವನಿ ಬೇಕು, ಮತ್ತು ಪರವಾನಗಿಯ ಹಣ ಯಾರು ಕೊಡುತ್ತಾರೆ?"], "Known songs are expensive, or not allowed.", "Music may need a licence", "Suggest music that comes with a licence."),
    ],
    deliverables: ["Final video", "Short version for social media", "Version with subtitles"],
    links: [link("t-shoot", "text", "content", "You need the script before you can film."), link("t-music", "pages", "technical", "The length decides how much music you need.")],
    criteria: [{ for: "t-shoot", text: "Every scene in the script has been filmed." }, { for: "t-music", text: "There is written permission for every song and voice." }],
    patterns: [PROMISE, FOUND, RUSH],
  }),
  t("custom", "Custom project", "other", "Anything else. It asks only the standard questions, so you can add your own.", {
    checks: [],
    deliverables: [],
    links: [],
    criteria: [],
    patterns: [ENDLESS, RUSH],
  }),
];

const has = (list: [RegExp, string][]) => (text: string) => list.find(([find]) => find.test(text))?.[1];
/** From the clearest sign to the weakest. "An online store" is a shop, even if the message also says "logo". */
const find = has([
  [/\b(?:online (?:store|shop)|web ?shop|e-?commerce|sell (?:\p{L}+ ){0,3}online)\b/iu, "ecommerce"],
  [/\b(?:web ?app(?:lication)?s?|(?:customer|client|student|staff|employee|patient|web) portal)\b/i, "web-app"],
  [/\b(?:ui ?\/ ?ux|ux ?\/ ?ui|ui design|ux design|wireframes?)\b/i, "ui-ux"],
  [/\b(?:web ?sites?|landing page|portfolio site|blog site)\b|वेबसाइट|ವೆಬ್\u200c?ಸೈಟ್/i, "website"],
  [/\b(?:machine learning|deep learning|ai model|ml model|ai (?:tool|assistant|system)|chat ?bots?)\b/i, "ai"],
  [/\b(?:mobile app|apps?|android|ios|iphone)\b|ऐप|एप|ಆ್ಯಪ್|ಆಪ್/i, "mobile"],
  [/\b(?:data analy(?:sis|tics)|analytics|power bi|tableau|dashboards?)\b/i, "data"],
  [/\b(?:software|erp|crm|billing system|inventory system|management system)\b/i, "software"],
  [/\b(?:branding|brand identity|rebrand(?:ing)?)\b/i, "branding"],
  [/\blogos?\b|लोगो|ಲೋಗೋ/i, "logo"],
  [/\b(?:poster|flyer|brochure|packaging|banner|visiting cards?|business cards?|graphic design)\b|पोस्टर|ಪೋಸ್ಟರ್/i, "graphic"],
  [/\b(?:videos?|reels?|animation|photo ?shoot|photography)\b|वीडियो|ವಿಡಿಯೋ/i, "video"],
  [/\b(?:digital marketing|social media marketing|(?:google|facebook|instagram) ads|seo|ad campaign|marketing)\b/i, "marketing"],
  [/\b(?:articles?|copywriting|content writ(?:er|ing)|captions?|newsletter|email campaign|blog posts?)\b|लेख|ಲೇಖನ/i, "content"],
  [/\b(?:consult(?:ing|ant|ancy)|audit|business plan|advice on)\b/i, "consulting"],
  [/\b(?:site|web|store|portal|pages?|online)\b/i, "website"],
]);

/** The user's own words come first, then ours. */
export function detectTemplate(text: string, templates: Template[]): Template {
  const own = templates.find((x) => x.detect.some((w) => w.trim() && text.toLowerCase().includes(w.trim().toLowerCase())));
  const id = find(text) ?? "custom";
  return own ?? templates.find((x) => x.id === id) ?? BUILT_IN.find((x) => x.id === id)!;
}
