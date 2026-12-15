import assert from "node:assert/strict"
import { test } from "node:test"
import { changePins, visiblePins } from "../lib/pins"

test("sidebar pins keep folders and notes in one order without duplicates", () => {
  const scope = "sidebar"
  const first = ["folder:a", "b"]
  const add = { scope, id: "c", action: "add" } as const
  const ids = changePins(first, add)
  assert.deepEqual(changePins(ids, add), ["folder:a", "b", "c"])
  const moved = changePins(ids, { scope, id: "c", action: "move", target: "folder:a" })
  assert.deepEqual(moved, ["c", "folder:a", "b"])
  assert.deepEqual(changePins(moved, { scope, id: "c", action: "remove" }), first)
  assert.deepEqual(ids, ["folder:a", "b", "c"])
})

test("reordering shared pins preserves hidden notes and ignores stale targets", () => {
  const ids = ["a", "hidden", "b", "c"]
  const move = { scope: "home", id: "a", action: "move" } as const
  assert.deepEqual(changePins(ids, { ...move, target: "b" }), ["hidden", "b", "a", "c"])
  assert.deepEqual(changePins(ids, { ...move, target: "gone" }), ids)
  assert.deepEqual(changePins(ids, { ...move, id: "gone", target: "b" }), ids)
})

test("members see shared pins for readable notes and only their own sidebar", () => {
  const shared = { home: ["private", "nested", "root", "trashed"], f: ["nested", "root"] }
  const notes = [
    { id: "nested", folderId: "f", deletedAt: null },
    { id: "root", folderId: null, deletedAt: null },
    { id: "trashed", folderId: null, deletedAt: "today" },
  ]
  const folders = [{ id: "f", deletedAt: null }]
  assert.deepEqual(visiblePins(shared, ["folder:f", "private", "nested"], notes, folders), {
    home: ["nested", "root"],
    f: ["nested"],
    sidebar: ["folder:f", "nested"],
  })
  const ownerNotes = [...notes, { id: "private", folderId: null, deletedAt: null }]
  assert.deepEqual(visiblePins(shared, [], ownerNotes, folders), {
    home: ["private", "nested", "root"],
    f: ["nested"],
    sidebar: [],
  })
})
