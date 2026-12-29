import { LANGUAGES, type LanguageChoice } from "@/lib/language";
import { SOURCES, type Project, type Source } from "@/lib/project";
import type { Template } from "@/lib/template";
import { TemplateOptions } from "./Templates";

export type TypeList = { all: Template[]; mine: string[]; builtIn: string[] };

export type Details = Pick<Project, "title" | "template" | "language">;

type Props = {
  value: Details;
  detected: { type: string; language: string } | null;
  types: TypeList;
  onChange: (patch: Partial<Details>) => void;
  onTypes: () => void;
};

/** Title, project type and language. Used when a project starts and when it is edited. */
export function DetailsFields({ value, detected, types, onChange, onTypes }: Props) {
  return (
    <div className="details-fields">
      <label className="wide">
        Project title
        <input value={value.title} maxLength={80} placeholder="We'll suggest one" onChange={(e) => onChange({ title: e.target.value })} />
      </label>
      <label className="wide">
        Project type
        <select value={value.template} onChange={(e) => onChange({ template: e.target.value })}>
          <option value="auto">Detect{detected ? ` (${detected.type})` : ""}</option>
          <TemplateOptions {...types} />
        </select>
      </label>
      <button className="link types-link" type="button" onClick={onTypes}>See or change what each type asks</button>
      <label className="wide">
        Language for questions
        <select value={value.language} onChange={(e) => onChange({ language: e.target.value as LanguageChoice })}>
          <option value="auto">Detect{detected ? ` (${detected.language})` : ""}</option>
          {Object.entries(LANGUAGES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
    </div>
  );
}

export function SourceFields(props: {
  source: Source;
  receivedAt: string;
  onChange: (patch: { source?: Source; receivedAt?: string }) => void;
}) {
  return (
    <>
      <label>
        Where is it from?
        <select value={props.source} onChange={(e) => props.onChange({ source: e.target.value as Source })}>
          {Object.entries(SOURCES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label>
        When did it arrive?
        <input type="datetime-local" value={props.receivedAt} onChange={(e) => props.onChange({ receivedAt: e.target.value })} />
      </label>
    </>
  );
}
