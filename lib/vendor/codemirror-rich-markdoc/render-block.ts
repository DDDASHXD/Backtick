import {
  Decoration,
  WidgetType,
  EditorView,
  type DecorationSet,
} from "@codemirror/view"
import {
  RangeSet,
  StateEffect,
  StateField,
  type EditorState,
  type Range,
} from "@codemirror/state"
import { syntaxTree } from "@codemirror/language"
import markdoc, { type RenderableTreeNode } from "@markdoc/markdoc"

import { parseAlertBlockquote } from "@/lib/markdown-alerts"
import { parseTimeBlockquote } from "@/lib/markdown-time"
import { wikiPattern } from "@/lib/note-links"

export type BlockOptions = {
  tableWidget?: (state: EditorState, from: number) => (WidgetType & {blockFrom?:number}) | null
  listItemWidget?: (source: string, from: number) => WidgetType | null
  render: (node: RenderableTreeNode, parent: HTMLElement) => void
}

/** HackMD quote forms that have their own rich-editor widgets. */
export const isSpecialBlockquote = (source: string) =>
  Boolean(parseAlertBlockquote(source) || parseTimeBlockquote(source))

export const touchesSelection = (
  state: EditorState,
  from: number,
  to: number,
) =>
  state.selection.ranges.some((range) => range.from <= to && range.to >= from)

class RenderBlockWidget extends WidgetType {
  constructor(
    readonly source: string,
    private readonly options: BlockOptions,
  ) {
    super()
  }

  eq(widget: RenderBlockWidget) {
    return this.source === widget.source && this.options === widget.options
  }

  toDOM(view: EditorView) {
    const content = view.dom.ownerDocument.createElement("div")
    content.className = "cm-markdoc-renderBlock"
    try {
      this.options.render(
        markdoc.transform(markdoc.parse(this.source)),
        content,
      )
      if (!content.textContent?.trim() && !content.querySelector("img, hr")) {
        content.textContent = this.source
      }
    } catch {
      content.textContent = this.source
    }
    return content
  }

  ignoreEvent() {
    return false
  }
}

// An inactive split pane keeps its own selection. Only expose the raw card
// under that selection while the user is editing in this pane.
const focusChanged = StateEffect.define<boolean>()
const editingCards = StateField.define<boolean>({
  create: () => false,
  update(focused, tr) {
    for (const effect of tr.effects)
      if (effect.is(focusChanged)) focused = effect.value
    return focused
  },
  provide: () => EditorView.focusChangeEffect.of((_, focused) => focusChanged.of(focused)),
})

function replaceBlocks(state: EditorState, options: BlockOptions) {
  const decorations: Range<Decoration>[] = []
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name === "ListItem" && options.listItemWidget) {
        const { from, to } = node
        if (
          node.node.parent?.name !== "BulletList" ||
          node.node.parent.parent?.name !== "Document" ||
          state.doc.lineAt(from).from !== from ||
          (state.field(editingCards) && touchesSelection(state, from, to))
        ) return false
        const widget = options.listItemWidget(state.sliceDoc(from, to), from)
        if (widget)
          decorations.push(Decoration.replace({ widget, block: true }).range(from, to))
        return false
      }
      if (node.name !== "Table" && node.name !== "Blockquote") return
      const { from, to } = node
      // Replacing a block inside a list or quote can hide that container's markup.
      if (node.node.parent?.name !== "Document") return
      // Alerts and timed quotes are rendered by the HackMD block widgets.
      if (
        node.name === "Blockquote" &&
        isSpecialBlockquote(state.sliceDoc(from, to))
      )
        return
      if (node.name === "Table" && options.tableWidget && !state.readOnly) {
        const widget = options.tableWidget(state, from)
        if (widget) {
          decorations.push(Decoration.replace({ widget, block: true }).range(widget.blockFrom ?? from, to))
          return false
        }
      }
      if (touchesSelection(state, from, to)) return false
      // Markdoc splits table cells before parsing inline content.
      let source = state.sliceDoc(from, to)
      if (node.name === "Table")
        source = source.replace(wikiPattern, (link) =>
          link.replace(/(?<!\\)\|/g, "\\|"),
        )
      decorations.push(
        Decoration.replace({
          widget: new RenderBlockWidget(source, options),
          block: true,
        }).range(from, to),
      )
      return false
    },
  })
  return RangeSet.of(decorations, true)
}

export default function renderBlock(options: BlockOptions) {
  const blocks = StateField.define<DecorationSet>({
    create(state) {
      return replaceBlocks(state, options)
    },
    update(decorations, tr) {
      if (
        tr.docChanged ||
        tr.startState.readOnly !== tr.state.readOnly ||
        tr.effects.some((effect) => effect.is(focusChanged)) ||
        !tr.startState.selection.eq(tr.newSelection) ||
        syntaxTree(tr.startState) !== syntaxTree(tr.state)
      )
        return replaceBlocks(tr.state, options)
      return decorations
    },
    provide(field) {
      return EditorView.decorations.from(field)
    },
  })
  return options.listItemWidget ? [editingCards, blocks] : blocks
}
