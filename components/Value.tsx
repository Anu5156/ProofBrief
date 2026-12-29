import { TO_BE_CONFIRMED } from "@/lib/points";

/** A text box that grows with its text. It saves when the user leaves it or presses Enter. */
export function Value({ id, label, text, open, max = 300, onSave }: { id: string; label?: string; text: string; open?: boolean; max?: number; onSave: (text: string) => void }) {
  return (
    <textarea
      id={id}
      rows={1}
      aria-label={label}
      className={open ? "value open" : "value"}
      maxLength={max}
      defaultValue={text}
      placeholder={TO_BE_CONFIRMED}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => e.target.value !== text && onSave(e.target.value)}
    />
  );
}
