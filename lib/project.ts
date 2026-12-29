import { clean } from "./privacy";
import type { LanguageChoice } from "./language";
import type { Template } from "./template";

export const MAX_CHARS = 5000;
export const MAX_MESSAGES = 20;
export const MAX_TOTAL = 30_000;

export const CATEGORIES = {
  website: { name: "Website", types: ["Business website", "Online store", "Portfolio", "Landing page", "Booking website", "Blog", "Other website"] },
  app: { name: "App", types: ["Android app", "iPhone app", "Android and iPhone app", "Web app", "Other app"] },
  design: { name: "Design", types: ["Logo", "Brand identity", "Poster or flyer", "Packaging", "Social media designs", "Other design"] },
  content: { name: "Writing and marketing", types: ["Website text", "Articles", "Social media posts", "Email campaign", "Other writing"] },
  video: { name: "Video and photo", types: ["Promo video", "Event video", "Short videos", "Animation", "Photo shoot"] },
  software: { name: "Software", types: [] },
  other: { name: "Something else", types: [] },
} as const;
export type Category = keyof typeof CATEGORIES;
export const CATEGORY_IDS = Object.keys(CATEGORIES) as [Category, ...Category[]];

export const SOURCES = {
  chat: "Chat",
  email: "Email",
  notes: "Call or meeting notes",
  social: "Social media",
  other: "Other",
} as const;
export type Source = keyof typeof SOURCES;

export type Message = {
  id: string;
  text: string;
  source: Source;
  /** Local date and time, as "2026-12-29T10:30". Sets the order of messages. */
  receivedAt: string;
};

export type Project = {
  id: string;
  /** Empty until the user types one. The screen then suggests a title. */
  title: string;
  category: "auto" | Category;
  type: string;
  /** The id of a project type template, or "auto". */
  template: string;
  /** The template as it was when the messages were read. Later edits to it don't change an open project. */
  used: Template | null;
  language: LanguageChoice;
  messages: Message[];
};

const LETTERS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // No 0, 1, I or O, which look alike.
const code = (length: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(length)), (n) => LETTERS[n % LETTERS.length]).join("");

export const newProjectId = () => `PB-${code(8)}`;

export function localNow(now = new Date()): string {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export const newMessage = (text: string, source: Source = "chat", receivedAt = localNow()): Message => ({
  id: `m-${code(8)}`, text: clean(text), source, receivedAt: receivedAt || localNow(),
});

export const newProject = (): Project => ({
  id: newProjectId(), title: "", category: "auto", type: "", template: "auto", used: null, language: "auto", messages: [],
});

/** Oldest first. Messages with the same time stay in the order they were added. */
export const inOrder = (messages: Message[]): Message[] =>
  messages
    .map((m, i) => ({ m, i }))
    .sort((a, b) => a.m.receivedAt.localeCompare(b.m.receivedAt) || a.i - b.i)
    .map((x) => x.m);

export function when(receivedAt: string): string {
  const d = new Date(receivedAt);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function detectCategory(text: string): Category {
  const has = (p: RegExp) => p.test(text);
  if (has(/\b(web ?sites?|landing page|online (?:store|shop)|e-?commerce|portfolio site|blog site)\b|वेबसाइट|ವೆಬ್\u200c?ಸೈಟ್/i)) return "website";
  if (has(/\b(apps?|android|ios|iphone|dashboard)\b|ऐप|एप|ಆ್ಯಪ್|ಆಪ್/i)) return "app";
  if (has(/\b(logo|poster|flyer|brochure|branding|packaging|banner|visiting cards?|business cards?)\b|लोगो|पोस्टर|ಲೋಗೋ|ಪೋಸ್ಟರ್/i)) return "design";
  if (has(/\b(videos?|reels?|animation|photo ?shoot|photography)\b|वीडियो|ವಿಡಿಯೋ/i)) return "video";
  if (has(/\b(articles?|copywriting|captions?|newsletter|email campaign|blog posts?)\b|लेख|ಲೇಖನ/i)) return "content";
  if (has(/\b(site|web|store|portal|pages?|online)\b/i)) return "website";
  return "other";
}

export const resolveCategory = (choice: Project["category"], messages: Pick<Message, "text">[]): Category =>
  choice === "auto" ? detectCategory(messages.map((m) => m.text).join("\n")) : choice;
