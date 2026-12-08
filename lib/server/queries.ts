import { ObjectId } from "mongodb"
import { cache } from "react"

import {
  bookmarks,
  comments,
  folders,
  invites,
  isRegistrationAllowed,
  memberships,
  notes,
  oid,
  openInvites,
  toFolder,
  toNote,
  users,
  workspaces,
  type FolderDoc,
  type InviteDoc,
  type NoteDoc,
  type UserDoc,
} from "@/lib/db"
import { inviteLink } from "@/lib/mail"
import { canManageNote, canReadNote, canWriteNote } from "@/lib/permissions"
import { newNoteDocument } from "@/lib/server/new-note"
import { getCurrentUser, getRenderUser } from "@/lib/server/session"
import type {
  Access,
  FolderRecord,
  InviteRecord,
  MemberRecord,
  NoteDocument,
  PublicUser,
  ShellData,
  WorkspaceRole,
} from "@/lib/types"

export const publicUser = (user: UserDoc): PublicUser => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
})

export const membershipFor = async (userId: ObjectId, workspaceId: ObjectId) =>
  (await memberships()).findOne({ userId, workspaceId })

export const workspaceBySlug = async (slug: string) =>
  (await workspaces()).findOne({ slug })

const toPendingInvite = (invite: InviteDoc): InviteRecord => ({
  id: invite._id.toString(),
  email: invite.email,
  role: invite.role,
  link: inviteLink(invite.token),
  expiresAt: invite.expiresAt.toISOString(),
  inApp: Boolean(invite.recipientId),
})

const ancestorSite = async (folderId: ObjectId | null) => {
  const collection = await folders()
  let current = folderId
  const seen = new Set<string>()
  while (current && !seen.has(current.toString())) {
    seen.add(current.toString())
    const folder = await collection.findOne({ _id: current })
    if (!folder || folder.deletedAt) return null
    if (folder.siteSlug && folder.publishedAt) return folder
    current = folder.parentId
  }
  return null
}

export const getShellData = cache(async (): Promise<ShellData | null> => {
  const user = await getRenderUser()
  if (!user) return null
  const memberDocs = await (
    await memberships()
  )
    .find({ userId: user._id })
    .toArray()
  const workspaceIds = memberDocs.map((member) => member.workspaceId)
  const [workspaceDocs, folderDocs, noteDocs, bookmarkDocs, memberRows, inviteRows] =
    await Promise.all([
    (await workspaces()).find({ _id: { $in: workspaceIds } }).toArray(),
    (await folders()).find({ workspaceId: { $in: workspaceIds } }).toArray(),
    (await notes())
      .find({ workspaceId: { $in: workspaceIds } })
      .project<NoteDoc>({ content: 0 })
      .toArray(),
    (await bookmarks()).find({ userId: user._id }).toArray(),
    (await memberships())
      .find({ workspaceId: { $in: workspaceIds } })
      .project<{ workspaceId: ObjectId; userId: ObjectId }>({ workspaceId: 1, userId: 1 })
      .toArray(),
    (await invites())
      .find({
        workspaceId: { $in: workspaceIds },
        kind: "workspace",
        ...openInvites(),
      })
      .project<{ workspaceId: ObjectId | null }>({ workspaceId: 1 })
      .toArray(),
  ])
  const sharedIds = new Set<string>()
  for (const row of memberRows) {
    if (!row.userId.equals(user._id)) sharedIds.add(row.workspaceId.toString())
  }
  for (const row of inviteRows) {
    if (row.workspaceId) sharedIds.add(row.workspaceId.toString())
  }
  const roleByWorkspace = new Map(
    memberDocs.map((member) => [member.workspaceId.toString(), member.role])
  )
  const trees: ShellData["trees"] = {}
  const summaries = workspaceDocs
    .map((workspace) => ({
      id: workspace._id.toString(),
      name: workspace.name,
      slug: workspace.slug,
      kind: workspace.kind,
      role: roleByWorkspace.get(workspace._id.toString()) ?? "member",
      shared: sharedIds.has(workspace._id.toString()),
    }))
    .sort((a, b) => a.name.localeCompare(b.name))

  for (const workspace of workspaceDocs) {
    const membership = { role: roleByWorkspace.get(workspace._id.toString())! }
    const visibleNotes = noteDocs
      .filter((note) => note.workspaceId.equals(workspace._id))
      .map((note) => toNote({ ...note, content: note.content ?? "" }, false))
      .filter((note) =>
        canReadNote(
          { id: user._id.toString() },
          note,
          membership,
          Boolean(note.deletedAt)
        )
      )
    trees[workspace.slug] = {
      folders: folderDocs
        .filter((folder) => folder.workspaceId.equals(workspace._id))
        .map(toFolder),
      notes: visibleNotes,
      bookmarks: bookmarkDocs.map((bookmark) => bookmark.noteId.toString()),
    }
  }

  const personal =
    summaries.find((workspace) => workspace.kind === "personal") ?? summaries[0]
  if (!personal) return null
  return {
    user: publicUser(user),
    workspaces: summaries,
    trees,
    personalSlug: personal.slug,
  }
})

export const getNoteForUser = async (slug: string, noteId: string, includeQuickDraft = false) => {
  const user = await getCurrentUser()
  const noteObjectId = oid(noteId)
  if (!user || !noteObjectId) return null
  const workspace = await workspaceBySlug(slug)
  if (!workspace) return null
  const membership = await membershipFor(user._id, workspace._id)
  if (!membership) return null
  const saved = await (await notes()).findOne({ _id: noteObjectId, workspaceId: workspace._id })
  if (!saved && !includeQuickDraft) return null
  const note = saved ?? {
    ...newNoteDocument(noteObjectId, workspace._id, user._id, null),
    revision: 0,
    quick: true,
  }
  const record = toNote(note, true) as NoteDocument
  const allowed = canReadNote(
    { id: user._id.toString() },
    record,
    membership,
    Boolean(record.deletedAt)
  )
  if (!allowed) return null
  return {
    user: publicUser(user),
    workspace: {
      id: workspace._id.toString(),
      name: workspace.name,
      slug: workspace.slug,
      kind: workspace.kind,
      role: membership.role,
    },
    note: record,
    folders: (
      await (await folders()).find({ workspaceId: workspace._id }).toArray()
    ).map(toFolder),
  }
}

export const getMembers = async (slug: string) => {
  const user = await getCurrentUser()
  if (!user) return null
  const workspace = await workspaceBySlug(slug)
  if (!workspace) return null
  const membership = await membershipFor(user._id, workspace._id)
  if (!membership) return null
  const memberDocs = await (
    await memberships()
  )
    .find({ workspaceId: workspace._id })
    .toArray()
  const people = await (
    await users()
  )
    .find({ _id: { $in: memberDocs.map((member) => member.userId) } })
    .toArray()
  const byId = new Map(people.map((person) => [person._id.toString(), person]))
  const members: MemberRecord[] = memberDocs
    .map((member) => {
      const person = byId.get(member.userId.toString())
      if (!person) return null
      return {
        id: person._id.toString(),
        name: person.name,
        email: person.email,
        role: member.role,
      }
    })
    .filter((member): member is MemberRecord => Boolean(member))
    .sort((a, b) => a.name.localeCompare(b.name))
  const pending = membership.role === "owner" || membership.role === "admin"
    ? await (await invites())
      .find({ workspaceId: workspace._id, kind: "workspace", ...openInvites() })
      .sort({ createdAt: -1 })
      .toArray()
    : []
  return {
    workspace: {
      id: workspace._id.toString(),
      name: workspace.name,
      slug: workspace.slug,
      kind: workspace.kind,
      role: membership.role as WorkspaceRole,
    },
    members,
    invites: pending.map(toPendingInvite),
  }
}

export const getAdminOverview = async () => {
  const user = await getRenderUser()
  if (!user || user.role !== "admin") return null
  const [userCount, workspaceCount, noteCount, publishedCount, siteCount, commentCount, registrationAllowed] =
    await Promise.all([
      (await users()).countDocuments(),
      (await workspaces()).countDocuments(),
      (await notes()).countDocuments({ deletedAt: null }),
      (await notes()).countDocuments({
        deletedAt: null,
        "publication.status": "published",
      }),
      (await folders()).countDocuments({
        deletedAt: null,
        publishedAt: { $ne: null },
        siteSlug: { $type: "string" },
      }),
      (await comments()).countDocuments(),
      isRegistrationAllowed(),
    ])
  return {
    counts: {
      users: userCount,
      workspaces: workspaceCount,
      notes: noteCount,
      published: publishedCount,
      sites: siteCount,
      comments: commentCount,
    },
    registrationAllowed,
  }
}

export const getAdminUsers = async () => {
  const user = await getRenderUser()
  if (!user || user.role !== "admin") return null
  const [userDocs, inviteDocs] = await Promise.all([
    (await users()).find().sort({ createdAt: -1 }).toArray(),
    (await invites()).find({ kind: "instance", ...openInvites() }).sort({ createdAt: -1 }).toArray(),
  ])
  return {
    people: userDocs.map((person) => ({
      id: person._id.toString(),
      name: person.name,
      email: person.email,
      role: person.role,
      disabled: person.disabled,
    })),
    invites: inviteDocs.map(toPendingInvite),
    currentUserId: user._id.toString(),
  }
}

export const getInvitePreview = async (token: string, user: UserDoc | null) => {
  const invite = await (
    await invites()
  ).findOne({ token, ...openInvites() })
  if (!invite) return null
  if (invite.recipientId && !invite.recipientId.equals(user?._id)) {
    return { email: null, workspaceName: null, accountExists: true, signedIn: false }
  }
  const signedIn = Boolean(user && (invite.recipientId?.equals(user._id) ?? (user.email === invite.email)))
  const existing = signedIn || Boolean(await (await users()).findOne({ email: invite.email }))
  const workspace = invite.workspaceId
    ? await (await workspaces()).findOne({ _id: invite.workspaceId })
    : null
  return {
    email: invite.email,
    workspaceName: workspace?.name ?? null,
    accountExists: existing,
    signedIn,
  }
}

export const loadReadableNote = async (note: NoteDoc, user: UserDoc | null) => {
  const record = toNote(note, true) as NoteDocument
  if (record.deletedAt) return null
  let membership: { role: WorkspaceRole } | null = null
  if (user) {
    const member = await membershipFor(user._id, note.workspaceId)
    membership = member ? { role: member.role } : null
  }
  const viewer = user ? { id: user._id.toString() } : null
  if (!canReadNote(viewer, record, membership)) {
    return null
  }
  return {
    note: record,
    canWrite: canWriteNote(viewer, record, membership),
    canManage: canManageNote(viewer, record, membership),
    folders: (
      await (await folders()).find({ workspaceId: note.workspaceId, deletedAt: null }).toArray()
    ).map(toFolder),
  }
}

export const getSharedNote = async (shareSlug: string) => {
  const note = await (await notes()).findOne({ shareSlug, deletedAt: null })
  if (!note) return null
  const user = await getCurrentUser()
  const access = await loadReadableNote(note, user)
  if (!access) return null
  const author = await (await users()).findOne({ _id: note.createdBy })
  return {
    ...access,
    authorName: author?.name ?? "Someone",
    viewer: user ? publicUser(user) : null,
  }
}

export const getComments = async (noteId: string) => {
  const noteObjectId = oid(noteId)
  if (!noteObjectId) return []
  const docs = await (
    await comments()
  )
    .find({ noteId: noteObjectId })
    .sort({ createdAt: 1 })
    .toArray()
  const people = await (
    await users()
  )
    .find({ _id: { $in: docs.map((comment) => comment.userId) } })
    .toArray()
  const names = new Map(people.map((person) => [person._id.toString(), person.name]))
  return docs.map((comment) => ({
    id: comment._id.toString(),
    body: comment.body,
    createdAt: comment.createdAt.toISOString(),
    authorName: names.get(comment.userId.toString()) ?? "Someone",
  }))
}

export const resolvePublic = async (segments: string[]) => {
  if (segments.length === 0 || !segments[0]) return null
  const [head, ...rest] = segments
  const folderCollection = await folders()
  const noteCollection = await notes()
  const site = await folderCollection.findOne({
    siteSlug: head,
    publishedAt: { $ne: null },
    deletedAt: null,
  })

  const crumbs: FolderDoc[] = []
  let folder = site
  if (site) {
    for (let index = 0; index < rest.length; index += 1) {
      const segment = rest[index]!
      const child = await folderCollection.findOne({
        workspaceId: site.workspaceId,
        parentId: folder!._id,
        slug: segment,
        deletedAt: null,
      })
      if (child) {
        crumbs.push(child)
        folder = child
        continue
      }
      if (index !== rest.length - 1) return null
      const note = await noteCollection.findOne({
        workspaceId: site.workspaceId,
        folderId: folder!._id,
        deletedAt: null,
        "publication.status": "published",
        "publication.slug": segment,
      })
      if (!note) return null
      return {
        kind: "note" as const,
        note,
        site,
        folder,
        folders: (
          await folderCollection.find({ workspaceId: site.workspaceId, deletedAt: null }).toArray()
        ).map(toFolder),
      }
    }
    return {
      kind: "folder" as const,
      site,
      folder: folder!,
      crumbs,
      folders: (
        await folderCollection.find({ workspaceId: site.workspaceId, deletedAt: null }).toArray()
      ).map(toFolder),
      notes: (
        await noteCollection
          .find({
            workspaceId: site.workspaceId,
            deletedAt: null,
            "publication.status": "published",
          })
          .toArray()
      ).map((note) => toNote(note, true) as NoteDocument),
    }
  }

  if (rest.length > 0) return null
  const note = await noteCollection.findOne({
    deletedAt: null,
    "publication.status": "published",
    "publication.slug": head,
  })
  if (!note) return null
  if (await ancestorSite(note.folderId)) return null
  return {
    kind: "note" as const,
    note,
    site: null,
    folder: null,
    folders: (
      await folderCollection.find({ workspaceId: note.workspaceId, deletedAt: null }).toArray()
    ).map(toFolder),
  }
}

export type { FolderRecord, Access }
