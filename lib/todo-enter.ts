import { syntaxTree } from "@codemirror/language"
import { Prec, type StateCommand } from "@codemirror/state"
import { keymap } from "@codemirror/view"
import { parseTodo, todoPrefix } from "./todos"

export const continueTodo: StateCommand = ({ state, dispatch }) => {
  const { main, ranges } = state.selection
  if (state.readOnly || ranges.length !== 1 || !main.empty) return false
  const line = state.doc.lineAt(main.head)
  if (line.to !== main.head || !line.text.startsWith("- [{")) return false
  const empty = line.text.trimEnd() === todoPrefix.trimEnd()
  if (!empty && !parseTodo(line.text)) return false

  // Exclude fenced examples, nested lists and multiline items.
  const listItem = syntaxTree(state).resolveInner(line.from, 1).parent
  if (
    listItem?.name !== "ListItem" ||
    listItem.parent?.parent?.name !== "Document" ||
    listItem.to !== line.to
  )
    return false

  dispatch(
    state.update({
      changes: empty
        ? { from: line.from, to: line.to, insert: "" }
        : { from: line.to, insert: state.lineBreak + todoPrefix },
      selection: {
        anchor: empty ? line.from : line.to + 1 + todoPrefix.length,
      },
      scrollIntoView: true,
      userEvent: "input",
    })
  )
  return true
}

// Register before Markdown's high-priority list continuation.
export const todoEnterKeymap = (enabled: () => boolean) =>
  Prec.high(
    keymap.of([
      { key: "Enter", run: (view) => enabled() && continueTodo(view) },
    ])
  )
