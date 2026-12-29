import { LAKH, THOUSAND } from "./text";

/** Whole words in any script. "\b" only understands English letters. */
export const whole = (words: string, flags = "giu") => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${words})(?![\\p{L}\\p{M}\\p{N}])`, flags);

/** Words that limit a statement. Dropping one would change what the client meant. */
export const LIMIT = whole("only|except|unless|at least|at most|up to|no more than|not more than|minimum|maximum|min|max|sirf|kewal|सिर्फ|सिर्फ़|केवल|कम से कम|ज़्यादा से ज़्यादा|ಮಾತ್ರ|ಕನಿಷ್ಠ|ಗರಿಷ್ಠ", "iu");

export const HEDGE = new RegExp(
  whole("maybe|perhaps|might|possibly|probably|not sure|if possible|ideally|roughly|approximately|approx|around|or so|something like|later|eventually|in (?:the )?future|thinking (?:of|about)|we'?ll see|do you think|should we|do we need|not (?:yet )?decided|haven'?t decided|last year|tbd|to be decided|shayad|lagbhag|kareeb|karib|takriban|baad mein|sumaru|bahusha|amele|शायद|लगभग|करीब|क़रीब|तकरीबन|बाद में|ಬಹುಶಃ|ಸುಮಾರು|ಆಮೇಲೆ|ನಂತರ").source +
    "|\\babout\\s+(?=₹|\\$|€|£|rs\\b|inr\\b|\\d)", "iu");

/** The client is changing something they said before. "Sorry for the late reply" is not a change. */
export const CHANGE = new RegExp(
  whole("actually|instead|chang(?:e|ed|ing)|correction|updated?|revised?|increased?|reduced?|extend(?:ed)?|final(?:ly|ised|ized)?|make it|make that|no longer|any ?more|new (?:budget|deadline|date)|by mistake|i meant|badal|asal mein|बदल\\p{L}*\\p{M}*|असल में|नया|नई|माफ़ कीजिए|ಬದಲ\\p{L}*\\p{M}*|ಹೊಸ").source +
    "|\\bsorry\\b(?!\\s+(?:for|to|about|i['’]?m late))", "iu");

/** "Drop the gallery" takes something out. "Don't drop it" does not. */
export const TAKE_OUT = /(?<!(?:don['’]?t|do not|never)\s+)\b(?:remove|drop|skip|cancel|leave out|take out|get rid of)\s+(?:(?:the|a|an|our|that|this)\s+)?/iu;

export const NEGATION = whole("no|not|without|never|don['’]?t|doesn['’]?t|won['’]?t|isn['’]?t|can['’]?t|cannot|nahi|nahin|beda|illa|नहीं|नही|मत|बिना|ಬೇಡ|ಇಲ್ಲ|ಇಲ್ಲದೆ", "iu");

const D = "[0-9०-९೦-೯]";
const MONTH =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|" +
  "जनवरी|फरवरी|फ़रवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|सितम्बर|अक्टूबर|नवंबर|नवम्बर|दिसंबर|दिसम्बर|" +
  "ಜನವರಿ|ಫೆಬ್ರವರಿ|ಮಾರ್ಚ್|ಏಪ್ರಿಲ್|ಮೇ|ಜೂನ್|ಜುಲೈ|ಆಗಸ್ಟ್|ಸೆಪ್ಟೆಂಬರ್|ಅಕ್ಟೋಬರ್|ನವೆಂಬರ್|ಡಿಸೆಂಬರ್";
export const FULL_DATE = whole(
  `${D}{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:${MONTH})(?:,?\\s+${D}{4})?|(?:${MONTH})\\s+${D}{1,2}(?:st|nd|rd|th)?(?:,?\\s+${D}{4})?|\\d{4}-\\d{2}-\\d{2}`, "iu");
export const LOOSE_DATE = whole(
  "\\d{1,2}[/-]\\d{1,2}(?:[/-]\\d{2,4})?|(?:by |before |next |this )?(?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|(?:in|within)\\s+(?:a|an|\\d+|one|two|three|four|five|six|seven|eight|nine|ten)\\s+(?:days?|weeks?|months?)|(?:next|this|the end of (?:the|this|next)) (?:week|month)|" +
  `(?:agle|is) (?:hafte|mahine)|(?:${D}+|do|teen|ek) (?:din|hafte|mahine) (?:mein|me)|अगले (?:हफ्ते|हफ़्ते|महीने|सप्ताह)|कल तक|(?:${D}+|एक|दो|तीन|चार) (?:दिन|दिनों|हफ्ते|हफ्तों|महीने) में|ಮುಂದಿನ (?:ವಾರ|ತಿಂಗಳು)|ನಾಳೆ|(?:${D}+|ಒಂದು|ಎರಡು|ಮೂರು) (?:ದಿನದಲ್ಲಿ|ದಿನಗಳಲ್ಲಿ|ವಾರದಲ್ಲಿ|ವಾರಗಳಲ್ಲಿ|ತಿಂಗಳಲ್ಲಿ)`, "iu");

const RUPEES = "rupees?|rupaye|rupaiye|dollars|inr|usd|रुपये|रुपए|रूपये|रुपया|ರೂಪಾಯಿ(?:ಗಳು)?|ರೂ\\.?";
export const AMOUNT = new RegExp(
  `(?:₹|\\$|€|£|\\brs\\.?|\\binr|\\busd)\\s?${D}[0-9०-९೦-೯,]*(?:\\.\\d+)?(?:\\s?(?:${THOUSAND}|${LAKH})(?![\\p{L}\\p{M}]))?` +
    `|(?<![\\p{L}\\p{N}])${D}[0-9०-९೦-೯,]*(?:\\.\\d+)?\\s?(?:(?:${THOUSAND}|${LAKH})(?:\\s(?:${RUPEES}))?|${RUPEES})(?![\\p{L}\\p{M}])`, "iu");
export const MONEY_TALK = /\b(budget|pay|spend|cost|price|afford|kharcha|dam|daam)\b|बजट|खर्च|दाम|कीमत|ಬಜೆಟ್|ಖರ್ಚು|ಬೆಲೆ/i;

/** Ways to pay, as part of a pattern. */
export const WAY = "(?:(?:credit|debit) )?cards?|upi|google pay|gpay|phonepe|paytm|net ?banking|wallets?|cash(?: on delivery)?|bank transfer";
