import assert from "node:assert/strict"
import { test } from "node:test"

import { buildLineHistory, mapLineBackward } from "../lib/collab/line-history"

test("mapLineBackward follows unchanged lines through inserts above", () => {
  const before = "alpha\nbeta\ngamma"
  const after = "alpha\nNEW\nbeta\ngamma"
  assert.equal(mapLineBackward(before, after, 0), 0)
  assert.equal(mapLineBackward(before, after, 1), -1)
  assert.equal(mapLineBackward(before, after, 2), 1)
  assert.equal(mapLineBackward(before, after, 3), 2)
})

test("mapLineBackward treats in-place edits as replacements", () => {
  assert.equal(mapLineBackward("hello\nworld", "hello\nWORLD", 1), 1)
})

test("buildLineHistory returns newest-first edits for a tracked line", () => {
  const edits = buildLineHistory(
    [
      {
        id: "v1",
        createdAt: "2026-01-01T00:00:00.000Z",
        createdBy: "user-a",
        content: "hello\nworld",
      },
      {
        id: "v2",
        createdAt: "2026-01-01T01:00:00.000Z",
        createdBy: "user-b",
        content: "hello\nWORLD",
      },
    ],
    2,
    "hello\nWORLD!"
  )

  assert.equal(edits.length, 3)
  assert.equal(edits[0].text, "WORLD!")
  assert.equal(edits[0].previousText, "WORLD")
  assert.equal(edits[1].text, "WORLD")
  assert.equal(edits[1].createdBy, "user-b")
  assert.equal(edits[1].previousText, "world")
  assert.equal(edits[2].text, "world")
  assert.equal(edits[2].createdBy, "user-a")
  assert.equal(edits[2].previousText, null)
})
