import assert from "node:assert/strict"
import { test } from "node:test"
import * as Y from "yjs"

import { CONTENT_FIELD } from "../lib/collab/config"
import {
  encodeYjsState,
  hydrateNoteDocument,
  readNoteMarkdown,
} from "../lib/collab/document-state"

const markdown = "# Hello\n\nCollaborative note.\n"

test("plain Markdown reseed duplicates across reconnect-shaped docs", () => {
  const serverA = new Y.Doc()
  serverA.getText(CONTENT_FIELD).insert(0, markdown)

  const client = new Y.Doc()
  Y.applyUpdate(client, Y.encodeStateAsUpdate(serverA))
  assert.equal(readNoteMarkdown(client), markdown)

  // Old bug: unload and seed Markdown again as brand-new CRDT items.
  const serverB = new Y.Doc()
  serverB.getText(CONTENT_FIELD).insert(0, markdown)
  Y.applyUpdate(client, Y.encodeStateAsUpdate(serverB))

  assert.equal(readNoteMarkdown(client), markdown + markdown)
})

test("hydrating from stored Yjs state does not duplicate on reconnect", () => {
  const first = new Y.Doc()
  assert.equal(hydrateNoteDocument(first, { content: markdown }).source, "markdown")
  const yjsState = encodeYjsState(first)

  const client = new Y.Doc()
  Y.applyUpdate(client, Y.encodeStateAsUpdate(first))
  assert.equal(readNoteMarkdown(client), markdown)

  const second = new Y.Doc()
  assert.equal(hydrateNoteDocument(second, { content: markdown, yjsState }).source, "yjs")
  Y.applyUpdate(client, Y.encodeStateAsUpdate(second))

  assert.equal(readNoteMarkdown(client), markdown)
})

test("hydrate prefers yjsState over Markdown and skips non-empty docs", () => {
  const stale = new Y.Doc()
  stale.getText(CONTENT_FIELD).insert(0, "stale")
  const yjsState = encodeYjsState(stale)

  const doc = new Y.Doc()
  assert.equal(
    hydrateNoteDocument(doc, { content: markdown, yjsState }).source,
    "yjs"
  )
  assert.equal(readNoteMarkdown(doc), "stale")

  assert.equal(
    hydrateNoteDocument(doc, { content: markdown, yjsState }).source,
    "existing"
  )
  assert.equal(readNoteMarkdown(doc), "stale")
})
