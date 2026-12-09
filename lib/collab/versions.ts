import { ObjectId } from "mongodb"

import { MAX_AUTO_VERSIONS } from "@/lib/collab/config"
import type { NoteVersionKind, VersionSummary } from "@/lib/collab/version-types"
import { getDb, oid, type NoteDoc } from "@/lib/db"

export type { NoteVersionKind, VersionSummary } from "@/lib/collab/version-types"

export type NoteVersionDoc = {
  _id: ObjectId
  noteId: ObjectId
  createdAt: Date
  createdBy: ObjectId | null
  kind: NoteVersionKind
  label: string | null
  content: string
  revision: number
}

export const noteVersions = async () =>
  (await getDb()).collection<NoteVersionDoc>("note_versions")

export const ensureVersionIndexes = async () => {
  const collection = await noteVersions()
  await collection.createIndex({ noteId: 1, createdAt: -1 })
  await collection.createIndex({ noteId: 1, kind: 1, createdAt: -1 })
}

const toSummary = (doc: NoteVersionDoc): VersionSummary => ({
  id: doc._id.toHexString(),
  createdAt: doc.createdAt.toISOString(),
  createdBy: doc.createdBy?.toHexString() ?? null,
  kind: doc.kind,
  label: doc.label,
  revision: doc.revision,
  preview: doc.content.slice(0, 280),
})

export const listNoteVersions = async (noteId: string, limit = 100) => {
  const id = oid(noteId)
  if (!id) return []
  const rows = await (await noteVersions())
    .find({ noteId: id })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray()
  return rows.map(toSummary)
}

export const getNoteVersion = async (noteId: string, versionId: string) => {
  const noteObjectId = oid(noteId)
  const versionObjectId = oid(versionId)
  if (!noteObjectId || !versionObjectId) return null
  return (await noteVersions()).findOne({ _id: versionObjectId, noteId: noteObjectId })
}

export const insertNoteVersion = async (input: {
  noteId: ObjectId
  content: string
  revision: number
  kind: NoteVersionKind
  label?: string | null
  createdBy?: ObjectId | null
}) => {
  const doc: NoteVersionDoc = {
    _id: new ObjectId(),
    noteId: input.noteId,
    createdAt: new Date(),
    createdBy: input.createdBy ?? null,
    kind: input.kind,
    label: input.kind === "named" ? (input.label?.trim() || "Named version") : input.label ?? null,
    content: input.content,
    revision: input.revision,
  }
  await (await noteVersions()).insertOne(doc)
  if (input.kind === "auto") {
    const autos = await (await noteVersions())
      .find({ noteId: input.noteId, kind: "auto" })
      .project({ _id: 1 })
      .sort({ createdAt: -1 })
      .skip(MAX_AUTO_VERSIONS)
      .toArray()
    if (autos.length) {
      await (await noteVersions()).deleteMany({
        _id: { $in: autos.map((row) => row._id) },
      })
    }
  }
  return doc
}

export const snapshotFromNote = async (
  note: Pick<NoteDoc, "_id" | "content" | "revision">,
  options: {
    kind: NoteVersionKind
    label?: string | null
    createdBy?: ObjectId | null
  }
) =>
  insertNoteVersion({
    noteId: note._id,
    content: note.content,
    revision: note.revision,
    kind: options.kind,
    label: options.label,
    createdBy: options.createdBy,
  })
