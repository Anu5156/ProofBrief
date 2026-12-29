import type { Block, Report } from "./report";

// A Word file written by hand: a few XML parts in a zip without compression. No library is needed.

const xml = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const run = (text: string) => text.split("\n").map((t, i) => `<w:r>${i ? "<w:br/>" : ""}<w:t xml:space="preserve">${xml(t)}</w:t></w:r>`).join("");
const para = (text: string, style = "") => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}${run(text)}</w:p>`;

const WIDTH = 9638; // A4 with 2 cm margins, in twentieths of a point.

function table(head: string[], rows: string[][]): string {
  const cols = head.length;
  const width = Math.floor(WIDTH / cols);
  const cell = (text: string, bold: boolean) => `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${bold ? '<w:shd w:val="clear" w:fill="E4EAF7"/>' : ""}</w:tcPr>${para(text, bold ? "CellHead" : "Cell")}</w:tc>`;
  const row = (cells: string[], bold: boolean) => `<w:tr><w:trPr><w:cantSplit/>${bold ? "<w:tblHeader/>" : ""}</w:trPr>${head.map((_, i) => cell(cells[i] ?? "", bold)).join("")}</w:tr>`;
  const line = (side: string) => `<w:${side} w:val="single" w:sz="4" w:color="A8B2C8"/>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${width * cols}" w:type="dxa"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(line).join("")}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${width}"/>`.repeat(cols)}</w:tblGrid>${row(head, true)}${rows.map((r) => row(r, false)).join("")}</w:tbl>${para("")}`;
}

const block = (b: Block): string => {
  if ("p" in b) return para(b.p);
  if ("list" in b) return b.list.map((x) => para(`•\t${x}`, "Item")).join("");
  if ("checks" in b) return b.checks.map((x) => para(`${x.done ? "☒" : "☐"}\t${x.text}`, "Item")).join("");
  return table(b.table.head, b.table.rows);
};

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const top = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

const style = (id: string, name: string, size: number, extra = "", spacing = 'w:after="100"') =>
  `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing ${spacing}/>${id.startsWith("Heading") ? "<w:keepNext/>" : ""}${id === "Item" ? '<w:tabs><w:tab w:val="left" w:pos="360"/></w:tabs><w:ind w:left="360" w:hanging="360"/>' : ""}${id === "Heading1" ? '<w:outlineLvl w:val="0"/>' : ""}</w:pPr><w:rPr>${extra}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>`;

function parts(r: Report): [string, string][] {
  const body = [
    para(r.title, "Title"), para(`Project: ${r.project} (${r.projectId})`, "Meta"), para(`Date: ${r.date}`, "Meta"), para(`Version: ${r.version}`, "Meta"),
    ...r.sections.flatMap((s) => [para(s.title, "Heading1"), ...s.blocks.map(block)]),
  ].join("");
  return [
    ["[Content_Types].xml", `${top}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>`],
    ["_rels/.rels", `${top}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`],
    ["word/_rels/document.xml.rels", `${top}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>`],
    ["word/styles.xml", `${top}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Nirmala UI" w:eastAsia="Calibri"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="100"/></w:pPr><w:rPr><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:style>${style("Title", "Title", 40, '<w:b/><w:color w:val="0B1430"/>')}${style("Heading1", "heading 1", 28, '<w:b/><w:color w:val="0B1430"/>', 'w:before="280" w:after="120"')}${style("Meta", "Meta", 20, '<w:color w:val="505C78"/>', 'w:after="0"')}${style("Item", "Item", 22, "", 'w:after="60"')}${style("Cell", "Cell", 18, "", 'w:after="0"')}${style("CellHead", "Cell Head", 18, "<w:b/>", 'w:after="0"')}</w:styles>`],
    ["word/footer1.xml", `${top}<w:ftr ${NS}><w:p><w:pPr><w:pStyle w:val="Meta"/><w:jc w:val="right"/></w:pPr>${run(`${r.project} · ${r.date} · page `)}<w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>`],
    ["word/document.xml", `${top}<w:document ${NS}><w:body>${body}<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`],
  ];
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (data: Uint8Array) => (data.reduce((c, b) => CRC[(c ^ b) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;

export function zip(files: [string, string][]): Uint8Array {
  const encode = (s: string) => new TextEncoder().encode(s);
  const out: Uint8Array[] = [];
  const index: Uint8Array[] = [];
  let at = 0;
  const record = (size: number, fill: (v: DataView) => void, ...rest: Uint8Array[]) => {
    const head = new Uint8Array(size);
    fill(new DataView(head.buffer));
    return [head, ...rest];
  };
  for (const [name, text] of files) {
    const n = encode(name);
    const data = encode(text);
    const crc = crc32(data);
    // Version 2.0, UTF-8 names, stored, and a fixed date of 1 January 1980.
    const common = (v: DataView, o: number) => {
      v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true); v.setUint16(o + 8, 33, true);
      v.setUint32(o + 10, crc, true); v.setUint32(o + 14, data.length, true); v.setUint32(o + 18, data.length, true); v.setUint16(o + 22, n.length, true);
    };
    const local = record(30, (v) => { v.setUint32(0, 0x04034b50, true); common(v, 4); }, n, data);
    index.push(...record(46, (v) => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); common(v, 6); v.setUint32(42, at, true); }, n));
    out.push(...local);
    at += 30 + n.length + data.length;
  }
  const size = index.reduce((s, x) => s + x.length, 0);
  const end = record(22, (v) => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, at, true); });
  const all = [...out, ...index, ...end];
  const result = new Uint8Array(all.reduce((s, x) => s + x.length, 0));
  all.reduce((o, x) => (result.set(x, o), o + x.length), 0);
  return result;
}

export const docx = (r: Report): Uint8Array => zip(parts(r));
