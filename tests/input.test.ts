import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../lib/example";
import { checkInput } from "../lib/input";
import { detectLanguage } from "../lib/language";
import { detectCategory, inOrder, newMessage, newProjectId } from "../lib/project";

describe("checking what was pasted", () => {
  it.each(EXAMPLES.map((e) => [e.name, e.text]))("accepts the %s example", (_, text) => expect(checkInput(text)).toBeNull());
  it.each(["Need CRM + HRMS portal", "Plz mk webste 4 my shop", "logo chahiye", "Website for Schwartz Kft", "BMW GPS app"])("accepts: %s", (t) => expect(checkInput(t)).toBeNull());
  it.each(["", "   \n", "😀😀 !!! 123", "https://example.com/abc"])("stops: %j", (t) => expect(checkInput(t)?.canContinue).toBe(false));
  it.each(["asdfgh zxcvbn qwrtp", "aaaaaaa bbbbbbbb", "website", "எனக்கு ஒரு இணையதளம் வேண்டும்", "我需要一个网站"])("warns, but lets the user go on: %s", (t) =>
    expect(checkInput(t)?.canContinue).toBe(true));
});

describe("languages", () => {
  it.each([
    ["Bakery", "English"], ["Restaurant", "Hindi"], ["Homestay", "Kannada"], ["Tuition", "English and Hindi"],
  ])("%s is %s", (name, label) => expect(detectLanguage(EXAMPLES.find((e) => e.name.startsWith(name))!.text).label).toBe(label));
  it("sees Kannada typed in English letters", () => {
    expect(detectLanguage("Namage ondu website beku, bega maadi").main).toBe("kn");
  });
  it("sees all three at once", () => {
    expect(detectLanguage("I need a website. मुझे वेबसाइट चाहिए। ನನಗೆ ವೆಬ್‌ಸೈಟ್ ಬೇಕು").label).toBe("English, Hindi and Kannada");
  });
  it("isn't fooled by one matching word", () => expect(detectLanguage("I need an IDE for my team").label).toBe("English"));
});

describe("projects", () => {
  it("guesses the category of each example", () => {
    for (const e of EXAMPLES) expect(detectCategory(e.text), e.name).toBe(e.category);
  });
  it("gives every project its own id", () => {
    const ids = Array.from({ length: 2000 }, newProjectId);
    expect(new Set(ids).size).toBe(2000);
    expect(ids[0]).toMatch(/^PB-[2-9A-HJ-NP-Z]{8}$/);
  });
  it("puts messages in time order, whatever order they were added", () => {
    const [b, a, c] = [newMessage("b", "chat", "2026-12-29T10:00"), newMessage("a", "email", "2026-12-28T09:00"), newMessage("c", "chat", "2026-12-29T10:00")];
    expect(inOrder([b, a, c]).map((m) => m.text).join("")).toBe("abc");
  });
});

describe("a reply may be short", () => {
  it.each(["Yes", "₹20,000", "1. 15 January 2027", "15/01/2027", "हाँ"])("accepts %s", (t) => expect(checkInput(t, true)).toBeNull());
  it.each(["", "😀😀 !!!"])("still stops %j", (t) => expect(checkInput(t, true)?.canContinue).toBe(false));
});
