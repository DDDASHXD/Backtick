import { resolveDocument, summarizeDocument } from "../plugins/documents"
import { ObjectId } from "mongodb"
import { cache } from "react"

import {
  bookmarks,
  comments,
  folders,
  invites,
  isRegistrationAllowed,
  memberships,
  readInstanceStatsState,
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
import { listFolderSiteContents } from "@/lib/folder-site"
import { identityImagePath } from "@/lib/identity-image-path"
import { inviteLink } from "@/lib/mail"
import { folderChain, isSiteBoundary, notePublicPath } from "@/lib/paths"
import { visiblePins } from "@/lib/pins"
import { canManageNote, canReadNote, canWriteNote } from "@/lib/permissions"
import { resolvePersonalAppearance } from "@/lib/personal-appearance"
import { newNoteDocument } from "@/lib/server/new-note"
import { getCurrentUser, getRenderUser } from "@/lib/server/session"
import type {
  Access,
  FolderRecord,
  InviteRecord,
  MemberRecord,
  NoteDocument,
  NoteRecord,
  PublicUser,
  ShellData,
  WorkspaceRole,
} from "@/lib/types"

export const publicUser = (user: UserDoc): PublicUser => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
  avatarUrl: user.avatar ? identityImagePath("account", user._id.toHexString(), user.avatar.id.toHexString()) : undefined,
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
      .project<NoteDoc>({ content: 0, documentData:0,documentSearch:0,yjsState:0 })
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
      bannerUrl: workspace.banner ? identityImagePath("banner", workspace._id.toHexString(), workspace.banner.id.toHexString()) : undefined,
      logoUrl: workspace.logo ? identityImagePath("workspace", workspace._id.toHexString(), workspace.logo.id.toHexString()) : undefined,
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
    const workspaceFolders = folderDocs
      .filter((folder) => folder.workspaceId.equals(workspace._id))
      .map(toFolder)
    const member = memberDocs.find((member) => member.workspaceId.equals(workspace._id))
    trees[workspace.slug] = {
      pins: visiblePins(workspace.pins, member?.sidebarPins, visibleNotes, workspaceFolders),
      folders: workspaceFolders,
      notes: await Promise.all(visibleNotes.map(note=>summarizeDocument(note,{id:user._id.toString()}))),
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
  const [workspaceFolders, author] = await Promise.all([
    (await folders()).find({ workspaceId: workspace._id }).toArray(),
    note.createdBy.equals(user._id)
      ? user
      : canManageNote({ id: user._id.toString() }, record, membership)
        ? (await users()).findOne({ _id: note.createdBy }, { projection: { name: 1 } })
        : null,
  ])
  return {
    user: publicUser(user),
    workspace: {
      id: workspace._id.toString(),
      name: workspace.name,
      slug: workspace.slug,
      kind: workspace.kind,
      role: membership.role,
    },
    note: await resolveDocument(record,{id:user._id.toString()}),
    folders: workspaceFolders.map(toFolder),
    authorName: author?.name,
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
      bannerUrl: workspace.banner ? identityImagePath("banner", workspace._id.toHexString(), workspace.banner.id.toHexString()) : undefined,
      logoUrl: workspace.logo ? identityImagePath("workspace", workspace._id.toHexString(), workspace.logo.id.toHexString()) : undefined,
    },
    members,
    invites: pending.map(toPendingInvite),
  }
}

export const getAdminOverview = async () => {
  const user = await getRenderUser()
  if (!user || user.role !== "admin") return null
  const [userCount, workspaceCount, noteCount, publishedCount, siteCount, commentCount, registrationAllowed, stats] =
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
      readInstanceStatsState(),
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
    telemetryAllowed: stats.telemetryAllowed !== false,
    telemetryLocked: ["0", "false", "off", "no"].includes(
      process.env.BACKTICK_TELEMETRY?.trim().toLowerCase() ?? "",
    ),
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
  const canManage = canManageNote(viewer, record, membership)
  const tree = canManage
    ? (await (await folders()).find({ workspaceId: note.workspaceId }).toArray()).map(toFolder)
    : []
  return {
    note: await resolveDocument(record,viewer),
    canWrite: canWriteNote(viewer, record, membership),
    canManage,
    isMember: Boolean(membership),
    folders: folderChain(tree, record.folderId),
  }
}

export const getSharedNote = async (shareSlug: string) => {
  const note = await (await notes()).findOne({ shareSlug, deletedAt: null })
  if (!note) return null
  const user = await getCurrentUser()
  const access = await loadReadableNote(note, user)
  if (!access) return null
  const [author, workspace] = await Promise.all([
    (await users()).findOne({ _id: note.createdBy }, { projection: { name: 1 } }),
    access.isMember
      ? (await workspaces()).findOne({ _id: note.workspaceId }, { projection: { slug: 1 } })
      : null,
  ])
  return {
    ...access,
    authorName: author?.name ?? "Someone",
    viewer: user ? publicUser(user) : null,
    editorPreferences: user && access.canWrite && note.shareView === "edit"
      ? resolvePersonalAppearance(user).preferences
      : undefined,
    workspaceNotePath: workspace ? `/w/${workspace.slug}/note/${access.note.id}` : null,
  }
}

export const getComments = async (
  noteId: string,
  surface: "share" | "publication",
  viewerId?: string | null,
  canManage = false,
) => {
  const noteObjectId = oid(noteId)
  if (!noteObjectId) return []
  const docs = await (
    await comments()
  )
    .find({
      noteId: noteObjectId,
      surface: surface === "share" ? { $ne: "publication" } : "publication",
    })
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
    canRemove: Boolean(viewerId && (canManage || comment.userId.toString() === viewerId)),
  }))
}

type PublicResolution = {
  canonicalPath: string
  folders: FolderRecord[]
  pages: NoteRecord[]
  authorName?: string
} & (
  | { kind: "note"; note: NoteDoc; site: FolderDoc | null; folder: FolderDoc | null }
  | { kind: "folder"; site: FolderDoc; folder: FolderDoc; indexNote: NoteDocument | null }
)

export const resolvePublic = async (segments: string[]): Promise<PublicResolution | null> => {
  if (segments.length === 0 || !segments[0]) return null
  const [head, ...rest] = segments
  const folderCollection = await folders()
  const noteCollection = await notes()
  const site = await folderCollection.findOne({
    siteSlug: head,
  })
  const authorName = async (note: NoteDoc) =>
    note.publication?.showAuthor === false ? undefined :
      (await (await users()).findOne({ _id: note.createdBy }, { projection: { name: 1 } }))?.name
  const path = `/p/${segments.map(encodeURIComponent).join("/")}`
  if (!site || !isSiteBoundary(toFolder(site))) {
    if (rest.length) return null
    const candidates = await noteCollection.find({
      deletedAt: null,
      "publication.status": "published",
      "publication.slug": head,
    }).project<NoteDoc>({ content: 0 }).toArray()
    const eligible = []
    for (const candidate of candidates) {
      const tree = (await folderCollection.find({ workspaceId: candidate.workspaceId }).toArray()).map(toFolder)
      if (notePublicPath(tree, toNote(candidate, false)) === path) eligible.push(candidate)
      if (eligible.length > 1) return null
    }
    if (!eligible.length) return null
    const note = await noteCollection.findOne({
      _id: eligible[0]._id, revision: eligible[0].revision, deletedAt: null,
    })
    return note ? {
      kind: "note" as const, note, site: null, folder: null, folders: [], pages: [],
      canonicalPath: path, authorName: await authorName(note),
    } : null
  }
  if (!site.publishedAt || site.deletedAt) return null
  const docs = await folderCollection.find({ workspaceId: site.workspaceId }).toArray()
  const tree = docs.map(toFolder)
  const root = toFolder(site)
  const ancestry = folderChain(tree, root.id)
  if (!ancestry.length || ancestry[0].parentId || ancestry.some((item) => item.deletedAt)) return null
  let folder = site
  let noteSlug: string | null = null
  for (const [index, segment] of rest.entries()) {
    const child = docs.find((item) => item.parentId?.equals(folder._id) && item.slug === segment && !item.deletedAt)
    if (child) {
      if (isSiteBoundary(toFolder(child))) {
        return child.publishedAt ? resolvePublic([child.siteSlug!, ...rest.slice(index + 1)]) : null
      }
      folder = child
    } else {
      if (index !== rest.length - 1) return null
      noteSlug = segment
    }
  }
  const folderId = folder._id.toString()
  const pageDocs = await noteCollection.find({
    workspaceId: site.workspaceId, deletedAt: null, "publication.status": "published",
  }).project<NoteDoc>({ content: 0 }).toArray()
  const sitePath = `/p/${encodeURIComponent(head)}`
  const { entries, folders: siteFolders } = listFolderSiteContents(root, tree, await Promise.all(pageDocs.map((note) => summarizeDocument(toNote(note, false),null))))
  const pages = entries.flatMap((entry) => entry.path ? [entry.note] : [])
  const eligible = new Set(pages.map((page) => page.id))
  const visibleDocs = pageDocs.filter((page) => eligible.has(page._id.toString()))
  const index = visibleDocs.find((page) => page._id.equals(site.siteIndexNoteId))
  const current = noteSlug ? visibleDocs.find((page) =>
    page.folderId?.equals(folder._id) && page.publication?.slug === noteSlug) :
    folderId === root.id ? index : undefined
  const note = current ? await noteCollection.findOne({
    _id: current._id, revision: current.revision, deletedAt: null,
  }) : null
  const info = { site, folder, folders: siteFolders, pages }
  if (noteSlug) return note ? {
    ...info, kind: "note" as const, note, authorName: await authorName(note),
    canonicalPath: index?._id.equals(note._id) ? sitePath : path,
  } : null
  return {
    ...info, kind: "folder" as const, canonicalPath: path,
    indexNote: note ? toNote(note, true) as NoteDocument : null,
    authorName: note ? await authorName(note) : undefined,
  }
}

export type { FolderRecord, Access }
