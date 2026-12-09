import { syntaxTree } from "@codemirror/language"
import type { Range } from "@codemirror/state"
import {
  Decoration,
  type DecorationSet,
  type EditorView,
  type PluginValue,
  type ViewUpdate,
} from "@codemirror/view"

import { touchesSelection } from "./render-block"

const tokenElement = [
  "InlineCode",
  "Emphasis",
  "StrongEmphasis",
  "Strikethrough",
  "FencedCode",
  "Link",
  "Autolink",
]
const tokenHidden = [
  "LinkMark",
  "EmphasisMark",
  "StrikethroughMark",
  "CodeMark",
  "CodeInfo",
]
const decorationHidden = Decoration.mark({ class: "cm-markdoc-hidden" })
const decorationBullet = Decoration.mark({ class: "cm-markdoc-bullet" })
const decorationCode = Decoration.mark({ class: "cm-markdoc-code" })

export default class RichEditPlugin implements PluginValue {
  decorations: DecorationSet

  constructor(view: EditorView) {
    this.decorations = this.process(view)
  }

  update(update: ViewUpdate): void {
    if (
      update.docChanged ||
      update.viewportChanged ||
      update.selectionSet ||
      syntaxTree(update.startState) !== syntaxTree(update.state)
    )
      this.decorations = this.process(update.view)
  }

  process(view: EditorView): DecorationSet {
    const widgets: Range<Decoration>[] = []
    const { state } = view

    for (const { from, to } of view.visibleRanges) {
      syntaxTree(state).iterate({
        from,
        to,
        enter(node) {
          // Images have their own widget (or are left completely as source).
          if (node.name === "Image") return false

          if (node.name === "FencedCode")
            widgets.push(decorationCode.range(node.from, node.to))

          if (
            (node.name.includes("Heading") ||
              tokenElement.includes(node.name)) &&
            touchesSelection(state, node.from, node.to)
          )
            return false

          // The parser also calls a bare "[word]" a Link.
          if (node.name === "Link" && !node.node.getChild("URL")) return false

          if (
            node.name === "ListMark" &&
            node.matchContext(["BulletList", "ListItem"]) &&
            !touchesSelection(state, node.from, node.to)
          )
            widgets.push(decorationBullet.range(node.from, node.to))

          if (node.name === "HeaderMark") {
            const line = state.doc.lineAt(node.from)
            const leading = !state.sliceDoc(line.from, node.from).trim()
            const whitespace = leading
              ? (/^[ \t]*/.exec(state.sliceDoc(node.to, line.to))?.[0].length ??
                0)
              : 0
            widgets.push(
              decorationHidden.range(node.from, node.to + whitespace),
            )
          }

          if (
            tokenHidden.includes(node.name) ||
            ((node.name === "URL" || node.name === "LinkTitle") &&
              node.node.parent?.name === "Link")
          )
            widgets.push(decorationHidden.range(node.from, node.to))
        },
      })
    }

    return Decoration.set(widgets, true)
  }
}
