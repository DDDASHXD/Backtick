import assert from "node:assert/strict"
import { test } from "node:test"
import { ObjectId } from "mongodb"

import { insertNoteVersion, listNoteVersions, getNoteVersion } from "../lib/collab/versions"

const hasMongo = Boolean(process.env.MONGODB_URI)

test("named versions list and load content", { skip: !hasMongo }, async () => {
  const noteId = new ObjectId()
  const created = await insertNoteVersion({
    noteId,
    content: "# Hello\n\nWorld",
    revision: 3,
    kind: "named",
    label: "Checkpoint",
    createdBy: new ObjectId(),
  })
  const listed = await listNoteVersions(noteId.toHexString())
  assert.ok(listed.some((row) => row.id === created._id.toHexString() && row.label === "Checkpoint"))
  const loaded = await getNoteVersion(noteId.toHexString(), created._id.toHexString())
  assert.equal(loaded?.content, "# Hello\n\nWorld")
  assert.equal(loaded?.revision, 3)
})
