import { inOrder, type Project } from "./project";
import { analysisSchema, quotesMatch, type Analysis, type AnalyzeRequest } from "./schema";

export const toRequest = (p: Project, asked: Asked = []): AnalyzeRequest => ({
  messages: inOrder(p.messages).map(({ id, text }) => ({ id, text })),
  category: p.category,
  type: p.type,
  language: p.language,
  ...(asked.length ? { asked } : {}),
});

type Asked = NonNullable<AnalyzeRequest["asked"]>;
const TIMEOUT_MS = 45_000;

/** Sends the project's messages to the server. Throws an Error with a message for the user. */
export async function analyze(project: Project, asked: Asked = []): Promise<Analysis> {
  const request = toRequest(project, asked);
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
