const WINDOW_MS = 60_000;
const LIMIT = Number(process.env.RATE_LIMIT_PER_MINUTE) || 12;
const seen = new Map<string, number[]>();

/** A simple limit per visitor. It lives in memory, so each server instance counts separately. */
export function allowed(visitor: string, now = Date.now(), limit = LIMIT): boolean {
  const recent = (seen.get(visitor) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= limit) return false;
  seen.set(visitor, [...recent, now]);
  if (seen.size > 5_000) {
    for (const [k, times] of seen) if (times.every((t) => now - t >= WINDOW_MS)) seen.delete(k);
  }
  return true;
}
