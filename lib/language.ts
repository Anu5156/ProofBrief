export const LANGUAGES = { en: "English", hi: "Hindi", kn: "Kannada" } as const;
export type Language = keyof typeof LANGUAGES;
export type LanguageChoice = "auto" | Language;

export type Detected = {
  /** The language we write the client's questions in. */
  main: Language;
  /** Two or more supported languages in one text. */
  mixed: boolean;
  /** Most of the text is in a script we don't support yet. */
  unsupported: boolean;
  label: string;
};

// Common Hindi and Kannada words typed in English letters.
const HINDI = /\b(mujhe|hume|humein|chahiye|chahie|hai|hain|ke liye|banana|banwana|banani|karna|karo|kar do|mera|meri|hamara|hamari|jaldi|aur|nahi|nahin|bhej|dunga|dungi|denge|wala|wali|kitna|accha|achha|acchi)\b/gi;
const KANNADA = /\b(nanage|namage|beku|beda|maadi|madi|maadbeku|nanna|namma|ide|illa|mattu|kodi|kalisuttene|kaluhisuttene|bega|chennagi|yavaga|eshtu)\b/gi;

export function detectLanguage(text: string): Detected {
  const count = (p: RegExp) => (text.match(p) ?? []).length;
  const devanagari = count(/\p{Script=Devanagari}/gu);
  const kannada = count(/\p{Script=Kannada}/gu);
  const latin = count(/\p{Script=Latin}/gu);
  const letters = count(/[\p{L}\p{M}]/gu) || 1;
  const other = letters - devanagari - kannada - latin;

  const latinWords = count(/\p{Script=Latin}+/gu);
  const typedHindi = count(HINDI);
  const typedKannada = count(KANNADA);
  // One matching word can be chance ("ide", "hai"), so ask for two.
  const usesHindi = devanagari > 3 || typedHindi >= 2;
  const usesKannada = kannada > 3 || typedKannada >= 2;
  const plainEnglish = latinWords - typedHindi - typedKannada;
  const usesEnglish = plainEnglish >= 2;

  // Compare words, because an Indic letter and its vowel signs count separately.
  const hindiWords = count(/[\p{Script=Devanagari}]+/gu) + (usesHindi ? typedHindi : 0);
  const kannadaWords = count(/[\p{Script=Kannada}\u200c\u200d]+/gu) + (usesKannada ? typedKannada : 0);
  let main: Language = "en";
  // A Hindi sentence with English nouns in it is still a Hindi sentence.
  if (usesHindi && hindiWords >= kannadaWords && hindiWords * 3 >= plainEnglish) main = "hi";
  else if (usesKannada && kannadaWords * 3 >= plainEnglish) main = "kn";

  const used = [usesEnglish && "English", usesHindi && "Hindi", usesKannada && "Kannada"].filter(Boolean);
  const mixed = used.length > 1;
  return {
    main,
    mixed,
    unsupported: other / letters > 0.4,
    label: mixed ? `${used.slice(0, -1).join(", ")} and ${used.at(-1)}` : LANGUAGES[main],
  };
}

export const resolveLanguage = (choice: LanguageChoice, text: string): Language =>
  choice === "auto" ? detectLanguage(text).main : choice;
