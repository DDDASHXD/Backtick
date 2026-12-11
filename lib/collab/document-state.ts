import { Binary } from "mongodb"
import * as Y from "yjs"

import { CONTENT_FIELD } from "@/lib/collab/config"

export type YjsStateBytes = Uint8Array | Buffer | Binary

/** Compact Yjs update bytes for durable storage. */
export const encodeYjsState = (document: Y.Doc) =>
  new Binary(Buffer.from(Y.encodeStateAsUpdate(document)))

const asUint8Array = (state: YjsStateBytes): Uint8Array => {
  if (state instanceof Binary) return new Uint8Array(state.value())
  if (Buffer.isBuffer(state)) return new Uint8Array(state.buffer, state.byteOffset, state.byteLength)
  return state
}

/**
 * Restore a note into an empty Y.Doc.
 *
 * Prefer the stored Yjs binary so reconnects merge by CRDT identity. Seeding from
 * plain Markdown on every load creates new items and duplicates content when a
 * client still holds the previous document state (reconnect, collab restart).
 */
export const hydrateNoteDocument = (
  document: Y.Doc,
  note: { content?: string | null; yjsState?: YjsStateBytes | null },
) => {
  const text = document.getText(CONTENT_FIELD)
  if (text.length > 0) return { source: "existing" as const }

  if (note.yjsState && asUint8Array(note.yjsState).byteLength > 0) {
    Y.applyUpdate(document, asUint8Array(note.yjsState))
    return { source: "yjs" as const }
  }

  if (note.content) {
    text.insert(0, note.content)
    return { source: "markdown" as const }
  }

  return { source: "empty" as const }
}

export const readNoteMarkdown = (document: Y.Doc) =>
  document.getText(CONTENT_FIELD).toString()
