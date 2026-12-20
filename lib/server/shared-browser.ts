import type { ObjectId } from "mongodb"
import { notFound } from "next/navigation"

import {
  bookmarks,
  folders,
  notes,
  toFolder,
  toNote,
  workspaces as spaces,
} from "@/lib/db"
import { summarizeDocument } from "@/lib/plugins/documents"
import { grants, scopeFor } from "@/lib/server/grants"
import type { FolderRecord, NoteRecord, WorkspaceSummary } from "@/lib/types"

const sharedWorkspace = (name: string): WorkspaceSummary => ({
  id: "shared",
  name,
  slug: "shared",
  kind: "personal",
  role: "member",
  shared: true,
})

const readableFolders = async (
  workspaceId: ObjectId,
  userId: ObjectId | null,
  context: string,
) => {
  const scope = await scopeFor(workspaceId, userId, context)
  const docs = await (
    await folders()
  )
    .find({ workspaceId, deletedAt: null })
    .toArray()
  return {
    scope,
    folders: docs.filter((folder) => scope.folder(folder._id).read),
  }
}

export const loadSharedBrowser = async ({
  userId,
  context,
  parent,
}: {
  userId: ObjectId | null
  context: string
  parent?: ObjectId
}) => {
  const actor = userId ? { id: String(userId) } : null
  const folderRecords: FolderRecord[] = []
  const noteRecords: NoteRecord[] = []
  const listedNoteIds: string[] = []
  let heading = "Shared with you"
  let writable = false
  let folderId: string | null = null

  if (parent) {
    const folder = await (await folders()).findOne({ _id: parent, deletedAt: null })
    if (!folder) notFound()
    const { scope, folders: visible } = await readableFolders(
      folder.workspaceId,
      userId,
      context,
    )
    if (!scope.folder(parent).read) notFound()
    heading = folder.name
    writable = scope.folder(parent).write
    folderId = String(parent)
    const byId = new Map(visible.map((item) => [String(item._id), item]))
    const inTree = (id: string | null) => {
      let current = id
      const seen = new Set<string>()
      while (current && !seen.has(current)) {
        if (current === folderId) return true
        seen.add(current)
        current = byId.get(current)?.parentId
          ? String(byId.get(current)!.parentId)
          : null
      }
      return false
    }
    const included = new Set<string>([folderId])
    let ancestor = folder.parentId ? String(folder.parentId) : null
    while (ancestor && byId.has(ancestor) && !included.has(ancestor)) {
      included.add(ancestor)
      ancestor = byId.get(ancestor)?.parentId
        ? String(byId.get(ancestor)!.parentId)
        : null
    }
    for (const item of visible) {
      const id = String(item._id)
      if (included.has(id) || inTree(item.parentId ? String(item.parentId) : null))
        folderRecords.push(toFolder(item))
    }
    const docs = await (
      await notes()
    )
      .find(
        { workspaceId: folder.workspaceId, deletedAt: null },
        {
          projection: {
            content: 0,
            yjsState: 0,
            documentData: 0,
            documentSearch: 0,
          },
        },
      )
      .toArray()
    for (const note of docs) {
      if (!scope.note(note).read) continue
      if (!note.folderId || !inTree(String(note.folderId))) continue
      noteRecords.push(
        await summarizeDocument(
          toNote({ ...note, content: note.content ?? "" }, false),
          actor,
        ),
      )
    }
  } else {
    const workspaceIds = await (
      await grants()
    ).distinct("workspaceId", userId ? { recipient: userId } : { token: context.slice(6) })
    for (const workspaceId of workspaceIds) {
      const workspace = await (await spaces()).findOne({ _id: workspaceId })
      if (!workspace) continue
      const { scope, folders: visible } = await readableFolders(
        workspaceId,
        userId,
        context,
      )
      const direct = new Set(scope.items.map((grant) => grant.kind + grant.target))
      const sharedFolderIds = new Set(
        visible
          .filter((folder) => direct.has("folder" + folder._id))
          .map((folder) => String(folder._id)),
      )
      for (const folder of visible) {
        if (sharedFolderIds.has(String(folder._id))) folderRecords.push(toFolder(folder))
      }
      const byId = new Map(visible.map((folder) => [String(folder._id), folder]))
      const inSharedFolder = (id: string | null) => {
        let current = id
        const seen = new Set<string>()
        while (current && !seen.has(current)) {
          if (sharedFolderIds.has(current)) return true
          seen.add(current)
          current = byId.get(current)?.parentId
            ? String(byId.get(current)!.parentId)
            : null
        }
        return false
      }
      const docs = await (
        await notes()
      )
        .find(
          { workspaceId, deletedAt: null },
          {
            projection: {
              content: 0,
              yjsState: 0,
              documentData: 0,
              documentSearch: 0,
            },
          },
        )
        .toArray()
      for (const note of docs) {
        if (!scope.note(note).read) continue
        const listed = direct.has("note" + note._id)
        const nested = Boolean(note.folderId && inSharedFolder(String(note.folderId)))
        if (!listed && !nested) continue
        const record = await summarizeDocument(
          toNote({ ...note, content: note.content ?? "" }, false),
          actor,
        )
        noteRecords.push(record)
        if (listed) listedNoteIds.push(record.id)
      }
    }
  }

  const savedBookmarks = userId
    ? (await (await bookmarks()).find({ userId }).toArray()).map((bookmark) =>
        String(bookmark.noteId),
      )
    : []

  return {
    workspace: sharedWorkspace(heading),
    folders: folderRecords,
    notes: noteRecords,
    bookmarks: savedBookmarks,
    folderId,
    writable,
    heading,
    listedNoteIds,
  }
}

export const loadSharedNoteTrail = async ({
  workspaceId,
  folderId,
  userId,
  context,
}: {
  workspaceId: ObjectId
  folderId: ObjectId | null
  userId: ObjectId | null
  context: string
}) => {
  const { scope, folders: visible } = await readableFolders(
    workspaceId,
    userId,
    context,
  )
  const records = visible.map(toFolder)
  const readable = folderId
    ? records.some((folder) => folder.id === String(folderId))
    : false
  const docs = await (
    await notes()
  )
    .find(
      { workspaceId, deletedAt: null },
      {
        projection: {
          content: 0,
          yjsState: 0,
          documentData: 0,
          documentSearch: 0,
        },
      },
    )
    .toArray()
  const tags = [
    ...new Set(docs.flatMap((note) => (scope.note(note).read ? (note.tags ?? []) : []))),
  ]
  return {
    folders: records,
    folderId: readable ? String(folderId) : null,
    tags,
  }
}
