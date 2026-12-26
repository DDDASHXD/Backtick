import {grantNote,isGrant} from "@/lib/server/grants"
import { searchNotes } from "./meili"
import {pendingMentions} from "@/lib/server/mentions"
import { filterDocument, documentContext, encodeDocument, summarizeDocument } from "../plugins/documents"
import { markdownState } from "@/lib/collab/document-state"
import { notifyMcpEdit } from "@/lib/collab/notify-mcp"
import { canAccessWorkspace, getRequestAuth, isStdioRequest } from "@/lib/server/request-user"
import { randomBytes } from "node:crypto"

import { ObjectId } from "mongodb"
import { revalidatePath } from "next/cache"

import { uploadOrigin } from "@/lib/cookie"
import {
  bookmarks,
  comments,
  getDb,
  folders,
  hackmdImports,
  invalidateUserCount,
  invites,
  isRegistrationAllowed,
  memberships,
  notes,
  notifications,
  oid,
  openInvites,
  publicationPreferences,
  sessions,
  toFolder,
  toNote,
  uploads,
  users,
  workspaces,
  writeRegistrationAllowed,
  type FolderDoc,
  type InviteDoc,
  type NoteDoc,
  type UserDoc,
} from "@/lib/db"
import { folderSiteDescriptionLimit, folderSiteTitleLimit, type FolderSiteSettings } from "@/lib/folder-site"
import { inviteLink, sendInviteEmail } from "@/lib/mail"
import { markdownAttachmentIds, uploadIdFromPath } from "@/lib/markdown-attachments"
import { normalizeCustomCss } from "@/lib/note-custom-css"
import { cleanEditedNoteTags, normalizeNoteTag } from "@/lib/note-tags"
import { normalizeNoteTitle, noteTitleFromMarkdown } from "@/lib/note-title"
import { hashPassword, verifyPassword } from "@/lib/password"
import { canonicalNotePublicPath, folderChain, notePublicPath, publicationSite } from "@/lib/paths"
import { canManageNote, canReadNote, writeFitsRead } from "@/lib/permissions"
import { parseQuickNoteDraft } from "@/lib/quick-note"
import { discardIdentityImage } from "@/lib/server/identity-images"
import { imageWriter, movePublicationCoverToS3, selectImageWriteConfig, storeImage, type ParsedImage } from "@/lib/server/image-storage"
import { newNoteDocument } from "@/lib/server/new-note"
import { canWriteFromContext, loadDiscussionNote, loadPostingNote, uploadBelongsToNote } from "@/lib/server/note-surfaces"
import { pushActivity } from "@/lib/server/push"
import { deliverNotification } from "@/lib/server/notifications"
import { withPublicAddressLock } from "@/lib/server/publication-lock"
import { endSession, getCurrentUser, startSession } from "@/lib/server/session"
import { emitFolderWebhook, emitNoteWebhook } from "@/lib/server/webhooks"
import { homeWorkspaceSlug, personalWorkspaceSlug } from "@/lib/server/workspace-home"
import {
  escapeRegex,
  isEmail,
  isShareSlug,
  normalizeEmail,
  slugify,
} from "@/lib/slug"
import type { Access, CommentContext, PublicationCommentAudience, ShareView, WorkspaceRole } from "@/lib/types"
import { isWorkspaceSlug, suggestWorkspaceSlug, type WorkspaceInviteDraft } from "@/lib/workspace-setup"

export type Result<T extends object = Record<string, never>> =
  | ({ ok: true } & T)
  | { ok: false; error: string }

const fail = (error: string): Result<never> => ({ ok: false, error })

const refresh = () => {
  if (!isStdioRequest()) revalidatePath("/", "layout")
}

const duplicate = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  (error as { code: number }).code === 11000

const requireUser = async () => {
  const user = await getCurrentUser()
  if (!user) return null
  return user
}

export const loadMembership = async (user: UserDoc, slug: string) => {
  const workspace = await (await workspaces()).findOne({ slug })
  if (!workspace || !canAccessWorkspace(workspace._id.toString())) return null
  const membership = await (
    await memberships()
  ).findOne({ workspaceId: workspace._id, userId: user._id })
  if (!membership) return null
  return { workspace, membership }
}

const uniqueWorkspaceSlug = async (base: string) => {
  const collection = await workspaces()
  let slug = slugify(base)
  let n = 2
  while (await collection.findOne({ slug })) {
    slug = `${slugify(base)}-${n}`
    n += 1
  }
  return slug
}

export const uniqueFolderSlug = async (
  workspaceId: ObjectId,
  parentId: ObjectId | null,
  base: string,
  except?: ObjectId,
) => {
  const collection = await folders()
  const noteCollection = await notes()
  let slug = slugify(base)
  let n = 2
  while (
    await collection.findOne({
      workspaceId,
      parentId,
      slug,
      ...(except ? { _id: { $ne: except } } : {}),
      deletedAt: null,
    }) || (parentId && await noteCollection.findOne({
      workspaceId, folderId: parentId, deletedAt: null,
      "publication.status": "published", "publication.slug": slug,
    }, { projection: { _id: 1 } }))
  ) {
    slug = `${slugify(base)}-${n}`
    n += 1
  }
  return slug
}

const provisionUser = async (input: {
  name: string
  email: string
  password: string
  role: "admin" | "member"
  emailUnverified?: boolean
}) => {
  const email = normalizeEmail(input.email)
  const name = input.name.trim()
  if (name.length < 1 || name.length > 80) return fail("Enter a name.")
  if (!isEmail(email)) return fail("Enter a valid email.")
  if (input.password.length < 8) return fail("Use at least 8 characters.")
  if (
    input.emailUnverified &&
    (await (await invites()).findOne({
      email,
      ...openInvites(),
    }))
  ) {
    return fail("Use your invitation link to create this account.")
  }
  const user: UserDoc = {
    _id: new ObjectId(),
    name,
    email,
    ...(input.emailUnverified ? { emailUnverified: true } : {}),
    passwordHash: await hashPassword(input.password),
    role: input.role,
    disabled: false,
    createdAt: new Date(),
  }
  const [userCollection, workspaceCollection, membershipCollection] = await Promise.all([
    users(),
    workspaces(),
    memberships(),
  ])
  try {
    await userCollection.insertOne(user)
  } catch (error) {
    if (duplicate(error)) return fail("That email is already in use.")
    throw error
  }
  const workspaceId = new ObjectId()
  let slug: string
  try {
    for (let attempt = 0; ; attempt += 1) {
      slug = await uniqueWorkspaceSlug(name)
      try {
        await workspaceCollection.insertOne({
          _id: workspaceId,
          name: `${name}'s workspace`,
          slug,
          ownerId: user._id,
          kind: "personal",
          createdAt: new Date(),
        })
        break
      } catch (error) {
        if (!duplicate(error) || attempt >= 4) throw error
      }
    }
    await membershipCollection.insertOne({
      _id: new ObjectId(),
      workspaceId,
      userId: user._id,
      role: "owner",
      createdAt: new Date(),
    })
  } catch (error) {
    await Promise.allSettled([
      membershipCollection.deleteOne({ workspaceId, userId: user._id }),
      workspaceCollection.deleteOne({ _id: workspaceId }),
    ])
    await userCollection.deleteOne({ _id: user._id })
    throw error
  }
  invalidateUserCount()
  return { ok: true as const, user, slug }
}

const unclaimedInvite = (now = new Date()) => ({
  $or: [{ claim: { $exists: false } }, { "claim.until": { $lte: now } }],
})

const reserveInvite = async (invite: InviteDoc) => {
  const now = new Date()
  const claim = { id: new ObjectId(), until: new Date(now.getTime() + 120_000) }
  const reserved = await (await invites()).updateOne(
    {
      _id: invite._id,
      recipientId: invite.recipientId ?? null,
      ...openInvites(now),
      ...unclaimedInvite(now),
    },
    { $set: { claim } }
  )
  return reserved.matchedCount ? { ...invite, claim } : null
}

type ClaimedInvite = NonNullable<Awaited<ReturnType<typeof reserveInvite>>>

const releaseInvite = async (invite: ClaimedInvite) => {
  await (await invites()).updateOne(
    { _id: invite._id, "claim.id": invite.claim.id },
    { $unset: { claim: "" } }
  )
}

const fulfillInvite = async (user: UserDoc, invite: InviteDoc) => {
  if (invite.kind === "workspace" && invite.workspaceId) {
    const role = invite.role === "admin" || invite.role === "owner" ? "admin" : "member"
    await addMember(invite.workspaceId, user._id, role)
  }
  if (invite.kind === "instance" && invite.role === "admin") {
    await (await users()).updateOne({ _id: user._id }, { $set: { role: "admin" } })
    user.role = "admin"
  }
}

const finishInvite = async (invite: ClaimedInvite) => {
  const updated = await (await invites()).updateOne(
    { _id: invite._id, "claim.id": invite.claim.id },
    { $set: { acceptedAt: new Date() }, $unset: { claim: "", openKey: "" } }
  )
  if (!updated.matchedCount) throw new Error("Invitation claim was lost.")
}

export const setupAccount = async (name: string, email: string, password: string) => {
  if ((await (await users()).countDocuments()) > 0) {
    return fail("An admin already exists.")
  }
  const created = await provisionUser({ name, email, password, role: "admin" })
  if (!created.ok) return created
  await startSession(created.user)
  refresh()
  return { ok: true as const, slug: created.slug }
}

export const registerAccount = async (input: { name: string; email: string; password: string }) => {
  if (!(await isRegistrationAllowed())) return fail("Registration is closed.")
  if (await requireUser()) return fail("Sign out before creating a new account.")

  const created = await provisionUser({ ...input, role: "member", emailUnverified: true })
  if (!created.ok) return created
  await startSession(created.user)
  refresh()
  return { ok: true as const, slug: created.slug }
}

export const login = async (email: string, password: string) => {
  const user = await (await users()).findOne({ email: normalizeEmail(email) })
  if (!user || user.disabled || !(await verifyPassword(password, user.passwordHash))) {
    return fail("Email or password is wrong.")
  }
  await startSession(user)
  const slug = await homeWorkspaceSlug(user._id)
  refresh()
  return { ok: true as const, slug: slug ?? "" }
}

export const logout = async () => {
  await endSession()
  refresh()
}

export const acceptNewInvite = async (input: {
  token: string
  name: string
  password: string
}) => {
  if (typeof input.token !== "string" || !input.token) return fail("This invite is no longer valid.")
  const invite = await (
    await invites()
  ).findOne({
    token: input.token,
    recipientId: null,
    ...openInvites(),
  })
  if (!invite) return fail("This invite is no longer valid.")
  const existing = await (await users()).findOne({ email: invite.email })
  if (existing) return fail("Sign in with that email to accept the invite.")
  const reserved = await reserveInvite(invite)
  if (!reserved) return fail("This invite is no longer valid.")
  let created
  try {
    created = await provisionUser({
      name: input.name,
      email: invite.email,
      password: input.password,
      role: "member",
    })
    if (!created.ok) {
      await releaseInvite(reserved)
      return created
    }
    await fulfillInvite(created.user, reserved)
    await finishInvite(reserved)
  } catch (error) {
    await releaseInvite(reserved)
    throw error
  }
  await startSession(created.user)
  refresh()
  if (invite.workspaceId) {
    const workspace = await (
      await workspaces()
    ).findOne({ _id: invite.workspaceId })
    if (workspace) return { ok: true as const, slug: workspace.slug }
  }
  return { ok: true as const, slug: created.slug }
}

export const updateProfile = async (input: {
  name: string
  currentPassword: string
  nextPassword: string
}) => {
  const user = await requireUser()
  if (!user) return fail("Sign in first.")
  const name = input.name.trim()
  if (name.length < 1 || name.length > 80) return fail("Enter a name.")
  const patch: Partial<UserDoc> = { name }
  if (input.nextPassword) {
    if (input.nextPassword.length < 8) return fail("Use at least 8 characters.")
    if (!(await verifyPassword(input.currentPassword, user.passwordHash))) {
      return fail("Current password is wrong.")
    }
    patch.passwordHash = await hashPassword(input.nextPassword)
  }
  await (await users()).updateOne({ _id: user._id }, { $set: patch })
  refresh()
  return { ok: true as const }
}

export const createTeam = async (name: string, address = "", workspaceId = new ObjectId()) => {
  const user = await requireUser()
  if (!user) return fail("Sign in first.")
  const trimmed = name.trim()
  if (trimmed.length < 1 || trimmed.length > 80) return fail("Enter a workspace name.")
  if (address && !isWorkspaceSlug(address)) return fail("Enter a valid workspace address.")
  const collection = await workspaces()
  const sameWorkspace = { _id: workspaceId, ownerId: user._id, kind: "team" as const }
  let workspace = await collection.findOne(sameWorkspace)
  let suffix = 1
  const base = suggestWorkspaceSlug(trimmed)
  while (!workspace) {
    const tail = suffix === 1 ? "" : `-${suffix}`
    const slug = address || `${base.slice(0, 60 - tail.length).replace(/-+$/, "")}${tail}`
    const next = { ...sameWorkspace, name: trimmed, slug, createdAt: new Date() }
    try {
      await collection.insertOne(next)
      workspace = next
    } catch (error) {
      if (!duplicate(error)) throw error
      workspace = await collection.findOne(sameWorkspace)
      if (!workspace && address) return fail(`The workspace address /w/${address} is already in use.`)
      if (!workspace && await collection.findOne({ _id: workspaceId })) {
        return fail("Could not create the workspace. Try again.")
      }
      suffix += 1
    }
  }
  await addMember(workspaceId, user._id, "owner")
  refresh()
  return { ok: true as const, slug: workspace.slug, workspaceId }
}

export const renameTeam = async (slug: string, name: string) => {
  const user = await requireUser()
  if (!user) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded) return fail("Workspace not found.")
  if (loaded.membership.role === "member") return fail("You cannot rename this workspace.")
  const trimmed = name.trim()
  if (!trimmed) return fail("Enter a name.")
  await (await workspaces()).updateOne({ _id: loaded.workspace._id }, { $set: { name: trimmed } })
  refresh()
  return { ok: true as const }
}

export const deleteTeam = async (slug: string) => {
  const user = await requireUser()
  if (!user) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded) return fail("Workspace not found.")
  if (loaded.workspace.kind === "personal") return fail("The personal workspace stays.")
  if (loaded.membership.role !== "owner") return fail("Only the owner can delete it.")
  const workspaceId = loaded.workspace._id
  await (await hackmdImports()).deleteMany({ workspaceId })
  const noteIds = await (await notes())
    .find({ workspaceId })
    .project<{ _id: ObjectId }>({ _id: 1 })
    .toArray()
  const ids = noteIds.map((note) => note._id)
  await (await comments()).deleteMany({ noteId: { $in: ids } })
  await (await getDb()).collection("annotations").deleteMany({ noteId: { $in: ids } })
  await (await bookmarks()).deleteMany({ noteId: { $in: ids } })
  await (await notes()).deleteMany({ workspaceId })
  await (await folders()).deleteMany({ workspaceId })
  await (await memberships()).deleteMany({ workspaceId })
  await (await invites()).deleteMany({ workspaceId })
  const removed = await (await workspaces()).findOneAndDelete({ _id: workspaceId })
  await (await import("../plugins/store")).cleanup(workspaceId.toString())
  await discardIdentityImage(removed?.logo)
  await discardIdentityImage(removed?.banner)
  refresh()
  return { ok: true as const, slug: (await personalWorkspaceSlug(user._id)) ?? "" }
}

export const canInvite = (role: WorkspaceRole) => role === "owner" || role === "admin"

export const searchPeople = async (slug: string | null, query: string) => {
  if ((slug !== null && typeof slug !== "string") || typeof query !== "string") return []
  const trimmed = query.trim()
  if (trimmed.length < 2 || trimmed.length > 254) return []
  const user = await requireUser()
  if (!user) return []
  // A signed-in workspace creator is the only member until invitations are accepted.
  let memberIds = [user._id]
  if (slug !== null) {
    const loaded = await loadMembership(user, slug)
    if (!loaded || !canInvite(loaded.membership.role)) return []
    memberIds = await (await memberships()).distinct("userId", {
      workspaceId: loaded.workspace._id,
    })
  }
  const regex = new RegExp(escapeRegex(trimmed), "i")
  const found = await (await users())
    .find(
      { _id: { $nin: memberIds }, disabled: { $ne: true }, $or: [{ name: regex }, { email: regex }] },
      { projection: { name: 1, email: 1 } },
    )
    .sort({ name: 1, email: 1 })
    .limit(8)
    .toArray()
  return found.map((person) => ({
    id: person._id.toString(),
    name: person.name,
    email: person.email,
  }))
}

const addMember = async (
  workspaceId: ObjectId,
  userId: ObjectId,
  role: WorkspaceRole
) => {
  await (
    await memberships()
  ).updateOne(
    { workspaceId, userId },
    {
      $setOnInsert: {
        _id: new ObjectId(),
        workspaceId,
        userId,
        role,
        createdAt: new Date(),
      },
    },
    { upsert: true }
  )
}

const createInvitation = async ({
  email,
  role,
  sender,
  workspace,
  recipientId,
}: {
  email: string
  role: "admin" | "member"
  sender: UserDoc
  workspace?: { _id: ObjectId; name: string }
  recipientId?: ObjectId
}) => {
  const collection = await invites()
  const now = new Date()
  const scope = { kind: workspace ? "workspace" as const : "instance" as const, workspaceId: workspace?._id ?? null, email }
  const openKey = `${workspace?._id.toString() ?? "instance"}:${email}`
  const pending = { ...scope, ...openInvites(now) }
  let invite = await collection.findOne(pending, { sort: { createdAt: -1 } })
  if (!invite) {
    await collection.updateOne(
      { openKey, expiresAt: { $lte: now }, ...unclaimedInvite(now) },
      { $unset: { openKey: "" } }
    )
    const newInvite: InviteDoc = {
      ...scope,
      _id: new ObjectId(),
      role,
      token: randomBytes(24).toString("base64url"),
      invitedBy: sender._id,
      ...(recipientId ? { recipientId } : {}),
      openKey,
      expiresAt: new Date(now.getTime() + 1000 * 60 * 60 * 24 * 14),
      acceptedAt: null,
      createdAt: now,
    }
    try {
      await collection.insertOne(newInvite)
      invite = newInvite
    } catch (error) {
      if (!duplicate(error)) throw error
      invite = await collection.findOne(pending, { sort: { createdAt: -1 } })
      if (!invite) return fail("An invitation is already being processed. Try again.")
    }
  }
  if (invite.role !== role) {
    return fail("An invitation is pending with a different role. Revoke it before changing the role.")
  }
  if (recipientId && !invite.recipientId) {
    invite = await collection.findOneAndUpdate(
      { ...openInvites(), ...unclaimedInvite(), _id: invite._id, recipientId: null },
      { $set: { recipientId } },
      { returnDocument: "after" }
    ) ?? await collection.findOne({ ...openInvites(), _id: invite._id, recipientId })
    if (!invite) return fail("This invitation changed. Try again.")
  }

  const link = inviteLink(invite.token)
  let emailed = false
  if (invite.recipientId) {
    const name = invite.invitedBy.equals(sender._id)
      ? sender.name
      : (await (await users()).findOne({ _id: invite.invitedBy }))?.name ?? "An administrator"
    await deliverNotification({
      recipientId: invite.recipientId,
      title: workspace ? "Workspace invitation" : "Account invitation",
      body: workspace
        ? `${name} invited you to join ${workspace.name} as ${role === "admin" ? "an admin" : "a member"}.`
        : `${name} invited you to accept the ${role} role on Backtick.`,
      event: { type: "invitation", inviteId: invite._id },
    }, `invite:${invite._id}`)
  } else {
    try {
      emailed = await sendInviteEmail(email, link)
    } catch {
      emailed = false
    }
  }
  refresh()
  return { ok: true as const, link, emailed, inApp: Boolean(invite.recipientId) }
}

export const inviteMember = async (
  slug: string,
  email: string,
  role: WorkspaceRole,
  selectedUserId?: string
) => {
  if (typeof slug !== "string" || typeof email !== "string") return fail("Invalid invitation.")
  const user = await requireUser()
  if (!user) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded) return fail("Workspace not found.")
  if (!canInvite(loaded.membership.role)) return fail("You cannot invite people.")
  const normalized = normalizeEmail(email)
  if (!isEmail(normalized)) return fail("Enter a valid email.")
  const existing = await (await users()).findOne({ email: normalized })
  if (selectedUserId !== undefined && existing?._id.toString() !== selectedUserId) {
    return fail("That account does not match the recipient. Select it again.")
  }
  if (existing?.disabled) return fail("This account is disabled.")
  if (existing && await (await memberships()).findOne({
    workspaceId: loaded.workspace._id,
    userId: existing._id,
  })) return fail("This person is already a workspace member.")

  // An explicit account selection addresses that account; a typed email alone does not
  // prove that a self-registered account owns the address.
  return createInvitation({
    email: normalized,
    role: role === "admin" ? "admin" : "member",
    sender: user,
    workspace: loaded.workspace,
    recipientId: existing && (selectedUserId || !existing.emailUnverified) ? existing._id : undefined,
  })
}

export const sendWorkspaceInvites = async (slug: string, drafts: WorkspaceInviteDraft[]) => {
  const failed: { email: string; error: string }[] = []
  let linkOnly = 0
  for (const { email, role, selectedUserId } of drafts) {
    try {
      const result = await inviteMember(slug, email, role, selectedUserId)
      if (!result.ok) failed.push({ email, error: result.error })
      else if (!result.emailed && !result.inApp) linkOnly += 1
    } catch {
      failed.push({ email, error: "Could not send this invitation." })
    }
  }
  return { failed, linkOnly }
}

export const leaveWorkspaceForCurrentUser = async (slug: string) => {
  const user = await requireUser()
  if (!user) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded) return fail("Workspace not found.")
  const result = await (await memberships()).deleteOne({
    workspaceId: loaded.workspace._id,
    userId: user._id,
    role: { $in: ["admin", "member"] },
  })
  if (!result.deletedCount) return fail("You cannot leave this workspace.")
  refresh()
  return { ok: true as const, slug: await personalWorkspaceSlug(user._id) }
}

export const removeMember = async (slug: string, userId: string) => {
  const user = await requireUser()
  const targetId = oid(userId)
  if (!user || !targetId) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded) return fail("Workspace not found.")
  const target = await (
    await memberships()
  ).findOne({ workspaceId: loaded.workspace._id, userId: targetId })
  if (!target) return fail("That person is not a member.")
  const self = target.userId.equals(user._id)
  if (!self && !canInvite(loaded.membership.role)) return fail("You cannot remove members.")
  if (loaded.workspace.kind === "personal" && target.role === "owner") {
    return fail("The personal workspace owner stays.")
  }
  if (target.role === "owner") {
    const owners = await (
      await memberships()
    ).countDocuments({ workspaceId: loaded.workspace._id, role: "owner" })
    if (owners <= 1) return fail("Leave another owner first.")
  }
  await (
    await memberships()
  ).deleteOne({ workspaceId: loaded.workspace._id, userId: targetId })
  refresh()
  return { ok: true as const }
}

export const setMemberRole = async (
  slug: string,
  userId: string,
  role: WorkspaceRole
) => {
  const user = await requireUser()
  const targetId = oid(userId)
  if (!user || !targetId) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded || loaded.membership.role !== "owner") {
    return fail("Only the owner can change roles.")
  }
  if (role === "owner") return fail("Transfer is not available.")
  const target = await (
    await memberships()
  ).findOne({ workspaceId: loaded.workspace._id, userId: targetId })
  if (!target) return fail("That person is not a member.")
  if (target.role === "owner") return fail("The owner role stays.")
  await (
    await memberships()
  ).updateOne(
    { workspaceId: loaded.workspace._id, userId: targetId },
    { $set: { role } }
  )
  refresh()
  return { ok: true as const }
}

const createFolderWithAddress = async (
  slug: string,
  parentId: string | null,
  name: string
) => {
  const user = await requireUser()
  if (!user) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded) return fail("Workspace not found.")
  const trimmed = name.trim() || "Untitled folder"
  let parent: ObjectId | null = null
  if (parentId) {
    const parentObject = oid(parentId)
    if (!parentObject) return fail("Folder not found.")
    const folder = await (
      await folders()
    ).findOne({
      _id: parentObject,
      workspaceId: loaded.workspace._id,
      deletedAt: null,
    })
    if (!folder) return fail("Folder not found.")
    parent = folder._id
  }
  const now = new Date()
  const folderSlug = await uniqueFolderSlug(loaded.workspace._id, parent, trimmed)
  const id = new ObjectId()
  await (
    await folders()
  ).insertOne({
    _id: id,
    workspaceId: loaded.workspace._id,
    parentId: parent,
    name: trimmed.slice(0, 120),
    slug: folderSlug,
    siteSlug: null,
    siteIndexNoteId: null,
    publishedAt: null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  })
  pushActivity(loaded.workspace, user, "created", { name: trimmed.slice(0, 120) })
  emitFolderWebhook("folder.created", loaded.workspace, {
    _id: id,
    parentId: parent,
    name: trimmed.slice(0, 120),
  })
  refresh()
  return { ok: true as const, id: id.toString() }
}

const renameFolderWithAddress = async (slug: string, folderId: string, name: string) => {
  const user = await requireUser()
  const folderObject = oid(folderId)
  if (!user || !folderObject) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded) return fail("Workspace not found.")
  const folder = await (
    await folders()
  ).findOne({ _id: folderObject, workspaceId: loaded.workspace._id, deletedAt: null })
  if (!folder) return fail("Folder not found.")
  const trimmed = name.trim()
  if (!trimmed) return fail("Enter a name.")
  const tree = (await (await folders()).find({ workspaceId: folder.workspaceId }).toArray()).map(toFolder)
  // Renaming a public navigation label shouldn't break its URLs.
  const nextSlug = publicationSite(tree, folderId)
    ? folder.slug
    : await uniqueFolderSlug(folder.workspaceId, folder.parentId, trimmed, folder._id)
  await (
    await folders()
  ).updateOne(
    { _id: folder._id },
    { $set: { name: trimmed.slice(0, 120), slug: nextSlug, updatedAt: new Date() } }
  )
  pushActivity(loaded.workspace, user, "renamed", { name: trimmed.slice(0, 120) }, folder.name)
  emitFolderWebhook("folder.updated", loaded.workspace, {
    _id: folder._id,
    parentId: folder.parentId,
    name: trimmed.slice(0, 120),
  })
  refresh()
  return { ok: true as const }
}

const addressBusy = () => fail("Another public address is being updated. Try again.")

export const createFolderFor = async (...args: Parameters<typeof createFolderWithAddress>) =>
  await withPublicAddressLock(() => createFolderWithAddress(...args)) ?? addressBusy()

export const renameFolderFor = async (...args: Parameters<typeof renameFolderWithAddress>) =>
  await withPublicAddressLock(() => renameFolderWithAddress(...args)) ?? addressBusy()

const descendantIds = (all: FolderDoc[], root: ObjectId) => {
  const ids = new Set<string>([root.toString()])
  let grew = true
  while (grew) {
    grew = false
    for (const folder of all) {
      const id = folder._id.toString()
      const parent = folder.parentId?.toString()
      if (parent && ids.has(parent) && !ids.has(id)) {
        ids.add(id)
        grew = true
      }
    }
  }
  return [...ids].map((id) => new ObjectId(id))
}

export const deleteFolderFor = async (slug: string, folderId: string) => {
  const user = await requireUser()
  const folderObject = oid(folderId)
  if (!user || !folderObject) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded) return fail("Workspace not found.")
  const all = await (await folders()).find({ workspaceId: loaded.workspace._id }).toArray()
  const target = all.find((folder) => folder._id.equals(folderObject) && !folder.deletedAt)
  if (!target) return fail("Folder not found.")
  const ids = descendantIds(all, target._id)
  const now = new Date()
  await (
    await folders()
  ).updateMany(
    { _id: { $in: ids }, deletedAt: null },
    { $set: { deletedAt: now, updatedAt: now } }
  )
  await (
    await notes()
  ).updateMany(
    { workspaceId: loaded.workspace._id, folderId: { $in: ids }, deletedAt: null },
    { $set: { deletedAt: now, updatedAt: now } }
  )
  pushActivity(loaded.workspace, user, "trashed", target)
  emitFolderWebhook("folder.trashed", loaded.workspace, {
    _id: target._id,
    parentId: target.parentId,
    name: target.name,
  })
  refresh()
  return { ok: true as const }
}

const restoreFolderWithAddress = async (slug: string, folderId: string) => {
  const user = await requireUser()
  const folderObject = oid(folderId)
  if (!user || !folderObject) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded) return fail("Workspace not found.")
  const all = await (await folders()).find({ workspaceId: loaded.workspace._id }).toArray()
  const target = all.find((folder) => folder._id.equals(folderObject))
  if (!target?.deletedAt) return fail("Folder not found.")
  if (target.parentId && folderChain(all.map(toFolder), target.parentId.toString())
    .some((ancestor) => ancestor.deletedAt)) return fail("Restore the parent folder first.")
  const stamp = target.deletedAt
  const ids = descendantIds(all, target._id)
  const tree = all.map(toFolder)
  const affected = new Set(ids.map((id) => id.toString()))
  const restoring = tree.filter((folder) =>
    affected.has(folder.id) && folder.deletedAt === stamp.toISOString())
  const live = tree.filter((folder) => !folder.deletedAt)
  const restoringKeys = new Set<string>()
  for (const folder of restoring) {
    const key = `${folder.parentId}:${folder.slug}`
    if (restoringKeys.has(key) || live.some((other) =>
      other.parentId === folder.parentId && other.slug === folder.slug)) {
      return fail("A folder already uses an address needed for this restore.")
    }
    restoringKeys.add(key)
    if (folder.parentId && await (await notes()).findOne({
      workspaceId: loaded.workspace._id, folderId: oid(folder.parentId), deletedAt: null,
      "publication.status": "published", "publication.slug": folder.slug,
    }, { projection: { _id: 1 } })) return fail("A published page already uses a folder address.")
  }
  const restoringIds = new Set(restoring.map((folder) => folder.id))
  const nextTree = tree.map((folder) => restoringIds.has(folder.id)
    ? { ...folder, deletedAt: null } : folder)
  const publicNotes = await (await notes()).find({
    workspaceId: loaded.workspace._id, folderId: { $in: ids }, deletedAt: stamp,
    "publication.status": "published",
  }).project<NoteDoc>({ content: 0 }).toArray()
  const restoringPages = new Set<string>()
  for (const note of publicNotes) {
    const path = notePublicPath(nextTree, { ...toNote(note, false), published: true })
    if (path && (restoringPages.has(path) || await publicNoteAddressTaken(note, note.publication?.slug ?? "", nextTree))) {
      return fail("A published page already uses an address needed for this restore.")
    }
    if (path) restoringPages.add(path)
  }
  await (
    await folders()
  ).updateMany(
    { _id: { $in: ids }, deletedAt: stamp },
    { $set: { deletedAt: null, updatedAt: new Date() } }
  )
  await (
    await notes()
  ).updateMany(
    { folderId: { $in: ids }, deletedAt: stamp },
    { $set: { deletedAt: null, updatedAt: new Date() } }
  )
  pushActivity(loaded.workspace, user, "restored", target)
  emitFolderWebhook("folder.restored", loaded.workspace, {
    _id: target._id,
    parentId: target.parentId,
    name: target.name,
  })
  refresh()
  return { ok: true as const }
}

export const restoreFolderFor = async (...args: Parameters<typeof restoreFolderWithAddress>) =>
  await withPublicAddressLock(() => restoreFolderWithAddress(...args)) ?? addressBusy()

const normalizeNoteAddressSlug = (slug: string) => slug.trim().toLowerCase()

const shareAddressTaken = async (slug: string, exceptNoteId: ObjectId) =>
  Boolean(await (await notes()).findOne(
    { shareSlug: slug, _id: { $ne: exceptNoteId } },
    { projection: { _id: 1 } },
  ))

const standaloneSlugTaken = async (slug: string, exceptNoteId?: ObjectId, exceptSiteId?: ObjectId) => {
  const site = await (
    await folders()
  ).findOne({ siteSlug: slug, ...(exceptSiteId ? { _id: { $ne: exceptSiteId } } : {}) }, { projection: { _id: 1 } })
  if (site) return true
  const candidates = await (
    await notes()
  )
    .find({
      deletedAt: null,
      "publication.status": "published",
      "publication.slug": slug,
      ...(exceptNoteId ? { _id: { $ne: exceptNoteId } } : {}),
    })
    .project<Pick<NoteDoc, "workspaceId" | "folderId">>({ workspaceId: 1, folderId: 1 })
    .toArray()
  const trees = new Map<string, ReturnType<typeof toFolder>[]>()
  for (const note of candidates) {
    const workspaceId = note.workspaceId.toString()
    let tree = note.folderId ? trees.get(workspaceId) : []
    if (!tree) {
      tree = (await (await folders()).find({ workspaceId: note.workspaceId }).toArray()).map(toFolder)
      trees.set(workspaceId, tree)
    }
    if (notePublicPath(tree, { folderId: note.folderId?.toString() ?? null, published: true, publicationSlug: slug }) === `/p/${slug}`) return true
  }
  return false
}

const publicNoteAddressTaken = async (
  note: Pick<NoteDoc, "_id" | "folderId" | "workspaceId">,
  slug: string,
  candidateTree?: ReturnType<typeof toFolder>[],
) => {
  const folderId = note.folderId?.toString() ?? null
  const tree = candidateTree ?? (folderId
    ? (await (await folders()).find({ workspaceId: note.workspaceId }).toArray()).map(toFolder)
    : [])
  if (!publicationSite(tree, folderId) && await standaloneSlugTaken(slug, note._id)) return true
  if (!note.folderId) return false
  if (tree.some((folder) =>
    folder.parentId === folderId && folder.slug === slug && !folder.deletedAt)) return true
  return Boolean(await (await notes()).findOne({
    workspaceId: note.workspaceId, folderId: note.folderId, deletedAt: null,
    _id: { $ne: note._id },
    "publication.status": "published", "publication.slug": slug,
  }, { projection: { _id: 1 } }))
}

export const checkFolderSiteAddressFor = async (slug: string, folderId: string, address: string) => {
  const user = await requireUser()
  const id = oid(folderId)
  if (!user || !id) return null
  const loaded = await loadMembership(user, slug)
  if (!loaded || !canInvite(loaded.membership.role)) return null
  const folder = await (await folders()).findOne({
    _id: id, workspaceId: loaded.workspace._id, deletedAt: null,
  }, { projection: { _id: 1 } })
  if (!folder) return null
  const normalized = normalizeNoteAddressSlug(address)
  return { available: isShareSlug(normalized) && !await standaloneSlugTaken(normalized, undefined, id) }
}

const publishFolderWithAddress = async (
  slug: string,
  folderId: string,
  siteSlug: string,
  indexNoteId: string | null,
  settings?: FolderSiteSettings,
) => {
  const user = await requireUser()
  const folderObject = oid(folderId)
  if (!user || !folderObject) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded || !canInvite(loaded.membership.role)) {
    return fail("You cannot publish this folder.")
  }
  const normalized = typeof siteSlug === "string" ? siteSlug.trim().toLowerCase() : ""
  if (!isShareSlug(normalized)) {
    return fail("Use up to 80 letters or numbers, separated by single hyphens or underscores.")
  }
  if (settings !== undefined && (!settings ||
    typeof settings.title !== "string" || typeof settings.description !== "string" ||
    typeof settings.indexable !== "boolean")) {
    return fail("Invalid site settings.")
  }
  const all = await (await folders()).find({ workspaceId: loaded.workspace._id }).toArray()
  const folder = all.find((item) => item._id.equals(folderObject) && !item.deletedAt)
  if (!folder) return fail("Folder not found.")
  const tree = all.map(toFolder)
  const ancestry = folderChain(tree, folderId)
  if (!ancestry.length || ancestry[0].parentId || ancestry.some((item) => item.deletedAt)) {
    return fail("Restore the parent folder before publishing.")
  }
  if (await standaloneSlugTaken(normalized, undefined, folder._id)) {
    return fail("That site address is already used.")
  }
  let index: ObjectId | null = null
  if (indexNoteId) {
    const noteObject = oid(indexNoteId)
    const note = noteObject
      ? await (await notes()).findOne({ _id: noteObject, workspaceId: loaded.workspace._id, deletedAt: null })
      : null
    const candidateTree = tree.map((item) => item.id === folderId
      ? { ...item, siteSlug: normalized, publishedAt: new Date().toISOString(), siteOffline: false }
      : item)
    if (!note || !note.publication?.slug ||
      !notePublicPath(candidateTree, toNote(note, false))?.startsWith(`/p/${normalized}/`) ||
      await publicNoteAddressTaken(note, note.publication.slug, candidateTree)) {
      return fail("Choose a published page belonging to this site.")
    }
    index = note._id
  }
  await (
    await folders()
  ).updateOne(
    { _id: folder._id },
    {
      $set: {
        siteSlug: normalized,
        siteOffline: false,
        siteIndexNoteId: index,
        ...(settings ? {
          siteTitle: settings.title.trim().slice(0, folderSiteTitleLimit),
          siteDescription: settings.description.trim().slice(0, folderSiteDescriptionLimit),
          siteIndexable: settings.indexable,
        } : {}),
        publishedAt: folder.publishedAt ?? new Date(),
        updatedAt: new Date(),
      },
    }
  )
  refresh()
  return { ok: true as const, path: `/p/${normalized}` }
}

const unpublishFolderWithAddress = async (slug: string, folderId: string) => {
  const user = await requireUser()
  const folderObject = oid(folderId)
  if (!user || !folderObject) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded || !canInvite(loaded.membership.role)) return fail("You cannot unpublish this folder.")
  const outcome = await (
    await folders()
  ).updateOne(
    { _id: folderObject, workspaceId: loaded.workspace._id, deletedAt: null, siteSlug: { $type: "string" } },
    { $set: { siteOffline: true, publishedAt: null, updatedAt: new Date() } }
  )
  if (!outcome.matchedCount) return fail("Site not found.")
  refresh()
  return { ok: true as const }
}

export const publishFolderFor = async (...args: Parameters<typeof publishFolderWithAddress>) =>
  await withPublicAddressLock(() => publishFolderWithAddress(...args)) ?? addressBusy()

export const unpublishFolderFor = async (...args: Parameters<typeof unpublishFolderWithAddress>) =>
  await withPublicAddressLock(() => unpublishFolderWithAddress(...args)) ?? addressBusy()

async function prepareNoteTags(
  note: NoteDoc,
  tags: string[],
  userId: ObjectId,
  role?: WorkspaceRole
) {
  const existing = new Set(note.tags ?? [])
  const legacy = [...new Set(tags.filter(
    (tag) => !existing.has(tag) && tag !== normalizeNoteTag(tag)
  ))]
  // Keep an imported tag's exact name when it is already visible in this workspace.
  const available = role && legacy.length
    ? await (await notes()).distinct("tags", {
        workspaceId: note.workspaceId,
        deletedAt: null,
        tags: { $in: legacy },
        ...(role === "member"
          ? {
              $or: [
                { createdBy: userId },
                { readPermission: { $in: ["workspace", "link"] } },
              ],
            }
          : {}),
      })
    : []
  return cleanEditedNoteTags(tags, [...existing], available)
}

export const createNoteFor = async (slug: string, folderId: string | null, tag: string | null = null, documentType?: string, data?: unknown) => {
  const user = await requireUser()
  if (!user) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded) return fail("Workspace not found.")
  let parent: ObjectId | null = null
  if (folderId) {
    const parentObject = oid(folderId)
    const folder = parentObject
      ? await (
          await folders()
        ).findOne({
          _id: parentObject,
          workspaceId: loaded.workspace._id,
          deletedAt: null,
        })
      : null
    if (!folder) return fail("Folder not found.")
    parent = folder._id
  }
  const id = new ObjectId()
  const document = newNoteDocument(id, loaded.workspace._id, user._id, parent)
  if (documentType) {
    document.documentType = documentType
    document.autoTitle = false
    try {
      Object.assign(document, await encodeDocument(documentContext(toNote(document,false), {id:user._id.toString()}), data, "create"))
    } catch { return fail("Unable to initialize document.") }
  }
  if (tag !== null) {
    if (typeof tag !== "string" || !tag.trim()) return fail("Invalid tag.")
    document.tags = await prepareNoteTags(document, [tag], user._id, loaded.membership.role)
  }
  await (await notes()).insertOne(document)
  pushActivity(loaded.workspace, user, "created", document)
  emitNoteWebhook("note.created", loaded.workspace, document,user._id.toString())
  refresh()
  return { ok: true as const, id: id.toString() }
}

export const startQuickNoteFor = async (slug: string) => {
  const user = await requireUser()
  if (!user) return fail("Sign in first.")
  if (!(await loadMembership(user, slug))) return fail("Workspace not found.")
  return { ok: true as const, id: new ObjectId().toHexString() }
}

export const duplicateNoteFor = async (slug: string, noteId: string) => {
  const user = await requireUser()
  const noteObject = oid(noteId)
  if (!user || !noteObject) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded) return fail("Workspace not found.")
  const note = await (
    await notes()
  ).findOne({ _id: noteObject, workspaceId: loaded.workspace._id, deletedAt: null })
  if (!note) return fail("Note not found.")
  const record = toNote(note, true)
  if (!canReadNote({ id: user._id.toString() }, record, loaded.membership)) {
    return fail("Note not found.")
  }
  const now = new Date()
  const id = new ObjectId()
  const referenced = [...markdownAttachmentIds(note.content, uploadOrigin())].map((value) => oid(value)!)
  const inherited = referenced.length
    ? (await (await uploads()).find({ _id: { $in: referenced } }).toArray())
      .filter((upload) => uploadBelongsToNote(upload, note)).map((upload) => upload._id)
    : []
  const copy: NoteDoc = {
    ...note,
    _id: id,
    title: `Copy of ${note.title}`.slice(0, 200),
    autoTitle: false,
    createdBy: user._id,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    revision: 1,
    shareSlug: null,
    readPermission: "workspace",
    writePermission: "workspace",
    commentsEnabled: false,
    publication: null,
    attachmentIds: inherited,
  }
  await (await notes()).insertOne(copy)
  pushActivity(loaded.workspace, user, "created", copy)
  refresh()
  return { ok: true as const, id: id.toString() }
}

export const deleteNoteFor = async (slug: string, noteId: string) => {
  const user = await requireUser()
  const noteObject = oid(noteId)
  if (!user || !noteObject) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded) return fail("Workspace not found.")
  const note = await (
    await notes()
  ).findOne({ _id: noteObject, workspaceId: loaded.workspace._id, deletedAt: null })
  if (!note) return fail("Note not found.")
  const record = toNote(note, false)
  if (!canManageNote({ id: user._id.toString() }, record, loaded.membership)) {
    return fail("You cannot delete this note.")
  }
  await (
    await notes()
  ).updateOne({ _id: note._id }, { $set: { deletedAt: new Date(), updatedAt: new Date() } })
  pushActivity(loaded.workspace, user, "trashed", note)
  emitNoteWebhook("note.trashed", loaded.workspace, note,user._id.toString())
  refresh()
  return { ok: true as const }
}

const restoreNoteWithAddress = async (slug: string, noteId: string) => {
  const user = await requireUser()
  const noteObject = oid(noteId)
  if (!user || !noteObject) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded) return fail("Workspace not found.")
  const note = await (
    await notes()
  ).findOne({ _id: noteObject, workspaceId: loaded.workspace._id })
  if (!note?.deletedAt) return fail("Note not found.")
  const tree = (await (await folders()).find({ workspaceId: note.workspaceId }).toArray()).map(toFolder)
  if (folderChain(tree, note.folderId?.toString() ?? null).some((folder) => folder.deletedAt)) {
    return fail("Restore the folder first.")
  }
  if (note.publication?.status === "published" && note.publication.slug &&
    await publicNoteAddressTaken(note, note.publication.slug, tree)) {
    return fail("A published page already uses this note’s address.")
  }
  await (
    await notes()
  ).updateOne({ _id: note._id }, { $set: { deletedAt: null, updatedAt: new Date() } })
  pushActivity(loaded.workspace, user, "restored", note)
  emitNoteWebhook("note.restored", loaded.workspace, note,user._id.toString())
  refresh()
  return { ok: true as const }
}

export const restoreNoteFor = async (...args: Parameters<typeof restoreNoteWithAddress>) =>
  await withPublicAddressLock(() => restoreNoteWithAddress(...args)) ?? addressBusy()

const moveNoteWithAddress = async (
  slug: string,
  noteId: string,
  destination: { folderId: string | null; quick: boolean }
) => {
  const user = await requireUser()
  const noteObject = oid(noteId)
  if (!user || !noteObject) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded) return fail("Workspace not found.")
  const note = await (
    await notes()
  ).findOne({ _id: noteObject, workspaceId: loaded.workspace._id, deletedAt: null })
  if (!note) return fail("Note not found.")
  const record = toNote(note, false)
  if (!canManageNote({ id: user._id.toString() }, record, loaded.membership)) {
    return fail("You cannot move this note.")
  }

  const quick = destination.quick === true
  let parent: ObjectId | null = null
  if (!quick && destination.folderId) {
    const parentObject = oid(destination.folderId)
    const folder = parentObject
      ? await (
          await folders()
        ).findOne({
          _id: parentObject,
          workspaceId: loaded.workspace._id,
          deletedAt: null,
        })
      : null
    if (!folder) return fail("Folder not found.")
    parent = folder._id
  }

  const nextFolderId = parent?.toString() ?? null
  const currentFolderId = note.folderId?.toString() ?? null
  if (Boolean(note.quick) === quick && currentFolderId === nextFolderId) {
    return { ok: true as const }
  }

  const tree = (await (await folders()).find({ workspaceId: loaded.workspace._id }).toArray()).map(toFolder)
  if (
    note.publication?.status === "published" &&
    note.publication.slug &&
    (await publicNoteAddressTaken(
      { ...note, folderId: parent },
      note.publication.slug,
      tree
    ))
  ) {
    return fail("A published page already uses this note’s address in that location.")
  }

  const previousSite = publicationSite(tree, currentFolderId)
  const nextSite = publicationSite(tree, nextFolderId)
  if (
    previousSite?.siteIndexNoteId === noteId &&
    previousSite.id !== nextSite?.id
  ) {
    const siteObject = oid(previousSite.id)
    if (siteObject) {
      await (
        await folders()
      ).updateOne(
        { _id: siteObject, workspaceId: loaded.workspace._id },
        { $set: { siteIndexNoteId: null, updatedAt: new Date() } }
      )
    }
  }

  await (
    await notes()
  ).updateOne(
    { _id: note._id },
    {
      $set: {
        folderId: parent,
        quick,
        updatedAt: new Date(),
      },
    }
  )
  pushActivity(loaded.workspace, user, "moved", note)
  emitNoteWebhook("note.updated", loaded.workspace, {
    ...note,
    folderId: parent,
  })
  refresh()
  return { ok: true as const }
}

export const moveNoteFor = async (...args: Parameters<typeof moveNoteWithAddress>) =>
  await withPublicAddressLock(() => moveNoteWithAddress(...args)) ?? addressBusy()

export const toggleBookmarkFor = async (noteId: string) => {
  const user = await requireUser()
  const noteObject = oid(noteId)
  if (!user || !noteObject) return fail("Sign in first.")
  const note = await (await notes()).findOne({ _id: noteObject, deletedAt: null })
  if (!note) return fail("Note not found.")
  const membership = await (
    await memberships()
  ).findOne({ workspaceId: note.workspaceId, userId: user._id })
  const record = toNote(note, false)
  if (!canReadNote({ id: user._id.toString() }, record, membership)) {
    return fail("Note not found.")
  }
  const collection = await bookmarks()
  const existing = await collection.findOne({ userId: user._id, noteId: note._id })
  if (existing) {
    await collection.deleteOne({ _id: existing._id })
    refresh()
    return { ok: true as const, bookmarked: false }
  }
  await collection.insertOne({
    _id: new ObjectId(),
    userId: user._id,
    noteId: note._id,
    createdAt: new Date(),
  })
  refresh()
  return { ok: true as const, bookmarked: true }
}

export const paletteNotesFor = async (slug: string, query: string) => {
  const user = await requireUser()
  if (!user || query.trim().length < 2) return []
  const loaded = await loadMembership(user, slug)
  if (!loaded) return []
  const matches = await searchNotes(
    await notes(), loaded.workspace._id, user._id, loaded.membership.role, query.trim()
  )
  return matches.map(({ result }) => result)
}

export const searchWorkspaceFor = async (slug: string, query: string) => {
  const user = await requireUser()
  if (!user) return { notes: [], folders: [] }
  const loaded = await loadMembership(user, slug)
  const trimmed = query.trim()
  if (!loaded || trimmed.length < 2) return { notes: [], folders: [] }
  const regex = new RegExp(escapeRegex(trimmed), "i")
  const [foundNotes, foundFolders] = await Promise.all([
    searchNotes(await notes(), loaded.workspace._id, user._id, loaded.membership.role, trimmed)
      .then((hits) => hits.slice(0, 30).map(({ row }) => row)),
    (await folders())
      .find({
        workspaceId: loaded.workspace._id,
        deletedAt: null,
        name: regex,
      })
      .limit(20)
      .toArray(),
  ])
  return {
    notes: await Promise.all(foundNotes
      .map((note) => toNote(note, false))
      .filter((note) => canReadNote({ id: user._id.toString() }, note, loaded.membership))
      .map(async (record) => {
        const note = await summarizeDocument(record,{id:user._id.toString()})
        const result = await filterDocument("search",note,{...documentContext(record,{id:user._id.toString()}),query:trimmed})
        return {id:record.id,title:result.title,folderId:record.folderId,documentType:record.documentType}
      })),
    folders: foundFolders.map((folder) => ({
      id: folder._id.toString(),
      name: folder.name,
    })),
  }
}

export type NotePatch = {
  documentData?: unknown
  revision: number
  content?: string
  title?: string
  tags?: string[]
  customCss?: string
  share?: {
    slug: string | null
    view: ShareView
    read: Access
    write: Access
    commentsEnabled: boolean
  }
  publication?: {
    status: "draft" | "published"
    description: string
    topics: string[]
    slug: string
    coverPath: string | null
    commentsEnabled: boolean
    title?: string
    indexable?: boolean
    showAuthor?: boolean
    showTopics?: boolean
    commentAudience?: PublicationCommentAudience
  }
}

export const checkNoteAddressFor = async (
  user: UserDoc,
  noteId: string,
  addressType: string | null,
  inputSlug: string | null,
) => {
  const id = oid(noteId)
  const slug = normalizeNoteAddressSlug(inputSlug ?? "")
  if (!id || (addressType !== "share" && addressType !== "publication") || !isShareSlug(slug)) {
    return { ok: false as const, status: 400, error: "Invalid address check." }
  }
  const note = await (await notes()).findOne(
    { _id: id, deletedAt: null },
    { projection: { workspaceId: 1, folderId: 1, createdBy: 1 } },
  )
  if (!note) return { ok: false as const, status: 404, error: "Note not found." }
  const membership = note.createdBy.equals(user._id) ? null : await (await memberships()).findOne({
    workspaceId: note.workspaceId, userId: user._id,
  }, { projection: { role: 1 } })
  if (!canManageNote({ id: user._id.toString() }, { createdBy: note.createdBy.toString(), deletedAt: null }, membership)) {
    return { ok: false as const, status: 404, error: "Note not found." }
  }
  const taken = addressType === "share"
    ? await shareAddressTaken(slug, note._id)
    : await publicNoteAddressTaken(note, slug)
  return { ok: true as const, available: !taken }
}

const cleanTags = (tags: string[]) =>
  [...new Set(tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean))]
    .slice(0, 20)
    .map((tag) => tag.slice(0, 40))

export const createQuickNoteFor = async (user: UserDoc, noteId: string, input: unknown) => {
  const id = oid(noteId)
  const draft = parseQuickNoteDraft(input)
  if (!id || !draft) {
    return { ok: false as const, status: 400, error: "Enter a title or some Markdown." }
  }
  const loaded = await loadMembership(user, draft.workspace)
  if (!loaded) return { ok: false as const, status: 404, error: "Workspace not found." }

  const note = {
    ...newNoteDocument(id, loaded.workspace._id, user._id, null),
    quick: true,
    autoTitle: draft.title === undefined,
    title: draft.title === undefined
      ? noteTitleFromMarkdown(draft.content)
      : normalizeNoteTitle(draft.title),
    content: draft.content,
    pendingMentions: pendingMentions({content:""},draft.content),
    tags: cleanTags(draft.tags),
  }
  try {
    // Retrying the first save can match the original insert, but must never overwrite a note.
    const result = await (await notes()).findOneAndUpdate(
      {
        _id: id,
        workspaceId: note.workspaceId,
        createdBy: note.createdBy,
        quick: true,
        deletedAt: null,
        revision: 1,
        autoTitle: note.autoTitle,
        title: note.title,
        content: note.content,
        tags: note.tags,
      },
      { $setOnInsert: note },
      { upsert: true, returnDocument: "after", includeResultMetadata: true }
    )
    const saved = result.value
    if (result.lastErrorObject?.upserted) pushActivity(loaded.workspace, user, "created", note)
    if (!saved) throw new Error("Quick note creation did not return a note.")
    const referenced = [...markdownAttachmentIds(saved.content, uploadOrigin())].map((value) => oid(value)!)
    if (referenced.length) {
      await (await uploads()).updateMany(
        { _id: { $in: referenced }, userId: user._id, noteId: null,
          $or: [{ draftNoteId: { $exists: false } }, { draftNoteId: saved._id }] },
        { $set: { noteId: saved._id } },
      )
    }
    refresh()
    return { ok: true as const, revision: saved.revision }
  } catch (error) {
    if (!duplicate(error)) throw error
    return { ok: false as const, status: 409, error: "This note changed somewhere else." }
  }
}

export const patchNoteFor = async (
  user: UserDoc | null,
  noteId: string,
  patch: NotePatch,
  shareSlug?: string | null,
) => {
  if (patch?.publication !== undefined) {
    return await withPublicAddressLock(() => patchNoteWithAddress(user, noteId, patch, shareSlug))
      ?? { ok: false as const, status: 409, error: "Another public address is being updated. Try again.", revision: undefined }
  }
  return patchNoteWithAddress(user, noteId, patch, shareSlug)
}

const patchNoteWithAddress = async (
  user: UserDoc | null,
  noteId: string,
  patch: NotePatch,
  shareSlug?: string | null,
) => {
  const noteObject = oid(noteId)
  if (!noteObject || !Number.isInteger(patch?.revision)) {
    return { ok: false as const, status: 400, error: "Invalid note." }
  }
  const note = await (await notes()).findOne({ _id: noteObject, deletedAt: null })
  if (!note || !canAccessWorkspace(note.workspaceId.toString())) {
    return { ok: false as const, status: 404, error: "Note not found." }
  }
  const membership = user ? await (
    await memberships()
  ).findOne({ workspaceId: note.workspaceId, userId: user._id }) : null
  const record = toNote(note, false)
  const viewer = user ? { id: user._id.toString() } : null
  const writing =
    patch.documentData !== undefined ||
    patch.content !== undefined ||
    patch.title !== undefined ||
    patch.tags !== undefined ||
    patch.customCss !== undefined
  const managing = patch.share !== undefined || patch.publication !== undefined
  const scoped=isGrant(shareSlug)
  if (scoped && (managing || patch.customCss !== undefined)) return {ok:false as const,status:403,error:"You cannot change settings."}
  if (writing && !(scoped ? (await grantNote(noteId,user?._id??null,shareSlug))?.write : user && canWriteFromContext(user,note,membership,shareSlug))) {
    return { ok: false as const, status: 403, error: "You cannot edit this note." }
  }
  if (managing && !canManageNote(viewer, record, membership)) {
    return { ok: false as const, status: 403, error: "You cannot change sharing." }
  }
  if (!writing && !managing) {
    return { ok: false as const, status: 400, error: "Nothing to update." }
  }
  if (note.revision !== patch.revision) {
    return { ok: false as const, status: 409, error: "This note changed somewhere else.", revision: note.revision }
  }
  if (writing) {
    try {
      const {title,content,documentData,tags,customCss}=await filterDocument("patch",
        {title:patch.title,content:patch.content,documentData:patch.documentData,tags:patch.tags,customCss:patch.customCss},
        {...documentContext(record,viewer),note:toNote(note,true)})
      patch={...patch,title,content,documentData,tags,customCss}
    } catch {return {ok:false as const,status:400,error:"Document update rejected."}}
  }
  const $set: Partial<NoteDoc> = { updatedAt: new Date() }
  const $unset: Record<string, ""> = {}
  if (patch.title !== undefined) {
    if (typeof patch.title !== "string") {
      return { ok: false as const, status: 400, error: "Invalid title." }
    }
    $set.title = normalizeNoteTitle(patch.title)
    $set.autoTitle = false
  }
  if (patch.documentData !== undefined || (note.documentType && patch.content !== undefined)) {
    if (!note.documentType || (patch.content !== undefined && patch.documentData !== undefined))
      return {ok:false as const,status:400,error:"Invalid document patch."}
    try {
      Object.assign($set, await encodeDocument(documentContext(record,viewer),
        patch.content !== undefined ? patch.content : patch.documentData,
        patch.content !== undefined ? "import" : "patch", note.documentData))
    } catch { return {ok:false as const,status:400,error:"Document update rejected."} }
  } else if (patch.content !== undefined) {
    if (typeof patch.content !== "string") {
      return { ok: false as const, status: 400, error: "Invalid content." }
    }
    if (patch.content.length > 500_000) {
      return { ok: false as const, status: 400, error: "This note is too long." }
    }
    $set.content = patch.content
    $set.pendingMentions = pendingMentions(note,patch.content)
    if (getRequestAuth() || note.yjsState) $set.yjsState = markdownState(note, patch.content)
    else $unset.yjsState = ""
    if (patch.title === undefined && note.autoTitle === true) {
      $set.title = noteTitleFromMarkdown(patch.content)
    }
  }
  if (patch.customCss !== undefined) {
    const css = normalizeCustomCss(patch.customCss)
    if (css === null) {
      return { ok: false as const, status: 400, error: "Invalid custom CSS." }
    }
    if (css) $set.customCss = css
    else $unset.customCss = ""
  }
  if (patch.tags !== undefined) {
    if (!Array.isArray(patch.tags) || patch.tags.some((tag) => typeof tag !== "string")) {
      return { ok: false as const, status: 400, error: "Invalid tags." }
    }
    $set.tags = await prepareNoteTags(note, patch.tags, user?._id??note.createdBy, membership?.role)
  }
  if (patch.share !== undefined) {
    if (!patch.share || (patch.share.slug !== null && typeof patch.share.slug !== "string") ||
      !["edit", "view", "book", "slide"].includes(patch.share.view) ||
      !["owner", "workspace", "link"].includes(patch.share.read) ||
      !["owner", "workspace", "link"].includes(patch.share.write) ||
      typeof patch.share.commentsEnabled !== "boolean") {
      return { ok: false as const, status: 400, error: "Invalid share settings." }
    }
    if (!writeFitsRead(patch.share.write, patch.share.read)) {
      return {
        ok: false as const,
        status: 400,
        error: "Write access cannot be wider than read access.",
      }
    }
    const slug = normalizeNoteAddressSlug(patch.share.slug ?? "") || null
    if (slug && !isShareSlug(slug)) {
      return { ok: false as const, status: 400, error: "That share address is not valid." }
    }
    if (slug && await shareAddressTaken(slug, note._id)) {
      return { ok: false as const, status: 400, error: "That share address is already used." }
    }
    $set.shareSlug = slug
    $set.shareView = patch.share.view
    $set.readPermission = patch.share.read
    $set.writePermission = patch.share.write
    $set.commentsEnabled = patch.share.commentsEnabled
  }
  if (patch.publication !== undefined) {
    if (!patch.publication || !["draft", "published"].includes(patch.publication.status) ||
      typeof patch.publication.slug !== "string" || typeof patch.publication.description !== "string" ||
      typeof patch.publication.commentsEnabled !== "boolean" ||
      (patch.publication.title !== undefined && typeof patch.publication.title !== "string") ||
      (patch.publication.indexable !== undefined && typeof patch.publication.indexable !== "boolean") ||
      (patch.publication.showAuthor !== undefined && typeof patch.publication.showAuthor !== "boolean") ||
      (patch.publication.showTopics !== undefined && typeof patch.publication.showTopics !== "boolean") ||
      (patch.publication.commentAudience !== undefined &&
        !["signed-in", "workspace", "managers"].includes(patch.publication.commentAudience)) ||
      (patch.publication.coverPath !== null && typeof patch.publication.coverPath !== "string") ||
      !Array.isArray(patch.publication.topics) || patch.publication.topics.some((topic) => typeof topic !== "string")) {
      return { ok: false as const, status: 400, error: "Invalid publication settings." }
    }
    const slug = normalizeNoteAddressSlug(patch.publication.slug)
    if ((slug || patch.publication.status === "published") && !isShareSlug(slug)) {
      return { ok: false as const, status: 400, error: "That public address is not valid." }
    }
    if (patch.publication.status === "published" && await publicNoteAddressTaken(note, slug)) {
      return { ok: false as const, status: 400, error: "That public address is already used." }
    }
    const coverPath = patch.publication.coverPath
    const newCover = coverPath !== note.publication?.coverPath
    if (coverPath && (newCover || patch.publication.status === "published")) {
      const coverId = uploadIdFromPath(coverPath, uploadOrigin())
      const cover = coverId ? await (await uploads()).findOne({ _id: oid(coverId)! }) : null
      const belongs = cover && uploadBelongsToNote(cover, note)
      if (!belongs && (newCover || coverId)) {
        return { ok: false as const, status: 400, error: "Upload a cover image for this note." }
      }
      if (cover && belongs && patch.publication.status === "published") {
        try {
          await movePublicationCoverToS3(cover)
        } catch {
          return { ok: false as const, status: 503, error: "Could not move the cover to S3. Check storage or replace the cover and try again." }
        }
      }
    }
    const previous = publicationPreferences(note.publication)
    $set.publication = {
      status: patch.publication.status,
      description: patch.publication.description.slice(0, 300),
      coverPath: patch.publication.coverPath,
      topics: cleanTags(patch.publication.topics),
      slug: slug || null,
      commentsEnabled: patch.publication.commentsEnabled,
      title: patch.publication.title?.trim().slice(0, 200) ?? previous.publicationTitle,
      indexable: patch.publication.indexable ?? previous.publicationIndexable,
      showAuthor: patch.publication.showAuthor ?? previous.publicationShowAuthor,
      showTopics: patch.publication.showTopics ?? previous.publicationShowTopics,
      commentAudience: patch.publication.commentAudience ?? previous.publicationCommentAudience,
      publishedAt:
        patch.publication.status === "published"
          ? (note.publication?.publishedAt ?? new Date())
          : null,
    }
    if (patch.publication.status === "published" && patch.publication.topics.length) {
      $set.tags = cleanTags([...(patch.tags ?? note.tags), ...patch.publication.topics])
    }
  }
  let updated
  try {
    updated = await (await notes()).findOneAndUpdate(
      {
        _id: note._id, revision: patch.revision, deletedAt: null,
        // A first room load can seed Yjs without advancing the revision.
        ...($set.yjsState && !note.yjsState ? { yjsState: { $exists: false } } : {}),
      },
      {
        $set,
        ...(Object.keys($unset).length ? { $unset } : {}),
        $inc: { revision: 1 },
      },
      { returnDocument: "after" },
    )
  } catch (error) {
    if (!duplicate(error)) throw error
    return { ok: false as const, status: 400, error: "That share address is already used." }
  }
  if (!updated) {
    const current = await (await notes()).findOne({ _id: note._id })
    return {
      ok: false as const,
      status: 409,
      error: "This note changed somewhere else.",
      revision: current?.revision,
    }
  }
  if (getRequestAuth()) await notifyMcpEdit(noteId)
  const settings = managing ? await noteSettingsResult(updated, Boolean(membership)) : undefined
  if (writing) {
    const workspace = await (await workspaces()).findOne({ _id: updated.workspaceId })
    if (workspace && user && patch.title !== undefined) pushActivity(workspace, user, "renamed", updated, note.title)
    if (workspace && user) emitNoteWebhook("note.updated", workspace, updated,user._id.toString())
  }
  refresh()
  return {
    ok: true as const,
    revision: updated.revision,
    updatedAt: updated.updatedAt.toISOString(),
    title: updated.title,
    autoTitle: updated.autoTitle === true,
    customCss: updated.customCss ?? "",
    settings,
  }
}

const noteSettingsResult = async (note: NoteDoc, isMember: boolean) => {
  const record = toNote(note, false)
  const [tree, workspace] = await Promise.all([
    (await folders()).find({ workspaceId: note.workspaceId }).toArray(),
    isMember ? (await workspaces()).findOne({ _id: note.workspaceId }) : null,
  ])
  return {
    shareSlug: record.shareSlug,
    shareView: record.shareView,
    readPermission: record.readPermission,
    writePermission: record.writePermission,
    commentsEnabled: record.commentsEnabled,
    published: record.published,
    publicationSlug: record.publicationSlug,
    publicationDescription: record.publicationDescription,
    publicationCover: record.publicationCover,
    publicationTopics: record.publicationTopics,
    publicationCommentsEnabled: record.publicationCommentsEnabled,
    publicationTitle: record.publicationTitle,
    publicationIndexable: record.publicationIndexable,
    publicationShowAuthor: record.publicationShowAuthor,
    publicationShowTopics: record.publicationShowTopics,
    publicationCommentAudience: record.publicationCommentAudience,
    publicPath: canonicalNotePublicPath(tree.map(toFolder), record),
    workspaceNotePath: workspace ? `/w/${workspace.slug}/note/${record.id}` : null,
    tags: record.tags,
  }
}

export const addCommentFor = async (noteId: string, body: string, context: CommentContext) => {
  const user = await requireUser()
  const noteObject = oid(noteId)
  if (!user || !noteObject) return fail("Sign in to comment.")
  const text = typeof body === "string" ? body.trim() : ""
  if (!text || text.length > 2000) return fail("Enter a comment.")
  const note = await loadPostingNote(context, user)
  if (!note?._id.equals(noteObject)) return fail("This discussion is unavailable.")
  await (
    await comments()
  ).insertOne({
    _id: new ObjectId(),
    noteId: note._id,
    userId: user._id,
    body: text,
    surface: context.surface,
    createdAt: new Date(),
  })
  refresh()
  return { ok: true as const }
}

export const deleteCommentFor = async (commentId: string, context: CommentContext) => {
  const user = await requireUser()
  const commentObject = oid(commentId)
  if (!user || !commentObject) return fail("Sign in first.")
  const comment = await (await comments()).findOne({ _id: commentObject })
  const note = await loadDiscussionNote(context, user)
  if (!comment || !note?._id.equals(comment.noteId) ||
    (comment.surface ?? "share") !== context.surface) return fail("Comment not found.")
  if (!comment.userId.equals(user._id)) {
    const membership = await (await memberships()).findOne({ workspaceId: note.workspaceId, userId: user._id })
    if (!canManageNote({ id: user._id.toString() }, toNote(note, false), membership)) {
      return fail("You cannot remove this comment.")
    }
  }
  await (await comments()).deleteOne({ _id: comment._id })
  refresh()
  return { ok: true as const }
}

const requireAdmin = async () => {
  const user = await requireUser()
  if (!user) return fail("Sign in first.")
  if (user.role !== "admin") return fail("Admin only.")
  return { ok: true as const, user }
}

export const adminSetRegistrationAllowed = async (allowed: boolean) => {
  const admin = await requireAdmin()
  if (!admin.ok) return admin
  if (typeof allowed !== "boolean") return fail("Invalid registration setting.")
  await writeRegistrationAllowed(allowed)
  refresh()
  return { ok: true as const }
}

export const adminSetTelemetryAllowed = async (allowed: boolean) => {
  const admin = await requireAdmin()
  if (!admin.ok) return admin
  if (typeof allowed !== "boolean") return fail("Invalid statistics setting.")
  if (
    ["0", "false", "off", "no"].includes(
      process.env.BACKTICK_TELEMETRY?.trim().toLowerCase() ?? "",
    )
  )
    return fail("Statistics are disabled by BACKTICK_TELEMETRY.")
  const { setTelemetryAllowed } = await import("@/lib/server/instance-stats")
  await setTelemetryAllowed(allowed)
  refresh()
  return { ok: true as const }
}

export const adminCreateAccount = async (input: {
  name: string
  email: string
  password: string
  role: "admin" | "member"
}) => {
  const admin = await requireAdmin()
  if (!admin.ok) return admin
  const created = await provisionUser(input)
  if (!created.ok) return created
  refresh()
  return { ok: true as const }
}

export const adminSetRoleFor = async (userId: string, role: "admin" | "member") => {
  const admin = await requireAdmin()
  const target = oid(userId)
  if (!admin.ok || !target) return fail("Admin only.")
  if (target.equals(admin.user._id) && role !== "admin") {
    return fail("You cannot change your own admin role.")
  }
  await (await users()).updateOne({ _id: target }, { $set: { role } })
  refresh()
  return { ok: true as const }
}

export const adminSetDisabledFor = async (userId: string, disabled: boolean) => {
  const admin = await requireAdmin()
  const target = oid(userId)
  if (!admin.ok || !target) return fail("Admin only.")
  if (target.equals(admin.user._id)) return fail("You cannot disable yourself.")
  await (await users()).updateOne({ _id: target }, { $set: { disabled } })
  if (disabled) await (await sessions()).deleteMany({ userId: target })
  refresh()
  return { ok: true as const }
}

export const adminInviteFor = async (email: string, role: "admin" | "member") => {
  const admin = await requireAdmin()
  if (!admin.ok) return admin
  const normalized = normalizeEmail(email)
  if (!isEmail(normalized)) return fail("Enter a valid email.")
  const existing = await (await users()).findOne({ email: normalized })
  if (existing?.disabled) return fail("This account is disabled.")
  if (existing && !existing.emailUnverified && (role === "member" || existing.role === "admin")) {
    return fail("This person already has an account with sufficient access.")
  }
  return createInvitation({
    email: normalized,
    role,
    sender: admin.user,
    recipientId: existing && !existing.emailUnverified ? existing._id : undefined,
  })
}

export const deleteInviteFor = async (inviteId: string) => {
  const user = await requireUser()
  const inviteObject = oid(inviteId)
  if (!user || !inviteObject) return fail("Sign in first.")
  const invite = await (await invites()).findOne({ _id: inviteObject })
  if (!invite) return fail("Invite not found.")
  if (invite.kind === "instance" && user.role !== "admin") return fail("Admin only.")
  if (invite.kind === "workspace" && invite.workspaceId) {
    const membership = await (
      await memberships()
    ).findOne({ workspaceId: invite.workspaceId, userId: user._id })
    if (!membership || !canInvite(membership.role)) return fail("You cannot revoke this invite.")
  }
  const removed = await (await invites()).deleteOne({
    _id: invite._id, ...openInvites(), ...unclaimedInvite(),
  })
  if (!removed.deletedCount) return fail("This invitation is no longer pending.")
  refresh()
  return { ok: true as const }
}

const markInviteNotificationRead = async (user: UserDoc, invite: InviteDoc) => {
  if (!invite.recipientId) return
  await (await notifications()).updateOne(
    { recipientId: user._id, dedupeKey: `invite:${invite._id}`, readAt: null },
    { $set: { readAt: new Date() } }
  )
}

const acceptInviteFor = async (user: UserDoc, invite: InviteDoc) => {
  const reserved = await reserveInvite(invite)
  if (!reserved) {
    revalidatePath("/notifications")
    return fail("This invitation is no longer pending.")
  }
  try {
    await fulfillInvite(user, reserved)
    await finishInvite(reserved)
  } catch (error) {
    await releaseInvite(reserved)
    throw error
  }
  await markInviteNotificationRead(user, reserved)
  refresh()
  const slug = invite.workspaceId
    ? (await (await workspaces()).findOne({ _id: invite.workspaceId }))?.slug
    : await personalWorkspaceSlug(user._id)
  return { ok: true as const, slug: slug ?? "" }
}

export const claimOpenInvite = async (token: string) => {
  if (typeof token !== "string" || !token) return fail("This invite is no longer valid.")
  const user = await requireUser()
  if (!user) return fail("Sign in first.")
  const invite = await (await invites()).findOne({ token, ...openInvites() })
  if (!invite || (invite.recipientId ? !invite.recipientId.equals(user._id) : invite.email !== user.email)) {
    return fail("This invite is not available for your account.")
  }
  return acceptInviteFor(user, invite)
}

export const respondToInvitationFor = async (notificationId: string, response: "accept" | "decline") => {
  const id = typeof notificationId === "string" ? oid(notificationId) : null
  const user = await requireUser()
  if (!id || !user) return fail("Notification not found.")
  if (response !== "accept" && response !== "decline") return fail("Invalid response.")
  const notification = await (await notifications()).findOne({ _id: id, recipientId: user._id })
  if (!notification || notification.event.type !== "invitation") return fail("Notification not found.")
  const pending = { _id: notification.event.inviteId, recipientId: user._id, ...openInvites() }
  if (response === "accept") {
    const invite = await (await invites()).findOne(pending)
    if (!invite) {
      revalidatePath("/notifications")
      return fail("This invitation is no longer pending.")
    }
    return acceptInviteFor(user, invite)
  }
  const invite = await (await invites()).findOneAndUpdate(
    { ...pending, ...unclaimedInvite() },
    { $set: { declinedAt: new Date() }, $unset: { claim: "", openKey: "" } },
    { returnDocument: "after" }
  )
  if (!invite) {
    revalidatePath("/notifications")
    return fail("This invitation is no longer pending.")
  }
  await markInviteNotificationRead(user, invite)
  refresh()
  return { ok: true as const, slug: "" }
}

export const saveUpload = async (input: {
  user: UserDoc
  noteId: string | null
  draftNoteId?: string | null
  shareSlug?: string | null
  image: ParsedImage
}) => {
  let noteObject: ObjectId | null = null
  if (input.noteId) {
    noteObject = oid(input.noteId)
    const note = noteObject ? await (await notes()).findOne({ _id: noteObject }) : null
    if (!note) return fail("Note not found.")
    const membership = await (
      await memberships()
    ).findOne({ workspaceId: note.workspaceId, userId: input.user._id })
    if (!(isGrant(input.shareSlug) ? (await grantNote(String(note._id),input.user._id,input.shareSlug))?.write : canWriteFromContext(input.user, note, membership, input.shareSlug))) {
      return fail("You cannot edit this note.")
    }
  }
  const draftNoteId = !noteObject && input.draftNoteId ? oid(input.draftNoteId) : null
  if ((!noteObject && input.shareSlug) || (!noteObject && input.draftNoteId && !draftNoteId)) {
    return fail("Invalid upload context.")
  }
  const id = new ObjectId()
  const collection = await uploads()
  const config = await selectImageWriteConfig()
  const writer = imageWriter(config, id.toHexString())
  const saved = await storeImage(writer, input.image, async (location) => {
    try {
      await collection.insertOne({
        _id: id,
        userId: input.user._id,
        noteId: noteObject,
        ...(draftNoteId ? { draftNoteId } : {}),
        contentType: input.image.contentType,
        createdAt: new Date(),
        ...(location ? { location } : {}),
      })
    } catch {
      if (!await collection.findOne({ _id: id }, { readConcern: { level: "majority" } })) return null
    }
    return { ok: true as const, id: id.toHexString() }
  })
  if (!saved) throw new Error("Could not save uploaded image metadata.")
  return saved
}
