import type { ObjectId } from "mongodb"

import type { NoteDoc } from "@/lib/db"
import { untitledNoteTitle } from "@/lib/note-title"

export const newNoteDocument = (
  id: ObjectId,
  workspaceId: ObjectId,
  createdBy: ObjectId,
  folderId: ObjectId | null
): NoteDoc => {
  const now = new Date()
  return {
    _id: id,
    workspaceId,
    folderId,
    title: untitledNoteTitle,
    autoTitle: true,
    content: "",
    tags: [],
    createdBy,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    revision: 1,
    shareSlug: null,
    shareView: "view",
    readPermission: "workspace",
    writePermission: "workspace",
    commentsEnabled: false,
    publication: null,
  }
}
