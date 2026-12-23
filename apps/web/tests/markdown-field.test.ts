import assert from "node:assert/strict"
import { test } from "node:test"
import { fieldCompletions } from "../lib/markdown-field"
import { tableCompletions } from "../lib/table-completions"

test("forms and table cells share inline syntax, descriptions and emoji searches", () => {
  for (const [input, expected] of [
    ["/strong emphasis", "****"],
    ["/`", "``"],
    ["/~~", "~~~~"],
    [":tears of joy", ":joy:"],
    [":red heart", ":heart:"],
  ]) {
    for (const menu of [
      fieldCompletions("Title " + input),
      tableCompletions("Title " + input, []),
    ]) {
      assert.equal(menu?.from, 6)
      assert.equal(menu.options[0].insert, expected)
    }
  }
})

test("block commands are available only in multiline fields", () => {
  const block = fieldCompletions("/code block")?.options[0]
  assert.equal(block?.insert, "```lang\n\n```")
  assert.equal(block.start, 3)
  assert.equal(block.end, 7)
  assert.equal(fieldCompletions("/code block", true), undefined)
  assert.equal(tableCompletions("/code block", []), undefined)
})

test("finished shortcodes, paths and ordinary prose don't start a search", () => {
  for (const input of [
    "a / b",
    "12:30",
    "https://",
    "path/to",
    ":joy:",
    ":joy: and more",
    "/test\nhello",
  ])
    assert.equal(fieldCompletions(input), undefined)
})
