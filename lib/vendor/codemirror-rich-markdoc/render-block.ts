import {
  Decoration,
  WidgetType,
  EditorView,
  type DecorationSet,
} from "@codemirror/view"
import {
  RangeSet,
  StateField,
  type EditorState,
  type Range,
} from "@codemirror/state"
import { syntaxTree } from "@codemirror/language"
import markdoc, { type RenderableTreeNode } from "@markdoc/markdoc"

export type BlockOptions = {
  render: (node: RenderableTreeNode, parent: HTMLElement) => void
}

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

function replaceBlocks(state: EditorState, options: BlockOptions) {
  const decorations: Range<Decoration>[] = []
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name !== "Table" && node.name !== "Blockquote") return
      const { from, to } = node
      // Replacing a block inside a list or quote can hide that container's markup.
      if (node.node.parent?.name !== "Document") return
      if (touchesSelection(state, from, to)) return false
      decorations.push(
        Decoration.replace({
          widget: new RenderBlockWidget(state.sliceDoc(from, to), options),
          block: true,
        }).range(from, to),
      )
      return false
    },
  })
  return RangeSet.of(decorations, true)
}

export default function renderBlock(options: BlockOptions) {
  return StateField.define<DecorationSet>({
    create(state) {
      return replaceBlocks(state, options)
    },
    update(decorations, tr) {
      if (
        tr.docChanged ||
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
}
