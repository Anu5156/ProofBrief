import { buildAnalysis } from "../lib/engine/analyze";

/** Rules only, as when the user hasn't allowed the AI. */
export const analyzeLocally = (texts: string[]) =>
  buildAnalysis({ messages: texts.map((text, i) => ({ id: `m-${i + 1}`, text })), category: "auto", type: "", language: "auto" }, null);
