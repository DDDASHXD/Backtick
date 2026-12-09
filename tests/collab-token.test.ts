import assert from "node:assert/strict"
import { test } from "node:test"

import { collaboratorColor, signCollabToken, verifyCollabToken } from "../lib/collab/token"
import { noteIdFromRoom, noteRoomName } from "../lib/collab/config"
import { diffLines } from "../lib/collab/diff"

test("collab tokens round-trip with write bit and color", async () => {
  const payload = {
    noteId: "aaaaaaaaaaaaaaaaaaaaaaaa",
    userId: "bbbbbbbbbbbbbbbbbbbbbbbb",
    name: "Ada",
    canWrite: true,
    color: collaboratorColor("bbbbbbbbbbbbbbbbbbbbbbbb"),
  }
  const token = await signCollabToken(payload)
  assert.deepEqual(await verifyCollabToken(token), payload)
  assert.equal(await verifyCollabToken("not-a-token"), null)
})

test("note room names are reversible", () => {
  const id = "cccccccccccccccccccccccc"
  assert.equal(noteIdFromRoom(noteRoomName(id)), id)
  assert.equal(noteIdFromRoom("other:room"), null)
})

test("diffLines marks additions and removals", () => {
  const lines = diffLines("a\nb\nc", "a\nx\nc")
  assert.deepEqual(
    lines.map((line) => [line.type, line.text]),
    [
      ["same", "a"],
      ["remove", "b"],
      ["add", "x"],
      ["same", "c"],
    ]
  )
})
