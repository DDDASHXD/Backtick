import assert from "node:assert/strict"
import { ObjectId } from "mongodb"
import { test } from "node:test"

import { canManageNote, canReadNote, canWriteNote } from "../lib/permissions"
import { newNoteDocument } from "../lib/server/new-note"

const author = { id: "author" }
const member = { id: "member" }
const outsider = { id: "outsider" }
const membership = { role: "member" as const }
const admin = { role: "admin" as const }

const note = {
  createdBy: author.id,
  readPermission: "workspace" as const,
  writePermission: "workspace" as const,
  deletedAt: null,
}

test("new notes default to workspace member read and write", () => {
  const doc = newNoteDocument(new ObjectId(), new ObjectId(), new ObjectId(), null)
  assert.equal(doc.readPermission, "workspace")
  assert.equal(doc.writePermission, "workspace")
})

test("workspace members can read and write default notes without managing them", () => {
  assert.equal(canReadNote(member, note, membership), true)
  assert.equal(canWriteNote(member, note, membership), true)
  assert.equal(canManageNote(member, note, membership), false)

  assert.equal(canReadNote(author, note, membership), true)
  assert.equal(canWriteNote(author, note, membership), true)
  assert.equal(canManageNote(author, note, membership), true)

  assert.equal(canManageNote(member, note, admin), true)
  assert.equal(canReadNote(outsider, note, null), false)
  assert.equal(canWriteNote(outsider, note, null), false)
})

test("note-manager scope keeps ordinary members out", () => {
  const privateNote = {
    ...note,
    readPermission: "owner" as const,
    writePermission: "owner" as const,
  }
  assert.equal(canReadNote(member, privateNote, membership), false)
  assert.equal(canWriteNote(member, privateNote, membership), false)
  assert.equal(canReadNote(member, privateNote, admin), true)
  assert.equal(canWriteNote(member, privateNote, admin), true)
})
