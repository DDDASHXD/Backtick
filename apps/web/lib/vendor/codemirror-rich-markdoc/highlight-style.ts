import { HighlightStyle, defaultHighlightStyle } from "@codemirror/language"
import { tags as t } from "@lezer/highlight"

export default HighlightStyle.define([
  ...defaultHighlightStyle.specs,
  { tag: t.heading1, class: "cm-markdoc-h1" },
  { tag: t.heading2, class: "cm-markdoc-h2" },
  { tag: t.heading3, class: "cm-markdoc-h3" },
  { tag: [t.heading4, t.heading5, t.heading6], class: "cm-markdoc-heading" },
  { tag: [t.link, t.url], class: "cm-markdoc-link" },
  { tag: t.monospace, class: "cm-markdoc-monospace" },
  { tag: t.meta, class: "cm-markdoc-meta" },
])
