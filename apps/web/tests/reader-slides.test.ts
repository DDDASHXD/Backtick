import assert from "node:assert/strict"
import { test } from "node:test"

import { markdownBody } from "../lib/markdown-frontmatter"
import { splitReaderSlides } from "../lib/reader-slides"

test("reader slides normalize line endings and ignore empty slides", () => {
  const source = "--- \t\r\n# One\r\n---\r---\n# Two\r\n---\r\n"
  assert.deepEqual(splitReaderSlides(source), ["# One", "# Two"])
  assert.deepEqual(splitReaderSlides(""), [""])
  assert.deepEqual(splitReaderSlides("---\r\n---"), ["---\n---"])
})

test("dividers inside Markdown fences do not split slides", () => {
  const first = [
    "# One",
    "  ````markdown",
    "---",
    "```",
    "---",
    "~~~~",
    "---",
    "```` not a closing fence",
    "---",
    "   `````",
  ].join("\n")
  const second = ["# Two", "~~~text", "---", "~~~"].join("\n")
  const third = ["# Three", "```", "---", "still in an unclosed fence"].join(
    "\n",
  )
  assert.deepEqual(splitReaderSlides([first, second, third].join("\n---\n")), [
    first,
    second,
    third,
  ])
})

test("slide content excludes leading YAML when split from the Markdown body", () => {
  const source = "---\r\ntitle: Field guide\r\n---\r\n# Start\r\n---\r\n# End"
  assert.deepEqual(splitReaderSlides(markdownBody(source)), [
    "# Start",
    "# End",
  ])
  assert.deepEqual(splitReaderSlides("Intro\n  ---\n----\n--- text"), [
    "Intro\n  ---\n----\n--- text",
  ])
})
