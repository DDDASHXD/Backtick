import assert from "node:assert/strict"
import { test } from "node:test"

import {
  markdownAttachmentIds,
  uploadIdFromPath,
} from "../lib/markdown-attachments"

const id = (character: string) => character.repeat(24)
const upload = (character: string) => `/api/uploads/${id(character)}`

test("upload paths must be exact local ObjectId paths", () => {
  assert.equal(uploadIdFromPath(upload("A")), id("a"))
  for (const value of [
    null,
    undefined,
    `${upload("a")}?share=example`,
    `${upload("a")}#anchor`,
    `${upload("a")}/`,
    `https://example.test${upload("a")}`,
    `//example.test${upload("a")}`,
    `.${upload("a")}`,
    upload("z"),
    upload("a").slice(0, -1),
  ]) {
    assert.equal(uploadIdFromPath(value), undefined, value ?? "no path")
  }
})

test("attachments include inline and reference images but use the first matching definition", () => {
  const source = [
    `> ![inline](${upload("A")} "caption")`,
    `> ![duplicate](${upload("a")})`,
    "",
    "![full][Diagram  ONE] ![collapsed][] ![shortcut]",
    "",
    `[diagram one]: <${upload("b")}> "reference"`,
    `[DIAGRAM ONE]: ${upload("f")}`,
    `[collapsed]: ${upload("c")}`,
    `[shortcut]: ${upload("d")}`,
  ].join("\n")

  assert.deepEqual(
    markdownAttachmentIds(source),
    new Set(["a", "b", "c", "d"].map(id)),
  )
})

test("attachment checks follow Markdown entity decoding", () => {
  const source = `![diagram](&#47;&#97;pi&#47;upload&#115;&#47;${id("b")})`
  assert.deepEqual(markdownAttachmentIds(source), new Set([id("b")]))
})

test("absolute upload URLs must match the configured Backtick origin", () => {
  const origin = "https://backtick.example.test"
  const good = `${origin}${upload("a")}`
  const source = [
    `![absolute](${good})`,
    `![legacy](${upload("b")})`,
    `![reference][local]\n\n[local]: ${origin}${upload("c")}`,
    `![external](https://backtick.example.test.attacker.test${upload("d")})`,
  ].join("\n\n")
  assert.deepEqual(markdownAttachmentIds(source, origin), new Set([id("a"), id("b"), id("c")]))
  for (const value of [
    `http://backtick.example.test${upload("a")}`,
    `https://backtick.example.test:3000${upload("a")}`,
    `//backtick.example.test${upload("a")}`,
    `https://user@backtick.example.test${upload("a")}`,
    `${good}?share=private`,
    `${good}#ref`,
  ]) assert.equal(uploadIdFromPath(value, origin), undefined)
})

test("only images in the rendered Markdown body are eligible attachments", () => {
  const source = [
    "\uFEFF---",
    `cover: "![frontmatter](${upload("1")})"`,
    `[outside]: ${upload("2")}`,
    "---",
    "",
    "![metadata reference][outside] [ordinary reference][link-only]",
    `[link-only]: ${upload("3")}`,
    "",
    "```markdown",
    `![fenced](${upload("4")})`,
    "```",
    `\`![code](${upload("5")})\``,
    `<img src="${upload("6")}">`,
    `[inline link](${upload("7")})`,
    `![external](https://example.test${upload("8")})`,
    `![query](${upload("9")}?publication=other)`,
    "",
    `![real](${upload("0")})`,
  ].join("\r\n")

  assert.deepEqual(markdownAttachmentIds(source), new Set([id("0")]))
  assert.deepEqual(markdownAttachmentIds("No images"), new Set())
})
