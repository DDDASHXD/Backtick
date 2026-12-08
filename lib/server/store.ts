import { randomBytes } from "node:crypto"

import { ObjectId } from "mongodb"
import { revalidatePath } from "next/cache"

import {
  bookmarks,
  comments,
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
  sessions,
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
import { inviteLink, sendInviteEmail } from "@/lib/mail"
import { cleanEditedNoteTags, normalizeNoteTag } from "@/lib/note-tags"
import { normalizeNoteTitle, noteTitleFromMarkdown } from "@/lib/note-title"
import { hashPassword, verifyPassword } from "@/lib/password"
import { canManageNote, canReadNote, canWriteNote, writeFitsRead } from "@/lib/permissions"
import { parseQuickNoteDraft } from "@/lib/quick-note"
import { newNoteDocument } from "@/lib/server/new-note"
import { deliverNotification } from "@/lib/server/notifications"
import { endSession, getCurrentUser, startSession } from "@/lib/server/session"
import { homeWorkspaceSlug, personalWorkspaceSlug } from "@/lib/server/workspace-home"
import {
  escapeRegex,
  isEmail,
  isShareSlug,
  normalizeEmail,
  slugify,
} from "@/lib/slug"
import type { Access, ShareView, WorkspaceRole } from "@/lib/types"
import { isWorkspaceSlug, suggestWorkspaceSlug, type WorkspaceInviteDraft } from "@/lib/workspace-setup"

export type Result<T extends object = Record<string, never>> =
  | ({ ok: true } & T)
  | { ok: false; error: string }

const fail = (error: string): Result<never> => ({ ok: false, error })

const refresh = () => {
  revalidatePath("/", "layout")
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
  if (!workspace) return null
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
  base: string
) => {
  const collection = await folders()
  let slug = slugify(base)
  let n = 2
  while (
    await collection.findOne({
      workspaceId,
      parentId,
      slug,
      deletedAt: null,
    })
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
  await (await bookmarks()).deleteMany({ noteId: { $in: ids } })
  await (await notes()).deleteMany({ workspaceId })
  await (await folders()).deleteMany({ workspaceId })
  await (await memberships()).deleteMany({ workspaceId })
  await (await invites()).deleteMany({ workspaceId })
  await (await workspaces()).deleteOne({ _id: workspaceId })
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
        : `${name} invited you to accept the ${role} role on whackmd.`,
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

export const createFolderFor = async (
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
  refresh()
  return { ok: true as const, id: id.toString() }
}

export const renameFolderFor = async (slug: string, folderId: string, name: string) => {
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
  const nextSlug = await uniqueFolderSlug(folder.workspaceId, folder.parentId, trimmed)
  await (
    await folders()
  ).updateOne(
    { _id: folder._id },
    { $set: { name: trimmed.slice(0, 120), slug: nextSlug, updatedAt: new Date() } }
  )
  refresh()
  return { ok: true as const }
}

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
  refresh()
  return { ok: true as const }
}

export const restoreFolderFor = async (slug: string, folderId: string) => {
  const user = await requireUser()
  const folderObject = oid(folderId)
  if (!user || !folderObject) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded) return fail("Workspace not found.")
  const all = await (await folders()).find({ workspaceId: loaded.workspace._id }).toArray()
  const target = all.find((folder) => folder._id.equals(folderObject))
  if (!target?.deletedAt) return fail("Folder not found.")
  const stamp = target.deletedAt
  const ids = descendantIds(all, target._id)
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
  refresh()
  return { ok: true as const }
}

const ancestorPublished = async (folderId: ObjectId | null, except?: ObjectId) => {
  const collection = await folders()
  let current = folderId
  const seen = new Set<string>()
  while (current && !seen.has(current.toString())) {
    seen.add(current.toString())
    const folder = await collection.findOne({ _id: current })
    if (!folder || folder.deletedAt) return null
    if (
      folder.siteSlug &&
      folder.publishedAt &&
      (!except || !folder._id.equals(except))
    ) {
      return folder
    }
    current = folder.parentId
  }
  return null
}

const insideFolder = (all: FolderDoc[], ancestor: ObjectId, folderId: ObjectId | null) => {
  if (!folderId) return false
  const byId = new Map(all.map((folder) => [folder._id.toString(), folder]))
  let current = byId.get(folderId.toString())
  const seen = new Set<string>()
  while (current && !seen.has(current._id.toString())) {
    if (current._id.equals(ancestor)) return true
    seen.add(current._id.toString())
    current = current.parentId ? byId.get(current.parentId.toString()) : undefined
  }
  return false
}

const standaloneSlugTaken = async (slug: string, exceptNoteId?: ObjectId) => {
  const site = await (
    await folders()
  ).findOne({ siteSlug: slug, deletedAt: null, publishedAt: { $ne: null } })
  if (site) return true
  const candidates = await (
    await notes()
  )
    .find({
      deletedAt: null,
      "publication.status": "published",
      "publication.slug": slug,
    })
    .toArray()
  for (const note of candidates) {
    if (exceptNoteId && note._id.equals(exceptNoteId)) continue
    if (!(await ancestorPublished(note.folderId))) return true
  }
  return false
}

export const publishFolderFor = async (
  slug: string,
  folderId: string,
  siteSlug: string,
  indexNoteId: string | null
) => {
  const user = await requireUser()
  const folderObject = oid(folderId)
  if (!user || !folderObject) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded || !canInvite(loaded.membership.role)) {
    return fail("You cannot publish this folder.")
  }
  const normalized = siteSlug.trim().toLowerCase()
  if (!isShareSlug(normalized)) {
    return fail("Use letters, numbers, and dashes. Do not start with a dash.")
  }
  const all = await (await folders()).find({ workspaceId: loaded.workspace._id }).toArray()
  const folder = all.find((item) => item._id.equals(folderObject) && !item.deletedAt)
  if (!folder) return fail("Folder not found.")
  const clash = await (
    await folders()
  ).findOne({
    siteSlug: normalized,
    deletedAt: null,
    _id: { $ne: folder._id },
  })
  if (clash || (await standaloneSlugTaken(normalized))) {
    return fail("That site address is already used.")
  }
  let index: ObjectId | null = null
  if (indexNoteId) {
    const noteObject = oid(indexNoteId)
    const note = noteObject
      ? await (await notes()).findOne({ _id: noteObject, workspaceId: loaded.workspace._id, deletedAt: null })
      : null
    if (!note || !insideFolder(all, folder._id, note.folderId)) {
      return fail("Choose an index page from this folder.")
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
        siteIndexNoteId: index,
        publishedAt: folder.publishedAt ?? new Date(),
        updatedAt: new Date(),
      },
    }
  )
  refresh()
  return { ok: true as const, path: `/p/${normalized}` }
}

export const unpublishFolderFor = async (slug: string, folderId: string) => {
  const user = await requireUser()
  const folderObject = oid(folderId)
  if (!user || !folderObject) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded || !canInvite(loaded.membership.role)) return fail("You cannot unpublish this folder.")
  await (
    await folders()
  ).updateOne(
    { _id: folderObject, workspaceId: loaded.workspace._id },
    { $set: { publishedAt: null, updatedAt: new Date() } }
  )
  refresh()
  return { ok: true as const }
}

export const createNoteFor = async (slug: string, folderId: string | null) => {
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
  await (await notes()).insertOne(newNoteDocument(id, loaded.workspace._id, user._id, parent))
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
  await (
    await notes()
  ).insertOne({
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
    readPermission: "owner",
    writePermission: "owner",
    commentsEnabled: false,
    publication: null,
  })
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
  refresh()
  return { ok: true as const }
}

export const restoreNoteFor = async (slug: string, noteId: string) => {
  const user = await requireUser()
  const noteObject = oid(noteId)
  if (!user || !noteObject) return fail("Sign in first.")
  const loaded = await loadMembership(user, slug)
  if (!loaded) return fail("Workspace not found.")
  const note = await (
    await notes()
  ).findOne({ _id: noteObject, workspaceId: loaded.workspace._id })
  if (!note?.deletedAt) return fail("Note not found.")
  if (note.folderId) {
    const folder = await (await folders()).findOne({ _id: note.folderId })
    if (folder?.deletedAt) {
      return fail("Restore the folder first.")
    }
  }
  await (
    await notes()
  ).updateOne({ _id: note._id }, { $set: { deletedAt: null, updatedAt: new Date() } })
  refresh()
  return { ok: true as const }
}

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

export const searchWorkspaceFor = async (slug: string, query: string) => {
  const user = await requireUser()
  if (!user) return { notes: [], folders: [] }
  const loaded = await loadMembership(user, slug)
  const trimmed = query.trim()
  if (!loaded || trimmed.length < 2) return { notes: [], folders: [] }
  const regex = new RegExp(escapeRegex(trimmed), "i")
  const [foundNotes, foundFolders] = await Promise.all([
    (await notes())
      .find({
        workspaceId: loaded.workspace._id,
        deletedAt: null,
        $or: [{ title: regex }, { tags: regex }, { content: regex }],
      })
      .limit(30)
      .toArray(),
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
    notes: foundNotes
      .map((note) => toNote(note, false))
      .filter((note) => canReadNote({ id: user._id.toString() }, note, loaded.membership))
      .map((note) => ({ id: note.id, title: note.title, folderId: note.folderId })),
    folders: foundFolders.map((folder) => ({
      id: folder._id.toString(),
      name: folder.name,
    })),
  }
}

export type NotePatch = {
  revision: number
  content?: string
  title?: string
  tags?: string[]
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
  }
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
    tags: cleanTags(draft.tags),
  }
  try {
    // Retrying the first save can match the original insert, but must never overwrite a note.
    const saved = await (await notes()).findOneAndUpdate(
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
      { upsert: true, returnDocument: "after" }
    )
    if (!saved) throw new Error("Quick note creation did not return a note.")
    refresh()
    return { ok: true as const, revision: saved.revision }
  } catch (error) {
    if (!duplicate(error)) throw error
    return { ok: false as const, status: 409, error: "This note changed somewhere else." }
  }
}

export const patchNoteFor = async (
  user: UserDoc,
  noteId: string,
  patch: NotePatch
) => {
  const noteObject = oid(noteId)
  if (!noteObject || !Number.isInteger(patch?.revision)) {
    return { ok: false as const, status: 400, error: "Invalid note." }
  }
  const note = await (await notes()).findOne({ _id: noteObject, deletedAt: null })
  if (!note) return { ok: false as const, status: 404, error: "Note not found." }
  const membership = await (
    await memberships()
  ).findOne({ workspaceId: note.workspaceId, userId: user._id })
  const record = toNote(note, false)
  const viewer = { id: user._id.toString() }
  const writing =
    patch.content !== undefined || patch.title !== undefined || patch.tags !== undefined
  const managing = patch.share !== undefined || patch.publication !== undefined
  if (writing && !canWriteNote(viewer, record, membership)) {
    return { ok: false as const, status: 403, error: "You cannot edit this note." }
  }
  if (managing && !canManageNote(viewer, record, membership)) {
    return { ok: false as const, status: 403, error: "You cannot change sharing." }
  }
  if (!writing && !managing) {
    return { ok: false as const, status: 400, error: "Nothing to update." }
  }
  const $set: Partial<NoteDoc> = { updatedAt: new Date() }
  if (patch.title !== undefined) {
    if (typeof patch.title !== "string") {
      return { ok: false as const, status: 400, error: "Invalid title." }
    }
    $set.title = normalizeNoteTitle(patch.title)
    $set.autoTitle = false
  }
  if (patch.content !== undefined) {
    if (typeof patch.content !== "string") {
      return { ok: false as const, status: 400, error: "Invalid content." }
    }
    if (patch.content.length > 500_000) {
      return { ok: false as const, status: 400, error: "This note is too long." }
    }
    $set.content = patch.content
    if (patch.title === undefined && note.autoTitle === true) {
      $set.title = noteTitleFromMarkdown(patch.content)
    }
  }
  if (patch.tags !== undefined) {
    if (!Array.isArray(patch.tags) || patch.tags.some((tag) => typeof tag !== "string")) {
      return { ok: false as const, status: 400, error: "Invalid tags." }
    }
    const existing = new Set(note.tags ?? [])
    const legacy = [...new Set(patch.tags.filter(
      (tag) => !existing.has(tag) && tag !== normalizeNoteTag(tag)
    ))]
    // Keep an imported tag's exact name when it is already visible in this workspace.
    const available = membership && legacy.length
      ? await (await notes()).distinct("tags", {
          workspaceId: note.workspaceId,
          deletedAt: null,
          tags: { $in: legacy },
          ...(membership.role === "member"
            ? {
                $or: [
                  { createdBy: user._id },
                  { readPermission: { $in: ["workspace", "link"] } },
                ],
              }
            : {}),
        })
      : []
    $set.tags = cleanEditedNoteTags(patch.tags, [...existing], available)
  }
  if (patch.share) {
    if (!writeFitsRead(patch.share.write, patch.share.read)) {
      return {
        ok: false as const,
        status: 400,
        error: "Write access cannot be wider than read access.",
      }
    }
    const slug = patch.share.slug?.trim().toLowerCase() || null
    if (slug && !isShareSlug(slug)) {
      return { ok: false as const, status: 400, error: "That share address is not valid." }
    }
    if (slug) {
      const clash = await (
        await notes()
      ).findOne({ shareSlug: slug, _id: { $ne: note._id } })
      if (clash) {
        return { ok: false as const, status: 400, error: "That share address is already used." }
      }
    }
    $set.shareSlug = slug
    $set.shareView = patch.share.view
    $set.readPermission = patch.share.read
    $set.writePermission = patch.share.write
    $set.commentsEnabled = patch.share.commentsEnabled
  }
  if (patch.publication) {
    const slug = patch.publication.slug.trim().toLowerCase()
    if (patch.publication.status === "published" && !isShareSlug(slug)) {
      return { ok: false as const, status: 400, error: "That public address is not valid." }
    }
    const site = await ancestorPublished(note.folderId)
    if (patch.publication.status === "published") {
      if (!site && (await standaloneSlugTaken(slug, note._id))) {
        return { ok: false as const, status: 400, error: "That public address is already used." }
      }
      if (site) {
        const siblingFolder = await (
          await folders()
        ).findOne({
          workspaceId: note.workspaceId,
          parentId: note.folderId,
          slug,
          deletedAt: null,
        })
        const siblingNote = await (
          await notes()
        ).findOne({
          workspaceId: note.workspaceId,
          folderId: note.folderId,
          deletedAt: null,
          _id: { $ne: note._id },
          "publication.status": "published",
          "publication.slug": slug,
        })
        if (siblingFolder || siblingNote) {
          return { ok: false as const, status: 400, error: "That page address is already used here." }
        }
      }
    }
    $set.publication = {
      status: patch.publication.status,
      description: patch.publication.description.slice(0, 300),
      coverPath: patch.publication.coverPath,
      topics: cleanTags(patch.publication.topics),
      slug: slug || null,
      publishedAt:
        patch.publication.status === "published"
          ? (note.publication?.publishedAt ?? new Date())
          : null,
    }
    $set.commentsEnabled = patch.publication.commentsEnabled
    if (patch.publication.topics.length) {
      $set.tags = cleanTags([...(patch.tags ?? note.tags), ...patch.publication.topics])
    }
  }
  const updated = await (
    await notes()
  ).findOneAndUpdate(
    { _id: note._id, revision: patch.revision },
    { $set, $inc: { revision: 1 } },
    { returnDocument: "after" }
  )
  if (!updated) {
    const current = await (await notes()).findOne({ _id: note._id })
    return {
      ok: false as const,
      status: 409,
      error: "This note changed somewhere else.",
      revision: current?.revision,
    }
  }
  refresh()
  return {
    ok: true as const,
    revision: updated.revision,
    updatedAt: updated.updatedAt.toISOString(),
    title: updated.title,
    autoTitle: updated.autoTitle === true,
  }
}

export const addCommentFor = async (noteId: string, body: string) => {
  const user = await requireUser()
  const noteObject = oid(noteId)
  if (!user || !noteObject) return fail("Sign in to comment.")
  const text = body.trim()
  if (!text || text.length > 2000) return fail("Enter a comment.")
  const note = await (await notes()).findOne({ _id: noteObject, deletedAt: null })
  if (!note || !note.commentsEnabled) return fail("Comments are off.")
  const membership = await (
    await memberships()
  ).findOne({ workspaceId: note.workspaceId, userId: user._id })
  const record = toNote(note, false)
  const visible =
    record.published ||
    canReadNote({ id: user._id.toString() }, record, membership)
  if (!visible) return fail("Note not found.")
  await (
    await comments()
  ).insertOne({
    _id: new ObjectId(),
    noteId: note._id,
    userId: user._id,
    body: text,
    createdAt: new Date(),
  })
  refresh()
  return { ok: true as const }
}

export const deleteCommentFor = async (commentId: string) => {
  const user = await requireUser()
  const commentObject = oid(commentId)
  if (!user || !commentObject) return fail("Sign in first.")
  const comment = await (await comments()).findOne({ _id: commentObject })
  if (!comment) return fail("Comment not found.")
  if (!comment.userId.equals(user._id)) {
    const note = await (await notes()).findOne({ _id: comment.noteId })
    const membership = note
      ? await (
          await memberships()
        ).findOne({ workspaceId: note.workspaceId, userId: user._id })
      : null
    if (!note || !canManageNote({ id: user._id.toString() }, toNote(note, false), membership)) {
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
  contentType: string
}) => {
  let noteObject: ObjectId | null = null
  if (input.noteId) {
    noteObject = oid(input.noteId)
    const note = noteObject ? await (await notes()).findOne({ _id: noteObject }) : null
    if (!note) return fail("Note not found.")
    const membership = await (
      await memberships()
    ).findOne({ workspaceId: note.workspaceId, userId: input.user._id })
    if (!canWriteNote({ id: input.user._id.toString() }, toNote(note, false), membership)) {
      return fail("You cannot edit this note.")
    }
  }
  const id = new ObjectId()
  await (
    await uploads()
  ).insertOne({
    _id: id,
    userId: input.user._id,
    noteId: noteObject,
    contentType: input.contentType,
    createdAt: new Date(),
  })
  return { ok: true as const, id: id.toString() }
}
