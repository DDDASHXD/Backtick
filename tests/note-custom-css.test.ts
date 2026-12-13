import assert from "node:assert/strict"
import { test } from "node:test"

import {
  findPairedBlockHtmlRanges,
  findPairedInlineHtmlRanges,
  NOTE_MD_SURFACE,
  sanitizeHtmlFragment,
  splitHtmlMarkdownContainer,
} from "../lib/markdown-html"
import {
  normalizeCustomCss,
  scopeNoteCss,
  scrubCustomCss,
} from "../lib/note-custom-css"
import { renderMarkdownHtml } from "../lib/render-markdown-html"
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

test("paired HTML containers wrap Markdown for column layouts", () => {
  const md = [
    "## Main point",
    "",
    '<div class="three-column-layout">',
    "",
    "### A New Era for the Medical Field",
    "",
    "With the rapid development of AI.",
    "",
    "</div>",
    "",
    "After",
  ].join("\n")

  const blocks: { from: number; to: number; text: string }[] = []
  const state = EditorState.create({
    doc: md,
    selection: { anchor: md.length },
    extensions: richMarkdown({}),
  })
  ensureSyntaxTree(state, state.doc.length, 5000)
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name !== "HTMLBlock") return
      blocks.push({
        from: node.from,
        to: node.to,
        text: state.sliceDoc(node.from, node.to),
      })
    },
  })
  assert.equal(blocks.length, 2)
  const paired = findPairedBlockHtmlRanges(blocks)
  assert.equal(paired.length, 1)
  assert.equal(paired[0]?.from, blocks[0]?.from)
  assert.equal(paired[0]?.to, blocks[1]?.to)

  const shell = splitHtmlMarkdownContainer(
    state.sliceDoc(paired[0]!.from, paired[0]!.to),
  )
  assert.ok(shell)
  assert.match(shell!.open, /three-column-layout/)
  assert.match(shell!.inner, /### A New Era/)
  assert.match(shell!.close, /<\/div>/)

  const html = renderMarkdownHtml(shell!.inner)
  assert.match(html, /<h3[^>]*>A New Era for the Medical Field<\/h3>/)
  assert.match(html, /rapid development of AI/)

  const widgets: string[] = []
  for (const set of state.facet(EditorView.decorations)) {
    if (typeof set === "function") continue
    set.between(0, state.doc.length, (from, to, value) => {
      if (value.spec.widget?.constructor?.name === "HtmlWidget")
        widgets.push(state.sliceDoc(from, to))
    })
  }
  assert.equal(widgets.length, 1)
  assert.match(widgets[0]!, /three-column-layout/)
  assert.match(widgets[0]!, /### A New Era/)
  assert.match(widgets[0]!, /<\/div>/)
  // Closing tag must not be a standalone widget (that rendered as literal text).
  assert.equal(
    widgets.some((widget) => /^<\/div>\s*$/.test(widget.trim())),
    false,
  )
})

test("scopeNoteCss prefixes selectors under the note surface", () => {
  const scoped = scopeNoteCss("kbd { border-radius: 4px; }\nh4 { color: tomato; }")
  assert.match(scoped, new RegExp(`\\.${NOTE_MD_SURFACE} kbd`))
  assert.match(scoped, new RegExp(`\\.${NOTE_MD_SURFACE} h4`))
  assert.doesNotMatch(scoped, /(?<!note-md-surface )^kbd/m)
})

test("scopeNoteCss maps HackMD .markdown-body onto the note surface", () => {
  const scoped = scopeNoteCss(
    `.markdown-body, .ui-infobar {\n  max-width: unset !important;\n}\n.three-column-layout {\n  column-count: 3;\n}`,
  )
  assert.match(
    scoped,
    new RegExp(
      `\\.${NOTE_MD_SURFACE}, \\.${NOTE_MD_SURFACE} \\.cm-content, \\.${NOTE_MD_SURFACE}, \\.${NOTE_MD_SURFACE} \\.cm-content`,
    ),
  )
  assert.match(scoped, /max-width:\s*unset\s*!important/)
  assert.match(scoped, new RegExp(`\\.${NOTE_MD_SURFACE} \\.three-column-layout`))
  assert.doesNotMatch(scoped, /\.markdown-body\s*\{/)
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
