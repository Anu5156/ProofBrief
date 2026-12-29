import { describe, expect, it, vi, afterEach } from "vitest";
import { detectLanguage } from "../lib/language";
import { analyzeLocally } from "./helpers-ml";
import { checkQuotes, findAmbiguity, HEADINGS, protect, putBack } from "../lib/translate";
import { translateTexts } from "../lib/engine/translate-ai";

const MIXED: [string, string][] = [
  ["English", "I need a website with a contact form. Budget is ₹15,000."],
  ["Hindi", "मुझे अपनी दुकान के लिए वेबसाइट चाहिए। संपर्क फ़ॉर्म और फोटो गैलरी चाहिए। बजट ₹15,000 है।"],
  ["Kannada", "ನನ್ನ ಅಂಗಡಿಗೆ ವೆಬ್‌ಸೈಟ್ ಬೇಕು. ಸಂಪರ್ಕ ಫಾರ್ಮ್ ಮತ್ತು ಫೋಟೋ ಗ್ಯಾಲರಿ ಬೇಕು. ಬಜೆಟ್ ₹15,000."],
  ["Hindi mix", "Mujhe bakery ke liye website chahiye. Contact form aur login bhi. Budget ₹15,000 hai."],
  ["Kannada mix", "Nanage bakery ge website beku. Online payment beku. Budget ₹15,000."],
];

describe("requests in each language", () => {
  it.each(MIXED)("%s: finds points, each with a quote copied from the message", (_name, text) => {
    const a = analyzeLocally([text]);
    const quoted = a.points.filter((p) => p.quote);
    expect(quoted.length).toBeGreaterThanOrEqual(2);
    for (const p of quoted) expect(text).toContain(p.quote!.text);
    expect(checkQuotes([{ id: "m-1", text }], a.points).wrong).toEqual([]);
  });

  it("keeps each quote in its own message and language across a conversation", () => {
    const texts = [MIXED[0][1], "ಲಾಗಿನ್ ಕೂಡ ಬೇಕು", "होम पेज भी चाहिए"];
    const a = analyzeLocally(texts);
    for (const p of a.points.filter((x) => x.quote)) expect(texts[Number(p.quote!.messageId.slice(2)) - 1]).toContain(p.quote!.text);
    expect(a.points.some((p) => p.quote?.text === "ಲಾಗಿನ್")).toBe(true);
  });

  it("catches a quote that no longer matches", () => {
    expect(checkQuotes([{ id: "m-1", text: "बजट" }], [{ field: "Budget", quote: { messageId: "m-1", text: "Budget", start: 0, end: 6 } }]).wrong).toEqual(["Budget"]);
  });

  it("names the language", () => {
    expect(detectLanguage(MIXED[1][1]).main).toBe("hi");
    expect(detectLanguage(MIXED[2][1]).main).toBe("kn");
    expect(detectLanguage(MIXED[3][1]).mixed).toBe(true);
  });
});

describe("translation safety", () => {
  it("holds back names, numbers and quotes, and rejects a translation that loses one", () => {
    const p = protect("Use Razorpay for ₹15,000 as they said “online payment”");
    expect(p.kept).toEqual(["Razorpay", "₹15,000", "“online payment”"]);
    expect(putBack("⟦1⟧ के लिए ⟦0⟧, ⟦2⟧", p.kept)).toBe("₹15,000 के लिए Razorpay, “online payment”");
    expect(putBack("⟦0⟧ ⟦1⟧", p.kept)).toBeNull();
    expect(putBack("⟦0⟧ ⟦0⟧ ⟦1⟧", p.kept)).toBeNull();
    expect(putBack("⟦0⟧ ⟦1⟧ ⟦7⟧", p.kept)).toBeNull();
  });
  it("has every heading in every language", () => {
    for (const words of Object.values(HEADINGS)) for (const l of ["en", "hi", "kn"] as const) expect(words[l]).toBeTruthy();
  });
  it("points at words that translate badly", () => {
    const found = findAmbiguity([{ text: "kal tak chahiye, thoda simple" }, { text: "ಬೇಗ ಬೇಕು" }]);
    expect(found.map((f) => [f.message, f.word])).toEqual(expect.arrayContaining([[1, "kal"], [1, "thoda"], [1, "simple"], [2, "ಬೇಗ"]]));
    expect(findAmbiguity([{ text: "Kalpana runs a bakery" }])).toEqual([]);
  });

  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  it("drops a line whose protected term was changed", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ lines: ["बजट ⟦0⟧", "बीस हज़ार"] }) }] } }] })));
    expect(await translateTexts(["Budget ₹5", "₹20,000"], "hi")).toEqual(["बजट ₹5", null]);
  });
  it("refuses an answer with the wrong number of lines", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ candidates: [{ content: { parts: [{ text: '{"lines":[]}' }] } }] })));
    expect(await translateTexts(["a"], "kn")).toBeNull();
  });
});
