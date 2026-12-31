import { useState } from "react";
import { DOCUMENTS, documentFor, type DocumentId, type Sources } from "@/lib/documents";
import { requirementsCsv } from "@/lib/csv";
import { docx } from "@/lib/docx";
import { download } from "@/lib/export";
import { printAs } from "@/lib/print";
import { toText, type Block } from "@/lib/report";
import { CopyButton } from "./CopyButton";

const fileName = (s: string) => s.replace(/[^\p{L}\p{M}\p{N} _.-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);

function Shown({ block }: { block: Block }) {
  if ("p" in block) return <p className="lines">{block.p}</p>;
  if ("list" in block) return <ul>{block.list.map((x, i) => <li key={i} className="lines">{x}</li>)}</ul>;
  if ("checks" in block) return <ul className="ticklist">{block.checks.map((x, i) => <li key={i}><span aria-hidden="true">{x.done ? "☑" : "☐"}</span> <span className="sr-only">{x.done ? "Done: " : "Not done: "}</span>{x.text}</li>)}</ul>;
  return (
    <div className="wide-table" tabIndex={0} role="region" aria-label="Table">
      <table>
        <thead><tr>{block.table.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{block.table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="lines">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function ExportTab({ sources }: { sources: Sources }) {
  const [id, setId] = useState<DocumentId>("brief");
  const report = documentFor(id, sources);
  const name = fileName(`${report.project} - ${DOCUMENTS[id]}`);
  return (
    <div className="sheet page">
      <div className="brief-tools">
        <div className="page-head">
          <h2>Export</h2>
          <div className="exports">
            <CopyButton label="Copy text" text={toText(report)} />
            <button className="btn quiet" type="button" onClick={() => download(`${name}.docx`, docx(report), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")}>Download Word</button>
            <button className="btn quiet" type="button" onClick={() => printAs(name)}>Print or save as PDF</button>
            <button className="btn quiet" type="button" onClick={() => download(`${fileName(`${report.project} - requirements`)}.csv`, requirementsCsv(sources), "text/csv;charset=utf-8")}>Requirements CSV</button>
            <button className="btn quiet" type="button" onClick={() => download(`${name}.json`, JSON.stringify(report, null, 2), "application/json")}>Download JSON</button>
          </div>
        </div>
        <label className="field-block">Document<select value={id} onChange={(e) => setId(e.target.value as DocumentId)}>
          {Object.entries(DOCUMENTS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select></label>
        <p className="soft">This is what the file will contain. For a PDF, press Print and choose “Save as PDF” as the printer.</p>
      </div>
      <article className="report" aria-label="Document preview">
        <h1>{report.title}</h1>
        <p className="meta">Project: {report.project} ({report.projectId})<br />Date: {report.date}<br />Version: {report.version}</p>
        {report.sections.map((s, i) => (
          <section key={i}>
            <h2>{s.title}</h2>
            {s.blocks.map((b, j) => <Shown key={j} block={b} />)}
          </section>
        ))}
      </article>
    </div>
  );
}
