import assert from "node:assert/strict"
import { test } from "node:test"

import { lineFromHash, noteLineHash, noteLineUrl } from "../lib/editor-line-links"

test("line hashes round-trip for copy-link URLs", () => {
  assert.equal(noteLineHash(3), "L3")
  assert.equal(lineFromHash("#L3"), 3)
  assert.equal(lineFromHash("L12"), 12)
  assert.equal(lineFromHash("#heading"), null)
  assert.equal(lineFromHash("#L0"), null)
  assert.equal(
    noteLineUrl(7, "https://backtick.example/w/team/note/abc?view=edit"),
    "https://backtick.example/w/team/note/abc?view=edit#L7"
  )
})
