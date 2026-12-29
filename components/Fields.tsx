import { LANGUAGES, type LanguageChoice } from "@/lib/language";
import { CATEGORIES, SOURCES, type Category, type Project, type Source } from "@/lib/project";

export type Details = Pick<Project, "title" | "category" | "type" | "language">;

type Props = {
  value: Details;
  detected: { category: Category; language: string } | null;
  onChange: (patch: Partial<Details>) => void;
};

/** Title, category, type and language. Used when a project starts and when it is edited. */
export function DetailsFields({ value, detected, onChange }: Props) {
  const types = value.category === "auto" ? [] : CATEGORIES[value.category].types;
  return (
    <div className="details-fields">
      <label className="wide">
        Project title
        <input value={value.title} maxLength={80} placeholder="We'll suggest one" onChange={(e) => onChange({ title: e.target.value })} />
      </label>
      <label>
        Category
        <select value={value.category} onChange={(e) => onChange({ category: e.target.value as Details["category"], type: "" })}>
          <option value="auto">Detect{detected ? ` (${CATEGORIES[detected.category].name})` : ""}</option>
          {Object.entries(CATEGORIES).map(([id, c]) => <option key={id} value={id}>{c.name}</option>)}
        </select>
      </label>
      <label>
        Project type
        <select value={value.type} disabled={!types.length} onChange={(e) => onChange({ type: e.target.value })}>
          <option value="">{value.category === "auto" ? "Choose a category first" : types.length ? "Not sure yet" : "No types to choose"}</option>
          {types.map((t) => <option key={t}>{t}</option>)}
        </select>
      </label>
      <label>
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
