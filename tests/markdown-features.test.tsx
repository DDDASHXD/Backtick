import assert from "node:assert/strict"
import { test } from "node:test"

import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { MarkdownView } from "../components/markdown-view"
import {
  findAlertRanges,
  parseAlertBlockquote,
} from "../lib/markdown-alerts"
import { parseFenceInfo } from "../lib/markdown-code-fence"
import { findInlineMarkupRanges } from "../lib/markdown-inline"
import {
  editingTimeMarkdown,
  findTimeQuoteRanges,
  formatEditingTime,
} from "../lib/markdown-time"
import {
  findTocHeadingRanges,
  findTocMarkerRanges,
} from "../lib/markdown-toc"
import {
  markdownTableFromRows,
  tableMarkdownFromClipboard,
} from "../lib/smart-paste"

const render = (content: string) =>
  renderToStaticMarkup(<MarkdownView content={content} />)

test("highlight, superscript, and subscript render as HTML tags", () => {
  const html = render("==glow== 21^th^ H~2~O ~~keep~~")
  assert.match(html, /<mark class="md-highlight">glow<\/mark>/)
  assert.match(html, /21<sup>th<\/sup>/)
  assert.match(html, /H<sub>2<\/sub>O/)
  assert.match(html, /<del>keep<\/del>|<s>keep<\/s>/)
  assert.doesNotMatch(html, /==|\^th\^|~2~/)
})

test("quote alerts and timed quotes render with HackMD classes", () => {
  const html = render(
    [
      "> [!Note]",
      ">",
      "> Remember this",
      "",
      "> [!Tip] Shortcut tip",
      "",
      "> [time=Wed, Oct 30, 2024 8:23 PM]",
    ].join("\n"),
  )
  assert.match(html, /md-alert md-alert-note/)
  assert.match(html, /data-alert="note"/)
  assert.match(html, /Remember this/)
  assert.match(html, /md-alert md-alert-tip/)
  assert.match(html, /Shortcut tip/)
  assert.match(html, /md-time/)
  assert.match(
    html,
    /<time class="md-time-stamp">Wed, Oct 30, 2024 8:23 PM<\/time>/,
  )
})

test("[toc] builds links that match generated heading ids", () => {
  const html = render(
    ["# Alpha", "", "## Beta details", "", "[toc]", "", "# Alpha"].join("\n"),
  )
  assert.match(html, /aria-label="Table of contents"/)
  assert.match(html, /md-toc/)
  assert.match(html, /href="#backtick-heading-alpha"/)
  assert.match(html, /href="#backtick-heading-beta-details"/)
  assert.match(html, /href="#backtick-heading-alpha-1"/)
  assert.match(html, /id="backtick-heading-alpha"/)
  assert.match(html, /id="backtick-heading-alpha-1"/)
})

test("inline HTML tags render in preview after sanitizing", () => {
  const html = render(
    ["## HTML", "", "<h4>Welcome!</h4>", "", "Press <kbd>Tab</kbd> to indent"].join(
      "\n",
    ),
  )
  assert.match(html, /<h4>Welcome!<\/h4>/)
  assert.match(html, /<kbd>Tab<\/kbd>/)
  assert.doesNotMatch(html, /&lt;h4&gt;|&lt;kbd&gt;/)
})

test("alphabetical ordered lists render with letter markers", () => {
  const html = render(["a. alpha", "b. beta", "", "B. Upper"].join("\n"))
  assert.match(html, /<ol[^>]*type="a"/)
  assert.match(html, /<li>alpha<\/li>/)
  assert.match(html, /<li>beta<\/li>/)
  assert.match(html, /<ol[^>]*type="A"/)
  assert.match(html, /<li>Upper<\/li>/)
  assert.doesNotMatch(html, />\s*a\.\s*alpha/)
})

test("fenced code supports starting line numbers and wrap", () => {
  assert.deepEqual(parseFenceInfo("python=6", "wrap"), {
    language: "python",
    startLine: 6,
    wrap: true,
  })
  const html = render("```python=6 wrap\nprint(1)\nprint(2)\n```")
  assert.match(html, /md-code-numbered/)
  assert.match(html, /md-code-wrap/)
  assert.match(html, /--md-code-start:\s*6/)
  assert.match(html, /md-code-line/)
  assert.match(html, /language-python/)
})

test("smart paste converts spreadsheet TSV and HTML tables", () => {
  assert.equal(
    tableMarkdownFromClipboard({ text: "A\tB\n1\t2" }),
    ["| A | B |", "| --- | --- |", "| 1 | 2 |"].join("\n"),
  )
  assert.equal(
    tableMarkdownFromClipboard({
      html: "<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>",
    }),
    markdownTableFromRows([
      ["A", "B"],
      ["1", "2"],
    ]),
  )
  assert.equal(tableMarkdownFromClipboard({ text: "just a line" }), undefined)
})

test("editing time helpers stay stable for a fixed date", () => {
  const date = new Date("2024-10-30T20:23:00")
  assert.match(formatEditingTime(date), /2024/)
  assert.match(editingTimeMarkdown(date), /^> \[time=.+\]$/)
})

test("inline markup ranges skip overlapping markers", () => {
  const ranges = findInlineMarkupRanges("==hi== and H~2~O")
  assert.equal(ranges.length, 2)
  assert.equal(ranges[0]?.kind, "mark")
  assert.equal(ranges[1]?.kind, "sub")
})

test("rich editor range finders locate alerts, timed quotes, and toc markers", () => {
  const source = [
    "> [!Note]",
    "> Keep this",
    "",
    "> [time=Wed, Oct 30, 2024 8:23 PM]",
    "",
    "# Alpha",
    "",
    "[toc]",
    "",
    "## Beta",
  ].join("\n")

  assert.deepEqual(
    findAlertRanges(source).map(({ type, inner }) => ({ type, inner })),
    [{ type: "note", inner: "Keep this" }],
  )
  assert.deepEqual(parseAlertBlockquote("> [!Tip] Shortcut tip"), {
    type: "tip",
    inner: "Shortcut tip",
  })
  assert.deepEqual(parseAlertBlockquote("> [!Note]\n> Keep this"), {
    type: "note",
    inner: "Keep this",
  })
  assert.deepEqual(
    findTimeQuoteRanges(source).map(({ stamp }) => stamp),
    ["Wed, Oct 30, 2024 8:23 PM"],
  )
  assert.equal(findTocMarkerRanges(source).length, 1)
  assert.deepEqual(
    findTocHeadingRanges(source).map(({ label, level }) => ({ label, level })),
    [
      { label: "Alpha", level: 1 },
      { label: "Beta", level: 2 },
    ],
  )
})
