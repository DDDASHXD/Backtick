import assert from "node:assert/strict"
import { test } from "node:test"
import { Document } from "@hocuspocus/server"
import { ObjectId } from "mongodb"
import * as Y from "yjs"

import { CONTENT_FIELD, noteRoomName } from "../lib/collab/config"
import { hydrateNoteDocument, markdownState, readNoteMarkdown } from "../lib/collab/document-state"
import { peersFromAwareness } from "../lib/collab/presence"
import { createCollabServer } from "../lib/collab/server"
import { getClient, type NoteDoc, type UserDoc } from "../lib/db"
import { updateNoteTool } from "../lib/mcp/tools"
import { setFallbackAuth } from "../lib/server/request-user"

test("MCP writes merge into an open room, show AI presence and survive reconnect", async (t) => {
  const user = { _id: new ObjectId() } as UserDoc
  const workspace = { _id: new ObjectId(), slug: "home" }
  const content = "- [ ] Natasja"
  const note = {
    _id: new ObjectId(), workspaceId: workspace._id, createdBy: user._id,
    createdAt: new Date(), updatedAt: new Date(), revision: 1,
    content, yjsState: markdownState({}, content),
  }
  let race = false
  t.mock.method(getClient(), "db", () => ({
    collection: (name: string) => ({
      createIndex: async () => "",
      find: () => ({ toArray: async () => [] }),
      findOne: async () => name === "workspaces" ? workspace :
        name === "memberships" ? { role: "owner" } : { ...note },
      findOneAndUpdate: async (filter: { revision: number }, update: { $set: Partial<NoteDoc> }) => {
        if (race) {
          race = false
          note.content = "Gifts\n" + note.content
          note.yjsState = markdownState(note, note.content)
          note.revision++
        }
        if (filter.revision !== note.revision) return null
        Object.assign(note, update.$set)
        note.revision++
        return { ...note }
      },
    }),
  }))
  const runtime = await createCollabServer()
  const noteId = note._id.toString()
  const room = new Document(noteRoomName(noteId))
  runtime.hocuspocus.documents.set(room.name, room)
  setFallbackAuth({ user, scopes: ["notes:write"] })
  t.after(async () => {
    setFallbackAuth(null)
    runtime.hocuspocus.documents.delete(room.name)
    room.destroy()
    await runtime.destroy()
  })
  hydrateNoteDocument(room, note)
  room.getText(CONTENT_FIELD).insert(content.length, "\nHuman edit")
  const input = { noteId, workspaceSlug: workspace.slug, revision: 1, content: "- [x] Natasja" }
  const result = await updateNoteTool(input)
  assert.equal("isError" in result, false, result.content[0].text)
  assert.equal(readNoteMarkdown(room), input.content + "\nHuman edit")
  assert.equal(peersFromAwareness(room.awareness, "human")[0]?.id, "mcp")
  const stale = await updateNoteTool({ ...input, content: "stale" })
  assert.ok("isError" in stale)
  await runtime.syncMcpEdit(noteId)
  assert.equal(readNoteMarkdown(room), input.content + "\nHuman edit")
  const reconnected = new Y.Doc()
  hydrateNoteDocument(reconnected, note)
  assert.equal(readNoteMarkdown(reconnected), input.content)
  Y.applyUpdate(reconnected, Y.encodeStateAsUpdate(room))
  assert.equal(readNoteMarkdown(reconnected), readNoteMarkdown(room))
  // Another MCP edit lands between the room's read and its conditional save.
  race = true
  const flush = () => runtime.hocuspocus.hooks("onStoreDocument", {
    document: room, documentName: room.name, instance: runtime.hocuspocus,
    clientsCount: 1, lastContext: {}, lastTransactionOrigin: null,
  })
  await flush()
  assert.equal(note.content, "Gifts\n- [x] Natasja\nHuman edit")
  assert.equal(readNoteMarkdown(room), note.content)
  const revision = note.revision
  await flush()
  assert.equal(note.revision, revision)
  const reopened = new Y.Doc()
  hydrateNoteDocument(reopened, note)
  assert.equal(readNoteMarkdown(reopened), note.content)
  reopened.destroy()
  reconnected.destroy()
})
