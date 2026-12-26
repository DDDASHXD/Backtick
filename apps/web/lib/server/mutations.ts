"use server"

import { redirect } from "next/navigation"

import type { FolderSiteSettings } from "@/lib/folder-site"
import {
  acceptNewInvite,
  claimOpenInvite,
  addCommentFor,
  adminCreateAccount,
  adminInviteFor,
  adminSetDisabledFor,
  adminSetRegistrationAllowed,
  adminSetTelemetryAllowed,
  adminSetRoleFor,
  createFolderFor,
  createNoteFor,
  createTeam,
  deleteCommentFor,
  deleteFolderFor,
  deleteInviteFor,
  deleteNoteFor,
  deleteTeam,
  duplicateNoteFor,
  moveNoteFor,
  inviteMember,
  sendWorkspaceInvites,
  leaveWorkspaceForCurrentUser,
  login,
  logout,
  publishFolderFor,
  registerAccount,
  removeMember,
  renameFolderFor,
  renameTeam,
  respondToInvitationFor,
  restoreFolderFor,
  restoreNoteFor,
  searchPeople,
  searchWorkspaceFor,
  paletteNotesFor,
  setMemberRole,
  setupAccount,
  startQuickNoteFor,
  toggleBookmarkFor,
  unpublishFolderFor,
  updateProfile,
} from "@/lib/server/store"
import { parseWorkspaceSetup, type WorkspaceSetup } from "@/lib/workspace-setup"
import {
  createApiTokenForUser,
  revokeApiTokenForUser,
} from "@/lib/server/api-tokens"
import { markAllNotificationsReadFor, markNotificationReadFor } from "@/lib/server/notifications"
import { getCurrentUser } from "@/lib/server/session"
import {
  createWebhookFor,
  deleteWebhookFor,
  listWebhookDeliveries,
  pingWebhookFor,
  updateWebhookFor,
} from "@/lib/server/webhooks"
import { safeNextPath } from "@/lib/slug"
import type { CommentContext, WorkspaceRole } from "@/lib/types"

const accountDestination = (next: FormDataEntryValue | null, slug: string) => {
  const path = safeNextPath(next)
  if (path && path !== "/") return path
  return slug ? `/w/${slug}` : "/"
}

export const setupAdmin = async (formData: FormData) => {
  const result = await setupAccount(
    String(formData.get("name") ?? ""),
    String(formData.get("email") ?? ""),
    String(formData.get("password") ?? "")
  )
  if (!result.ok) return result
  redirect(`/w/${result.slug}`)
}

export const signIn = async (formData: FormData) => {
  const result = await login(
    String(formData.get("email") ?? ""),
    String(formData.get("password") ?? "")
  )
  if (!result.ok) return result
  redirect(accountDestination(formData.get("next"), result.slug))
}

export const register = async (formData: FormData) => {
  const name = formData.get("name")
  const email = formData.get("email")
  const password = formData.get("password")
  if (typeof name !== "string" || typeof email !== "string" || typeof password !== "string") {
    return { ok: false as const, error: "Enter your name, email, and password." }
  }
  const result = await registerAccount({ name, email, password })
  if (!result.ok) return result
  redirect(accountDestination(formData.get("next"), result.slug))
}

export const signOut = async () => {
  await logout()
  redirect("/sign-in")
}

export const acceptInvite = async (formData: FormData) => {
  const result = await acceptNewInvite({
    token: String(formData.get("token") ?? ""),
    name: String(formData.get("name") ?? ""),
    password: String(formData.get("password") ?? ""),
  })
  if (!result.ok) return result
  redirect(`/w/${result.slug}`)
}

export const claimInvite = async (token: string) => {
  const result = await claimOpenInvite(token)
  if (!result.ok) return result
  redirect(result.slug ? `/w/${result.slug}` : "/")
}

export const saveAccount = async (formData: FormData) =>
  updateProfile({
    name: String(formData.get("name") ?? ""),
    currentPassword: String(formData.get("currentPassword") ?? ""),
    nextPassword: String(formData.get("nextPassword") ?? ""),
  })

export const createWorkspace = async (input: WorkspaceSetup) => {
  const parsed = parseWorkspaceSetup(input)
  if (!parsed.setup) return { ok: false as const, error: parsed.error }
  const { name, slug, invites } = parsed.setup
  const result = await createTeam(name, slug)
  if (!result.ok) return result
  const invitations = await sendWorkspaceInvites(result.slug, invites)
  return { ok: true as const, slug: result.slug, invitations }
}

export const renameWorkspace = async (slug: string, name: string) =>
  renameTeam(slug, name)

export const removeWorkspace = async (slug: string) => {
  const result = await deleteTeam(slug)
  if (!result.ok) return result
  redirect(result.slug ? `/w/${result.slug}` : "/")
}

export const leaveWorkspace = async (slug: string) => {
  const result = await leaveWorkspaceForCurrentUser(slug)
  if (!result.ok) return result
  redirect(result.slug ? `/w/${result.slug}` : "/")
}

export const inviteToWorkspace = async (
  slug: string,
  email: string,
  role: WorkspaceRole,
  selectedUserId?: string
) => inviteMember(slug, email, role, selectedUserId)

export const removeWorkspaceMember = async (slug: string, userId: string) =>
  removeMember(slug, userId)

export const changeWorkspaceRole = async (
  slug: string,
  userId: string,
  role: WorkspaceRole
) => setMemberRole(slug, userId, role)

export const searchUsers = async (slug: string | null, query: string) => searchPeople(slug, query)

export const createFolder = async (
  slug: string,
  parentId: string | null,
  name: string
) => createFolderFor(slug, parentId, name)

export const renameFolder = async (slug: string, folderId: string, name: string) =>
  renameFolderFor(slug, folderId, name)

export const deleteFolder = async (slug: string, folderId: string) =>
  deleteFolderFor(slug, folderId)

export const restoreFolder = async (slug: string, folderId: string) =>
  restoreFolderFor(slug, folderId)

export const publishFolder = async (
  slug: string,
  folderId: string,
  siteSlug: string,
  indexNoteId: string | null,
  settings?: FolderSiteSettings,
) => publishFolderFor(slug, folderId, siteSlug, indexNoteId, settings)

export const unpublishFolder = async (slug: string, folderId: string) =>
  unpublishFolderFor(slug, folderId)

export const createNote = async (slug: string, folderId: string | null, tag: string | null = null, documentType?: string, data?: unknown) =>
  createNoteFor(slug, folderId, tag, documentType, data)

export const startQuickNote = async (slug: string) => startQuickNoteFor(slug)

export const duplicateNote = async (slug: string, noteId: string) =>
  duplicateNoteFor(slug, noteId)

export const moveNote = async (
  slug: string,
  noteId: string,
  destination: { folderId: string | null; quick: boolean }
) => moveNoteFor(slug, noteId, destination)

export const deleteNote = async (slug: string, noteId: string) =>
  deleteNoteFor(slug, noteId)

export const restoreNote = async (slug: string, noteId: string) =>
  restoreNoteFor(slug, noteId)

export const toggleBookmark = async (noteId: string) => toggleBookmarkFor(noteId)

export const paletteNotes = async (slug: string, query: string) => paletteNotesFor(slug, query)

export const searchWorkspace = async (slug: string, query: string) =>
  searchWorkspaceFor(slug, query)

export const addComment = async (noteId: string, body: string, context: CommentContext) =>
  addCommentFor(noteId, body, context)

export const removeComment = async (commentId: string, context: CommentContext) =>
  deleteCommentFor(commentId, context)

export const setRegistrationAllowed = async (allowed: boolean) =>
  adminSetRegistrationAllowed(allowed)

export const setTelemetryAllowed = async (allowed: boolean) =>
  adminSetTelemetryAllowed(allowed)

export const createManagedUser = async (formData: FormData) =>
  adminCreateAccount({
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
    role: formData.get("role") === "admin" ? "admin" : "member",
  })

export const setUserRole = async (userId: string, role: "admin" | "member") =>
  adminSetRoleFor(userId, role)

export const setUserDisabled = async (userId: string, disabled: boolean) =>
  adminSetDisabledFor(userId, disabled)

export const createInstanceInvite = async (formData: FormData) =>
  adminInviteFor(
    String(formData.get("email") ?? ""),
    formData.get("role") === "admin" ? "admin" : "member"
  )

export const revokeInvite = async (inviteId: string) => deleteInviteFor(inviteId)

export const markNotificationRead = async (id: string) => markNotificationReadFor(id)

export const markAllNotificationsRead = async () => markAllNotificationsReadFor()

export const respondToInvitation = async (id: string, response: "accept" | "decline") =>
  respondToInvitationFor(id, response)

export const createDeveloperApiToken = async (formData: FormData) => {
  const user = await getCurrentUser()
  if (!user) return { ok: false as const, error: "Sign in first." }
  const scopes = formData.getAll("scopes").map(String)
  const expiresRaw = String(formData.get("expiresInDays") ?? "")
  const expiresInDays = expiresRaw ? Number(expiresRaw) : null
  return createApiTokenForUser(user, {
    name: String(formData.get("name") ?? ""),
    scopes: scopes.length ? scopes : undefined,
    expiresInDays: Number.isFinite(expiresInDays) ? expiresInDays : null,
  })
}

export const revokeDeveloperApiToken = async (tokenId: string) => {
  const user = await getCurrentUser()
  if (!user) return { ok: false as const, error: "Sign in first." }
  return revokeApiTokenForUser(user._id, tokenId)
}

export const createDeveloperWebhook = async (formData: FormData) => {
  const user = await getCurrentUser()
  if (!user) return { ok: false as const, error: "Sign in first." }
  const folderRaw = String(formData.get("folderId") ?? "").trim()
  return createWebhookFor(user, {
    workspaceSlug: String(formData.get("workspaceSlug") ?? ""),
    name: String(formData.get("name") ?? ""),
    url: String(formData.get("url") ?? ""),
    folderId: folderRaw && folderRaw !== "workspace" ? folderRaw : null,
  })
}

export const updateDeveloperWebhook = async (formData: FormData) => {
  const user = await getCurrentUser()
  if (!user) return { ok: false as const, error: "Sign in first." }
  const activeRaw = formData.get("active")
  return updateWebhookFor(user, String(formData.get("webhookId") ?? ""), {
    name: formData.has("name") ? String(formData.get("name") ?? "") : undefined,
    url: formData.has("url") ? String(formData.get("url") ?? "") : undefined,
    active:
      activeRaw === null
        ? undefined
        : activeRaw === "true" || activeRaw === "on" || activeRaw === "1",
  })
}

export const deleteDeveloperWebhook = async (webhookId: string) => {
  const user = await getCurrentUser()
  if (!user) return { ok: false as const, error: "Sign in first." }
  return deleteWebhookFor(user, webhookId)
}

export const pingDeveloperWebhook = async (webhookId: string) => {
  const user = await getCurrentUser()
  if (!user) return { ok: false as const, error: "Sign in first." }
  return pingWebhookFor(user, webhookId)
}

export const loadDeveloperWebhookDeliveries = async (webhookId: string) => {
  const user = await getCurrentUser()
  if (!user) return { ok: false as const, error: "Sign in first." }
  return listWebhookDeliveries(user, webhookId)
}
