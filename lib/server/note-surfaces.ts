import {grantNote,isGrant} from "@/lib/server/grants"
import { uploadOrigin } from "@/lib/cookie"
import { memberships, notes, oid, toNote, type NoteDoc, type UploadDoc, type UserDoc } from "@/lib/db"
import { markdownAttachmentIds, uploadIdFromPath } from "@/lib/markdown-attachments"
import { canManageNote, canReadNote, canWriteNote } from "@/lib/permissions"
import { resolvePublic } from "@/lib/server/queries"
import { isShareSlug } from "@/lib/slug"
import type { CommentContext, NoteRecord } from "@/lib/types"

export const isCurrentShare = (
  note: Pick<NoteDoc, "shareSlug">,
  slug: string | null | undefined,
) => Boolean(slug && note.shareSlug === slug)

type Member = Parameters<typeof canWriteNote>[2]

export const canPostPublicationComment = (
  viewer: { id: string } | null,
  note: Pick<NoteRecord, "createdBy" | "deletedAt" | "publicationCommentAudience" | "publicationCommentsEnabled">,
  membership: Member,
) => {
  if (!viewer || note.deletedAt || !note.publicationCommentsEnabled) return false
  switch (note.publicationCommentAudience ?? "signed-in") {
    case "signed-in":
      return true
    case "workspace":
      return Boolean(membership)
    case "managers":
      return canManageNote(viewer, note, membership)
    default:
      return false
  }
}

export const canWriteFromContext = (
  user: UserDoc,
  note: NoteDoc,
  membership: Member,
  shareSlug?: string | null,
) => {
  const record = toNote(note, false)
  if (!canWriteNote({ id: user._id.toString() }, record, membership)) return false
  if (membership || note.createdBy.equals(user._id)) return true
  return note.shareView === "edit" && isCurrentShare(note, shareSlug)
}

const loadShare = async (slug: string, user: UserDoc | null) => {
  if (!isShareSlug(slug)) return null
  const note = await (await notes()).findOne({ shareSlug: slug, deletedAt: null })
  if (!note) return null
  const membership = user ? await (await memberships()).findOne({
    workspaceId: note.workspaceId, userId: user._id,
  }) : null
  return canReadNote(user ? { id: user._id.toString() } : null, toNote(note, false), membership)
    ? note : null
}

const loadPublication = async (address: string) => {
  if (!/^\/p\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/.test(address)) return null
  const resolved = await resolvePublic(address.slice(3).split("/"))
  if (!resolved || resolved.canonicalPath !== address) return null
  if (resolved.kind === "note") return resolved.note
  const index = resolved.indexNote
  return index
    ? (await notes()).findOne({ _id: oid(index.id)!, revision: index.revision, deletedAt: null })
    : null
}

export const loadDiscussionNote = async (context: CommentContext, user: UserDoc) => {
  if (!context || typeof context.address !== "string") return null
  if (context.surface === "share") {
    const note = await loadShare(context.address, user)
    return note?.commentsEnabled ? note : null
  }
  if (context.surface !== "publication") return null
  const note = await loadPublication(context.address)
  return note?.publication?.commentsEnabled ? note : null
}

export const loadPostingNote = async (context: CommentContext, user: UserDoc) => {
  const note = await loadDiscussionNote(context, user)
  if (!note || context.surface !== "publication") return note
  const record = toNote(note, false)
  const needsMembership = record.publicationCommentAudience === "workspace" ||
    (record.publicationCommentAudience === "managers" && !note.createdBy.equals(user._id))
  const membership = needsMembership ? await (await memberships()).findOne({
    workspaceId: note.workspaceId, userId: user._id,
  }, { projection: { role: 1 } }) : null
  return canPostPublicationComment({ id: user._id.toString() }, record, membership) ? note : null
}

export const uploadBelongsToNote = (upload: UploadDoc, note: NoteDoc) =>
  Boolean(
    upload.noteId?.equals(note._id) ||
      note.attachmentIds?.some((id) => id.equals(upload._id)) ||
      (!upload.noteId && upload.userId.equals(note.createdBy) &&
        // Autosave can create the quick note while a draft upload is still pending.
        (!upload.draftNoteId || (note.quick && upload.draftNoteId.equals(note._id)))),
  )

export const canReadUpload = async (upload: UploadDoc, query: URLSearchParams, user: UserDoc | null) => {
  const share = query.get("share")
  const publication = query.get("publication")
  const requestedNote = query.get("note")
  if ([share, publication, requestedNote].filter((value) => value !== null).length > 1) return false
  const id = upload._id.toHexString()
  const origin = uploadOrigin()
  if (share !== null || publication !== null) {
    const [context,noteId]=share?.split("/")??[]
    if(isGrant(context)&&noteId){
      const grant=await grantNote(noteId,user?._id??null,context)
      return !!grant && uploadBelongsToNote(upload,grant.note) && (markdownAttachmentIds(grant.note.content,origin).has(id)||!!(grant.write&&user&&upload.userId.equals(user._id)&&upload.noteId?.equals(grant.note._id)))
    }
    const note = share !== null ? await loadShare(share, user) : await loadPublication(publication!)
    if (!note || !uploadBelongsToNote(upload, note)) return false
    if (publication !== null && uploadIdFromPath(note.publication?.coverPath, origin) === id) return true
    if (markdownAttachmentIds(note.content, origin).has(id)) return true
    // Let an active link editor see their new image before the first autosave.
    if (share === null || !user || !upload.userId.equals(user._id) || !upload.noteId?.equals(note._id)) return false
    const membership = await (await memberships()).findOne({
      workspaceId: note.workspaceId, userId: user._id,
    })
    return canWriteFromContext(user, note, membership, share)
  }
  if (!user) return false
  if (!upload.noteId && upload.userId.equals(user._id) &&
    (!upload.draftNoteId || requestedNote === null || upload.draftNoteId.equals(oid(requestedNote)))) return true
  const noteId = requestedNote === null ? upload.noteId ?? upload.draftNoteId : oid(requestedNote)
  if (!noteId) return false
  const note = await (await notes()).findOne({ _id: noteId, deletedAt: null })
  if (!note || !uploadBelongsToNote(upload, note)) return false
  if (!upload.noteId && !markdownAttachmentIds(note.content, origin).has(id) &&
    uploadIdFromPath(note.publication?.coverPath, origin) !== id) return false
  const membership = await (await memberships()).findOne({
    workspaceId: note.workspaceId, userId: user._id,
  })
  return Boolean((membership || note.createdBy.equals(user._id)) &&
    canReadNote({ id: user._id.toString() }, toNote(note, false), membership))
}
