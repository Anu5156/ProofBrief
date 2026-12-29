// The user's choices about their data, kept in this browser.

const AI = "proofbrief.ai";
const KEEP = "proofbrief.retention";

const get = (key: string): string => {
  try { return localStorage.getItem(key) ?? ""; } catch { return ""; }
};
const set = (key: string, value: string) => {
  try { localStorage.setItem(key, value); } catch { /* The choice lasts until the page is closed. */ }
};

let memory = "";
/** Nothing is sent to the AI until the user says yes. */
export const aiAllowed = (): boolean => (get(AI) || memory) === "yes";
export const setAi = (on: boolean): void => {
  memory = on ? "yes" : "no";
  set(AI, memory);
};

export const KEEP_DAYS = [0, 30, 90, 180, 365] as const;
/** 0 means until the user deletes it. */
export const keepDays = (): number => Number(get(KEEP)) || 0;
export const setKeepDays = (days: number): void => set(KEEP, String(days));

export const expired = <T extends { updatedAt: string }>(list: T[], days: number, now = Date.now()): T[] =>
  days > 0 ? list.filter((x) => Date.parse(x.updatedAt) < now - days * 86_400_000) : [];
