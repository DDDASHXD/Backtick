import assert from "node:assert/strict"
import { test } from "node:test"

import {
  findPairedInlineHtmlRanges,
  NOTE_MD_SURFACE,
  sanitizeHtmlFragment,
} from "../lib/markdown-html"
import {
  normalizeCustomCss,
  scopeNoteCss,
  scrubCustomCss,
} from "../lib/note-custom-css"
import { ensureSyntaxTree, syntaxTree } from "@codemirror/language"
import { EditorState } from "@codemirror/state"
import { EditorView } from "@codemirror/view"

import { richMarkdown } from "../lib/rich-markdown"

test("sanitizeHtmlFragment keeps safe tags and strips scripts", () => {
  const html = sanitizeHtmlFragment(
    `<h4>Welcome!</h4><kbd>Tab</kbd><script>alert(1)</script><img src=x onerror=alert(1)>`,
  )
  assert.match(html, /<h4>Welcome!<\/h4>/)
  assert.match(html, /<kbd>Tab<\/kbd>/)
  assert.doesNotMatch(html, /script|onerror/i)
})

test("findPairedInlineHtmlRanges covers open/close pairs and voids", () => {
  assert.deepEqual(
    findPairedInlineHtmlRanges([
      { from: 6, to: 11, text: "<kbd>" },
      { from: 14, to: 20, text: "</kbd>" },
      { from: 30, to: 34, text: "<br>" },
    ]),
    [
      { from: 6, to: 20 },
      { from: 30, to: 34 },
    ],
  )
})

test("rich markdown StateField replaces HTMLBlock when selection is away", () => {
  const md = "<h4>Welcome!</h4>\n\nPress <kbd>Tab</kbd>\n\n<div>body</div>\n\nAway"
  const state = EditorState.create({
    doc: md,
    selection: { anchor: md.length },
    extensions: richMarkdown({}),
  })
  ensureSyntaxTree(state, state.doc.length, 5000)
  const widgets: string[] = []
  for (const set of state.facet(EditorView.decorations)) {
    if (typeof set === "function") continue
    set.between(0, state.doc.length, (from, to, value) => {
      if (value.spec.widget?.constructor?.name === "HtmlWidget")
        widgets.push(state.sliceDoc(from, to))
    })
  }
  assert.deepEqual(widgets, ["<h4>Welcome!</h4>", "<div>body</div>"])

  const tags: { from: number; to: number; text: string }[] = []
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name === "HTMLTag")
        tags.push({
          from: node.from,
          to: node.to,
          text: state.sliceDoc(node.from, node.to),
        })
    },
  })
  assert.deepEqual(findPairedInlineHtmlRanges(tags), [
    { from: md.indexOf("<kbd>"), to: md.indexOf("</kbd>") + "</kbd>".length },
  ])
})

test("scopeNoteCss prefixes selectors under the note surface", () => {
  const scoped = scopeNoteCss("kbd { border-radius: 4px; }\nh4 { color: tomato; }")
  assert.match(scoped, new RegExp(`\\.${NOTE_MD_SURFACE} kbd`))
  assert.match(scoped, new RegExp(`\\.${NOTE_MD_SURFACE} h4`))
  assert.doesNotMatch(scoped, /(?<!note-md-surface )^kbd/m)
})

test("scopeNoteCss scopes inside @media and removes @import", () => {
  const scoped = scopeNoteCss(
    `@import url("https://evil.test/x.css");\n@media (min-width: 600px) {\n  .box { color: red; }\n}`,
  )
  assert.doesNotMatch(scoped, /@import url|evil\.test/)
  assert.match(scoped, /@media \(min-width: 600px\)/)
  assert.match(scoped, new RegExp(`\\.${NOTE_MD_SURFACE} \\.box`))
})

test("normalizeCustomCss rejects non-strings and scrubs null bytes", () => {
  assert.equal(normalizeCustomCss(12), null)
  assert.equal(scrubCustomCss("a\u0000b").includes("\u0000"), false)
})
