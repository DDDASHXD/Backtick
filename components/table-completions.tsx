import type { EditorView } from "@codemirror/view";
import { tableCompletions } from "@/lib/table-completions";
import { mentionPeople } from "./mentions";
import { useFieldMenu } from "./markdown-field";

export function useTableCompletions(
  view: EditorView,
  change: (r: number, c: number, text: string) => void,
) {
  // Use the current table revision when accepting a suggestion after a rerender.
  const menu = useFieldMenu((value, row: number, col: number) =>
    change(row, col, value),
  );
  function update(
    input: HTMLTextAreaElement,
    row: number,
    col: number,
    text = input.value,
    to = input.selectionStart,
  ) {
    const result = tableCompletions(
      text.slice(0, to),
      view.state.facet(mentionPeople)[0] ?? [],
    );
    menu.update(input, to, result, row, col);
  }
  return { ...menu, update };
}
