import assert from "node:assert/strict"
import { test } from "node:test"

import { markdownBody, maskMarkdownFrontmatter } from "../lib/markdown-frontmatter"

test("masks a leading YAML block without shifting source lines or task offsets", () => {
  const frontmatter = [
    "\uFEFF---\t",
    "title: Work history",
    "education:",
    "  - institution: Roskilde University",
    "    detail: |",
    "      A multilingual note: 日本語 𝄞",
    "      ---",
    "--- ",
    "",
  ].join("\r\n")
  const body = "\r\n# Experience\r\n\r\n- [ ] Follow up\r\n"
  const source = frontmatter + body
  const masked = maskMarkdownFrontmatter(source)

  assert.equal(markdownBody(source), body)
  assert.equal(masked.length, source.length)
  assert.equal(masked.slice(frontmatter.length), body)
  assert.match(masked.slice(0, frontmatter.length), /^\uFEFF[ \r\n]*$/)
  assert.equal(masked.split("\r\n").findIndex((line) => line.startsWith("#")), 9)
  assert.equal(masked.indexOf("[ ]"), source.indexOf("[ ]"))
})

test("handles empty frontmatter and frontmatter that closes at the end of the note", () => {
  assert.equal(markdownBody("---\n---\n# Heading"), "# Heading")
  assert.equal(markdownBody("---\rtitle: Metadata\r---\r# Heading"), "# Heading")
  assert.equal(markdownBody("---\ntitle: Metadata\n---"), "")
  assert.equal(maskMarkdownFrontmatter("---\ntitle: Metadata\n---").trim(), "")
})

test("leaves later dividers, code fences, and unclosed blocks alone", () => {
  for (const source of [
    "\n---\nkey: value\n---",
    "# Heading\n\n---\n\nMore text\n\n---\n",
    "```yaml\n---\nkey: value\n---\n```",
    "---\nkey: value\n# No closing fence",
    "---\nkey: value\n----",
    "---\nkey: value\n--- not a fence",
  ]) {
    assert.equal(markdownBody(source), source)
    assert.equal(maskMarkdownFrontmatter(source), source)
  }
})

test("only treats the first fenced block as frontmatter", () => {
  const body = "---\n# First slide\n\n---\n\n# Second slide"
  const source = "---\ntitle: Metadata\n---\n" + body
  assert.equal(markdownBody(source), body)
  assert.ok(maskMarkdownFrontmatter(source).endsWith(body))
})
