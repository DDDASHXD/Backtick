import { ViewPlugin } from "@codemirror/view"
import { syntaxHighlighting } from "@codemirror/language"
import type { Extension } from "@codemirror/state"

import highlightStyle from "./highlight-style"
import RichEditPlugin from "./rich-edit"
import renderBlock, { type BlockOptions } from "./render-block"

export default function richMarkdoc(language: Extension, blocks: BlockOptions) {
  return [
    language,
    syntaxHighlighting(highlightStyle),
    renderBlock(blocks),
    ViewPlugin.fromClass(RichEditPlugin, {
      decorations: (plugin) => plugin.decorations,
      eventHandlers: {
        mousedown(event, view) {
          if (event.button !== 0 || !(event.target instanceof Element))
            return false
          const block = event.target.closest(".cm-markdoc-renderBlock")
          if (!block) return false
          view.dispatch({ selection: { anchor: view.posAtDOM(block) } })
          view.focus()
          return true
        },
      },
    }),
  ]
}
