import { resolveDocument, summarizeDocument } from "../plugins/documents"
import { ObjectId } from "mongodb"
import * as Y from "yjs"

import { hydrateNoteDocument, readNoteMarkdown } from "@/lib/collab/document-state"
import { appUrl } from "@/lib/cookie"
import {
  folders,
  memberships,
  notes,
  oid,
  toNote,
  workspaces,
  type NoteDoc,
} from "@/lib/db"
import { canReadNote } from "@/lib/permissions"
import { hasScope, NOTES_READ, NOTES_WRITE, type McpScope } from "@/lib/mcp/scopes"
import { canAccessWorkspace, getRequestAuth } from "@/lib/server/request-user"
import {
  createFolderFor,
  createNoteFor,
  deleteNoteFor,
  loadMembership,
  patchNoteFor,
  searchWorkspaceFor,
} from "@/lib/server/store"

/** ChatGPT needs structuredContent or note/file tools surface as {}. */
const asStructuredContent = (data: unknown): Record<string, unknown> => {
  if (data !== null && typeof data === "object" && !Array.isArray(data)) {
    return data as Record<string, unknown>
  }
  return { result: data }
}

const textResult = (data: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  structuredContent: asStructuredContent(data),
})

const errorResult = (message: string) => ({
  isError: true as const,
  content: [{ type: "text" as const, text: message }],
})

/** Prefer Yjs CRDT state when present; fall back to stored Markdown. */
const noteMarkdown = (note: NoteDoc) => {
  if (note.yjsState) {
    const document = new Y.Doc()
    try {
      hydrateNoteDocument(document, note)
      return readNoteMarkdown(document)
    } finally {
      document.destroy()
    }
  }
  return note.content ?? ""
}

const requireAuth = (needed: McpScope) => {
  const auth = getRequestAuth()
  if (!auth) return { ok: false as const, error: "Authentication required." }
  if (!hasScope(auth.scopes, needed)) {
    return {
      ok: false as const,
      error: `Missing scope ${needed}. Review access in Settings → Developer → Connected MCP apps or use an API token with this permission.`,
    }
  }
  return { ok: true as const, user: auth.user, scopes: auth.scopes }
}

const noteUrl = (workspaceSlug: string, noteId: string) =>
  `${appUrl()}/w/${workspaceSlug}/note/${noteId}`

export const listWorkspacesTool = async () => {
  const auth = requireAuth(NOTES_READ)
  if (!auth.ok) return errorResult(auth.error)
  const membershipDocs = await (await memberships()).find({ userId: auth.user._id }).toArray()
  const workspaceIds = membershipDocs.map((row) => row.workspaceId)
    .filter((id) => canAccessWorkspace(id.toString()))
  const workspaceDocs = await (await workspaces()).find({ _id: { $in: workspaceIds } }).toArray()
  const roleById = new Map(
    membershipDocs.map((row) => [row.workspaceId.toString(), row.role]),
  )
  return textResult(
    workspaceDocs
      .map((workspace) => ({
        id: workspace._id.toString(),
        name: workspace.name,
        slug: workspace.slug,
        kind: workspace.kind,
        role: roleById.get(workspace._id.toString()) ?? "member",
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  )
}

export const listFoldersTool = async (workspaceSlug: string) => {
  const auth = requireAuth(NOTES_READ)
  if (!auth.ok) return errorResult(auth.error)
  const loaded = await loadMembership(auth.user, workspaceSlug)
  if (!loaded) return errorResult("Workspace not found.")
  const docs = await (
    await folders()
  )
    .find({ workspaceId: loaded.workspace._id, deletedAt: null })
    .sort({ name: 1 })
    .toArray()
  return textResult(
    docs.map((folder) => ({
      id: folder._id.toString(),
      name: folder.name,
      parentId: folder.parentId?.toString() ?? null,
      slug: folder.slug,
    })),
  )
}

export const listNotesTool = async (input: {
  workspaceSlug: string
  folderId?: string | null
  includeQuick?: boolean
  limit?: number
}) => {
  const auth = requireAuth(NOTES_READ)
  if (!auth.ok) return errorResult(auth.error)
  const loaded = await loadMembership(auth.user, input.workspaceSlug)
  if (!loaded) return errorResult("Workspace not found.")
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 200)
  const filter: Record<string, unknown> = {
    workspaceId: loaded.workspace._id,
    deletedAt: null,
  }
  if (input.folderId) {
    const folderObject = oid(input.folderId)
    if (!folderObject) return errorResult("Invalid folderId.")
    filter.folderId = folderObject
  } else if (input.folderId === null) {
    filter.folderId = null
    if (!input.includeQuick) filter.quick = { $ne: true }
  } else if (!input.includeQuick) {
    filter.quick = { $ne: true }
  }
  const docs = await (
    await notes()
  )
    .find(filter)
    .project<NoteDoc>({ content: 0, yjsState: 0 })
    .sort({ updatedAt: -1 })
    .limit(limit)
    .toArray()
  const viewer = { id: auth.user._id.toString() }
  const visible = (await Promise.all(docs
    .map((note) => toNote({ ...note, content: "" }, false))
    .filter((note) => canReadNote(viewer, note, loaded.membership))
    .map(note=>summarizeDocument(note,viewer))))
    .map((note) => ({
      documentType:note.documentType,
      id: note.id,
      title: note.title,
      folderId: note.folderId,
      quick: note.quick,
      tags: note.tags,
      updatedAt: note.updatedAt,
      url: noteUrl(input.workspaceSlug, note.id),
    }))
  return textResult(visible)
}

export const searchNotesTool = async (workspaceSlug: string, query: string) => {
  const auth = requireAuth(NOTES_READ)
  if (!auth.ok) return errorResult(auth.error)
  const trimmed = query.trim()
  if (trimmed.length < 2) return errorResult("Query must be at least 2 characters.")
  const result = await searchWorkspaceFor(workspaceSlug, trimmed)
  return textResult({
    workspaceSlug,
    query: trimmed,
    notes: result.notes.map((note) => ({
      ...note,
      url: noteUrl(workspaceSlug, note.id),
    })),
    folders: result.folders,
  })
}

export const getNoteTool = async (workspaceSlug: string, noteId: string) => {
  const auth = requireAuth(NOTES_READ)
  if (!auth.ok) return errorResult(auth.error)
  const noteObject = oid(noteId)
  if (!noteObject) return errorResult("Invalid noteId.")
  const loaded = await loadMembership(auth.user, workspaceSlug)
  if (!loaded) return errorResult("Workspace not found.")
  const note = await (
    await notes()
  ).findOne({
    _id: noteObject,
    workspaceId: loaded.workspace._id,
    deletedAt: null,
  })
  if (!note) return errorResult("Note not found.")
  const record = toNote(note, true)
  if (!canReadNote({ id: auth.user._id.toString() }, record, loaded.membership)) {
    return errorResult("Note not found.")
  }
  const resolved = await resolveDocument(record,{id:auth.user._id.toString()})
  // Use `markdown` (not `content`) so ChatGPT does not collide with MCP content[].
  return textResult({
    id: record.id,
    title: resolved.title,
    ...(record.documentType ? {documentType:record.documentType,documentData:resolved.documentData,content:resolved.content} : {markdown: noteMarkdown(note)}),
    tags: record.tags,
    folderId: record.folderId,
    quick: record.quick,
    revision: record.revision,
    updatedAt: record.updatedAt,
    url: noteUrl(workspaceSlug, record.id),
  })
}

export const createNoteTool = async (input: {
  documentType?:string
  documentData?:unknown
  workspaceSlug: string
  folderId?: string | null
  title?: string
  content?: string
  tags?: string[]
}) => {
  const auth = requireAuth(NOTES_WRITE)
  if (!auth.ok) return errorResult(auth.error)
  const created = await createNoteFor(input.workspaceSlug, input.folderId ?? null,null,input.documentType,input.documentData)
  if (!created.ok) return errorResult(created.error)
  if (input.title !== undefined || input.content !== undefined || input.tags !== undefined) {
    const note = await (await notes()).findOne({ _id: new ObjectId(created.id) })
    if (!note) return errorResult("Note created but could not be loaded.")
    const patched = await patchNoteFor(auth.user, created.id, {
      revision: note.revision,
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.content !== undefined ? { content: input.content } : {}),
      ...(input.tags !== undefined ? { tags: input.tags } : {}),
    })
    if (!patched.ok) return errorResult(patched.error)
  }
  return textResult({
    id: created.id,
    workspaceSlug: input.workspaceSlug,
    folderId: input.folderId ?? null,
    url: noteUrl(input.workspaceSlug, created.id),
  })
}

export const updateNoteTool = async (input: {
  documentData?:unknown
  workspaceSlug: string
  noteId: string
  title?: string
  content?: string
  tags?: string[]
  revision?: number
}) => {
  const auth = requireAuth(NOTES_WRITE)
  if (!auth.ok) return errorResult(auth.error)
  const noteObject = oid(input.noteId)
  if (!noteObject) return errorResult("Invalid noteId.")
  const loaded = await loadMembership(auth.user, input.workspaceSlug)
  if (!loaded) return errorResult("Workspace not found.")
  const note = await (
    await notes()
  ).findOne({
    _id: noteObject,
    workspaceId: loaded.workspace._id,
    deletedAt: null,
  })
  if (!note) return errorResult("Note not found.")
  if (
    input.documentData === undefined &&
    input.title === undefined &&
    input.content === undefined &&
    input.tags === undefined
  ) {
    return errorResult("Provide title, content, and/or tags to update.")
  }
  const patched = await patchNoteFor(auth.user, input.noteId, {
    revision: input.revision ?? note.revision,
    documentData:input.documentData,
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.content !== undefined ? { content: input.content } : {}),
    ...(input.tags !== undefined ? { tags: input.tags } : {}),
  })
  if (!patched.ok) return errorResult(patched.error)
  return textResult({
    id: input.noteId,
    revision: patched.revision,
    url: noteUrl(input.workspaceSlug, input.noteId),
  })
}

export const createFolderTool = async (input: {
  workspaceSlug: string
  name: string
  parentId?: string | null
}) => {
  const auth = requireAuth(NOTES_WRITE)
  if (!auth.ok) return errorResult(auth.error)
  const created = await createFolderFor(
    input.workspaceSlug,
    input.parentId ?? null,
    input.name,
  )
  if (!created.ok) return errorResult(created.error)
  return textResult({
    id: created.id,
    workspaceSlug: input.workspaceSlug,
    name: input.name,
    parentId: input.parentId ?? null,
  })
}

export const trashNoteTool = async (workspaceSlug: string, noteId: string) => {
  const auth = requireAuth(NOTES_WRITE)
  if (!auth.ok) return errorResult(auth.error)
  const result = await deleteNoteFor(workspaceSlug, noteId)
  if (!result.ok) return errorResult(result.error)
  return textResult({ id: noteId, trashed: true })
}
