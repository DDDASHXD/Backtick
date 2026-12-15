import { Compartment } from "@codemirror/state"
import { Decoration, EditorView, ViewPlugin } from "@codemirror/view"
import type { Manifest } from "./manifest"
type Rules = Manifest["syntax"]
let rules: Rules = []
const views = new Set<EditorView>()
const slot = new Compartment()
function decorations() {
  return EditorView.decorations.compute(["doc"], (state) => {
    const marks = []
    for (let i = 1; i <= state.doc.lines && rules.length; i++) {
      const line = state.doc.line(i)
      const r = rules.find((rule) => line.text.startsWith(rule.prefix))
      if (r)
        marks.push(
          Decoration.line({
            attributes: { style: "color:" + r.color + ";font-weight:600" },
          }).range(line.from),
        )
    }
    return Decoration.set(marks)
  })
}
export function updateSyntax(next: Rules) {
  rules = next
  for (const view of views)
    view.dispatch({ effects: slot.reconfigure(decorations()) })
}
export const syntaxExtension = [
  slot.of(decorations()),
  ViewPlugin.define((view) => {
    views.add(view)
    return {
      destroy() {
        views.delete(view)
      },
    }
  }),
]
