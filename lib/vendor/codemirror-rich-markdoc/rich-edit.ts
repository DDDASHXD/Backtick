import { decorateLinks } from "../../rich-links"
import { syntaxTree } from "@codemirror/language"
import type { EditorState, Range } from "@codemirror/state"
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
/** Line class so blank lines inside fences keep the code background. */
const decorationCode = Decoration.line({ class: "cm-markdoc-code" })

/** One line decoration per line in a fenced code range (inclusive). */
export const fencedCodeLineDecorations = (
  state: EditorState,
  from: number,
  to: number,
): Range<Decoration>[] => {
  if (to <= from) return []
  const start = state.doc.lineAt(from).number
  const end = state.doc.lineAt(to - 1).number
  const lines: Range<Decoration>[] = []
  for (let number = start; number <= end; number++)
    lines.push(decorationCode.range(state.doc.line(number).from))
  return lines
}

type VisibleEditor = Pick<EditorView, "state" | "visibleRanges">

export default class RichEditPlugin implements PluginValue {
  decorations: DecorationSet

  constructor(view: VisibleEditor) {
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

  process(view: VisibleEditor): DecorationSet {
    const widgets: Range<Decoration>[] = []
    const { state } = view

    for (const { from, to } of view.visibleRanges) {
      decorateLinks(state,from,to,widgets)
      syntaxTree(state).iterate({
        from,
        to,
        enter(node) {
          // GFM parses ["name@example.org"] as a link. Keep the entire
          // card source visible, even while its JSON is being edited.
          if (
            node.name === "ListItem" &&
            state.sliceDoc(node.from, node.from + 4) === "- [{"
          ) {
            const line = state.doc.lineAt(node.from)
            if (node.from === line.from && node.to === line.to) return false
          }

          // Images have their own widget (or are left completely as source).
          if (node.name === "Image") return false

          if (node.name === "FencedCode")
            widgets.push(...fencedCodeLineDecorations(state, node.from, node.to))

          if (
            (node.name.includes("Heading") ||
              tokenElement.includes(node.name)) &&
            touchesSelection(state, node.from, node.to)
          )
            return false

          if(node.name==="Autolink"||node.name==="Link"&&node.node.getChild("URL"))return false
          // The parser also calls a bare "[word]" a Link.
          if (node.name === "Link" && !node.node.getChild("URL")) {
            const text = state.sliceDoc(node.from, node.to)
            // HackMD tokens should not look like hyperlinks while editing.
            if (
              /^\[!(?:note|tip|important|warning|caution)\]$/i.test(text) ||
              /^\[toc\]$/i.test(text) ||
              /^\[time=/i.test(text)
            ) {
              widgets.push(
                Decoration.mark({ class: "cm-md-special-token" }).range(
                  node.from,
                  node.to,
                ),
              )
            }
            return false
          }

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
