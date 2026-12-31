import { createHmac } from "node:crypto";
import { logError } from "./http";

// Tells your own tool that something happened. The address comes only from the server's settings,
// and no client text is ever sent.

export async function notify(event: "client_replied", data: { linkId: string }): Promise<void> {
  const url = process.env.WEBHOOK_URL;
  if (!url) return;
  const body = JSON.stringify({ event, ...data, at: new Date().toISOString() });
  const secret = process.env.WEBHOOK_SECRET;
  try {
    const res = await fetch(url, {
      method: "POST", body, redirect: "error", signal: AbortSignal.timeout(3000),
      headers: { "Content-Type": "application/json", ...(secret ? { "X-ProofBrief-Signature": `sha256=${createHmac("sha256", secret).update(body).digest("hex")}` } : {}) },
    });
    if (!res.ok) console.error(`The webhook answered ${res.status}`);
  } catch (e) {
    logError("Webhook", e);
  }
}
