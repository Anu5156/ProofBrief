import { aiAllowed } from "./consent";
import { resolveLanguage } from "./language";
import { forRequest, type Template } from "./template";
import { detectTemplate } from "./template-data";
import { inOrder, type Project } from "./project";
import { analysisSchema, quotesMatch, type Analysis, type AnalyzeRequest } from "./schema";

/** Chooses the project type, and keeps a copy of it with the project. */
export function prepare(p: Project, templates: Template[]): Project {
  const t = p.template === "auto" ? detectTemplate(p.messages.map((m) => m.text).join("\n"), templates) : (templates.find((x) => x.id === p.template) ?? detectTemplate("", templates));
  return { ...p, used: t, category: t.base, type: t.name };
}

export const toRequest = (p: Project, asked: Asked = []): AnalyzeRequest => ({
  messages: inOrder(p.messages).map(({ id, text }) => ({ id, text })),
  category: p.category,
  type: p.type,
  language: p.language,
  ...(p.used ? { template: forRequest(p.used, resolveLanguage(p.language, p.messages.map((m) => m.text).join("\n"))) } : {}),
  ...(asked.length ? { asked } : {}),
});

type Asked = NonNullable<AnalyzeRequest["asked"]>;
const TIMEOUT_MS = 45_000;

/** Sends the project's messages to the server. Throws an Error with a message for the user. */
export async function analyze(project: Project, asked: Asked = [], ai = aiAllowed()): Promise<Analysis> {
  const request = { ...toRequest(project, asked), ai };
  let response: Response;
  try {
    response = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new Error("We couldn't reach the server. Check your connection and try again.");
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = (body as { error?: unknown } | null)?.error;
    throw new Error(
      typeof message === "string" ? message : "Something went wrong on our side. Try again.",
    );
  }
  const parsed = analysisSchema.safeParse(body);
  if (!parsed.success || !quotesMatch(request.messages, parsed.data.points)) {
    throw new Error("The result didn't match the messages, so we didn't show it. Try again.");
  }
  return parsed.data;
}
