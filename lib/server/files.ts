import { cleanText } from "../ingest";

// Reads the words out of an uploaded file. The file is never saved.
// This checks what a file really is and how big it is. It is not a virus scanner.

export const MAX_FILE_BYTES = 4_000_000;
export const MAX_PAGES = 60;
const MAX_TEXT = 200_000;
const MAX_UNPACKED = 30_000_000;

export class FileProblem extends Error {}
const refuse = (message: string): never => { throw new FileProblem(message); };

export type FileKind = "txt" | "pdf" | "docx" | "eml";

/** The name says what a file should be, and its first bytes have to agree. */
export function kindOf(name: string, bytes: Uint8Array): FileKind {
  if (!bytes.length) refuse("That file is empty.");
  if (bytes.length > MAX_FILE_BYTES) refuse("That file is bigger than 4 MB.");
  const ext = name.toLowerCase().split(".").pop();
  const starts = (s: string) => [...s].every((c, i) => bytes[i] === c.charCodeAt(0));
  if (starts("MZ") || starts("\x7fELF")) refuse("That is a program, not a document.");
  if (ext === "pdf") return starts("%PDF-") ? "pdf" : refuse("That file isn't really a PDF.");
  if (ext === "docx") return starts("PK\x03\x04") ? "docx" : refuse("That file isn't really a Word document. Password-protected files can't be read.");
  if (ext === "txt" || ext === "eml") return bytes.includes(0) ? refuse("That file isn't plain text. Save it as UTF-8 text.") : ext;
  return refuse("Use a .txt, .pdf, .docx or .eml file.");
}

/** A small zip can unpack into gigabytes. Its list of contents says how big each part will be. */
export function checkZip(bytes: Uint8Array): void {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let total = 0;
  let parts = 0;
  for (let i = 0; i + 46 <= bytes.length; i++) {
    if (view.getUint32(i, true) !== 0x02014b50) continue;
    total += view.getUint32(i + 24, true);
    if (++parts > 2000 || total > MAX_UNPACKED) refuse("That document unpacks to more than we can safely read.");
    const name = new TextDecoder().decode(bytes.subarray(i + 46, i + 46 + view.getUint16(i + 28, true)));
    if (/vbaProject\.bin$/i.test(name)) refuse("That document contains macros. Save it as a plain .docx.");
  }
}

/** Plain text of an .eml file: the headers we use, and the first text part. */
export function fromEml(raw: string): string {
  const source = raw.replace(/\r\n?/g, "\n");
  const cut = source.indexOf("\n\n");
  if (cut < 0) return source;
  const head = source.slice(0, cut).replace(/\n[ \t]+/g, " ");
  let body = source.slice(cut + 2);
  let type = /^content-type:\s*(.*)$/im.exec(head)?.[1] ?? "text/plain";
  let encoding = /^content-transfer-encoding:\s*(\S+)/im.exec(head)?.[1] ?? "";
  const boundary = /boundary="?([^";]+)"?/i.exec(type)?.[1];
  if (boundary) {
    const part = body.split(`--${boundary}`).find((p) => /content-type:\s*text\/plain/i.test(p));
    if (!part) return refuse("We couldn't find the text of that email. Copy and paste it.");
    const at = part.indexOf("\n\n");
    encoding = /content-transfer-encoding:\s*(\S+)/i.exec(part.slice(0, at))?.[1] ?? "";
    type = /content-type:\s*(.*)/i.exec(part)?.[1] ?? type;
    body = part.slice(at + 2);
  }
  if (/^base64$/i.test(encoding)) body = Buffer.from(body, "base64").toString("utf8");
  if (/^quoted-printable$/i.test(encoding)) body = Buffer.from(body.replace(/=\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))), "latin1").toString("utf8");
  const headers = head.split("\n").filter((l) => /^(from|to|subject|date):/i.test(l));
  return [...headers, "", body].join("\n");
}

async function words(kind: FileKind, bytes: Uint8Array): Promise<string> {
  if (kind === "txt" || kind === "eml") {
    let text: string;
    try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return refuse("That file isn't UTF-8 text."); }
    return kind === "eml" ? fromEml(text) : text;
  }
  if (kind === "pdf") {
    const { getDocumentProxy, extractText } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    if (pdf.numPages > MAX_PAGES) refuse(`That PDF has more than ${MAX_PAGES} pages.`);
    return (await extractText(pdf, { mergePages: false })).text.join("\n\n");
  }
  checkZip(bytes);
  const mammoth = await import("mammoth");
  return (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value;
}

export async function textOf(name: string, bytes: Uint8Array): Promise<string> {
  const kind = kindOf(name, bytes);
  let text: string;
  try {
    text = cleanText(await words(kind, bytes));
  } catch (e) {
    if (e instanceof FileProblem) throw e;
    return refuse("We couldn't read that file. It may be damaged or password-protected.");
  }
  if (!text) refuse("We found no text in that file. A scanned page is a picture, so copy the words by hand.");
  if (text.length > MAX_TEXT) refuse("That file has too much text. Use the part about this project.");
  return text;
}
