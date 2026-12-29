// Stands in for Google's Gemini API during tests. It never reaches the internet.
import { createServer } from "node:http";

const point = (decision, field, value, quote, extra = {}) => ({
  message: 1, decision, field, value, quote, clear: true, reason: "The client states this.", question: `Could you confirm the ${field.toLowerCase()}?`, deliverables: [], ...extra,
});

let shaky = 0;
const BAKERY = [
  point("project", "Project", "A website for a bakery", "website for my bakery"),
  point("pages", "Pages", "Home, menu and contact pages", "a home page, a menu and a contact page", { deliverables: ["Home page", "Menu page", "Contact page"] }),
  point("images", "Photos", "Client will send the photos", "I'll send the photos"),
  point("budget", "Budget", "₹15,000", "Budget is ₹15,000"),
  // Two confident mistakes that the evidence checks must catch:
  point("deadline", "Deadline", "Two weeks", "in two weeks", { question: "What date does it need to be live?" }),
  point("features", "Online payment", "Online payment", "people should be able to order cakes", { question: "Should people pay online, or send an order that you confirm?" }),
];

createServer((req, res) => {
  let body = "";
  req.on("data", (d) => (body += d));
  req.on("end", () => {
    if (req.url === "/ready") return res.end("ok");
    const sent = JSON.parse(body);
    const text = sent.contents[0].parts[0].text;
    if (sent.systemInstruction.parts[0].text.startsWith("TRANSLATE.")) {
      // Keeps every held-back mark, so the app's own check passes.
      const lines = JSON.parse(text).lines.map((line) => `अनुवाद ${line}`);
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ lines }) }] } }] }));
    }
    if (text.includes("AI-DOWN")) return res.writeHead(503).end("{}");
    if (text.includes("AI-BROKEN")) return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: "{not json" }] } }] }));
    if (text.includes("AI-CUT")) {
      const half = JSON.stringify({ points: [point("budget", "Budget", "₹20,000", "Budget is ₹20,000"), point("pages", "Pages", "Home page", "a home page")] }).slice(0, -40);
      return res.end(JSON.stringify({ candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: half }] } }] }));
    }
    if (text.includes("AI-SHAKY") && !shaky++) return res.writeHead(500).end("{}");
    const points = text.includes("AI-SHAKY") ? [point("features", "Contact form and photo gallery", "Contact form and photo gallery", "a contact form and photo gallery")] : text.includes("bakery") ? BAKERY : [];
    res.setHeader("Content-Type", "application/json");
    setTimeout(() => res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ points }) }] } }] })), 300);
  });
}).listen(4010);
