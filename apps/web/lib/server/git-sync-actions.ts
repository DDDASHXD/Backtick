"use server"

import { readExperimentals } from "@/lib/db"
import { revalidatePath } from "next/cache"

import {
  githubConnectionSummary,
  githubOAuthConfigured,
  disconnectGithub,
} from "@/lib/server/github-oauth"
import {
  listGithubBranches,
  listGithubRepos,
  listTextFilesUnderPrefix,
} from "@/lib/server/github-api"
import { getGithubAccessToken } from "@/lib/server/github-oauth"
import {
  linkFolderGitSync,
  linkNoteGitSync,
  pullFolderGitSync,
  pullNoteGitSync,
  pushFolderGitSync,
  pushNoteGitSync,
  resolveNoteGitConflict,
  unlinkFolderGitSync,
  unlinkNoteGitSync,
  updateFolderGitSyncSettings,
  updateNoteGitSyncSettings,
} from "@/lib/server/git-sync"
import { getCurrentUser } from "@/lib/server/session"

const errorResult = (error: string) => ({ ok: false as const, error })

const requireUser = async () => {
  const user = await getCurrentUser()
  if (!user) return null
  if (!(await readExperimentals()).github) return null
  return user
}

export const getGithubStatus = async () => {
  const user = await requireUser()
  if (!user) return { configured: false, connected: false as const }
  const configured = await githubOAuthConfigured()
  const connection = await githubConnectionSummary(user._id)
  return {
    configured,
    connected: Boolean(connection),
    login: connection?.login ?? null,
  }
}

export const disconnectGithubAccount = async () => {
  const user = await requireUser()
  if (!user) return errorResult("Sign in first.")
  await disconnectGithub(user._id)
  return { ok: true as const }
}

export const listLinkedGithubRepos = async (page = 1) => {
  const user = await requireUser()
  if (!user) return errorResult("Sign in first.")
  const auth = await getGithubAccessToken(user._id)
  if (!auth) return errorResult("Connect your GitHub account first.")
  try {
    const repos = await listGithubRepos(auth.accessToken, page)
    return {
      ok: true as const,
      repos: repos.map((repo) => ({
        id: repo.id,
        fullName: repo.full_name,
        owner: repo.owner.login,
        name: repo.name,
        private: repo.private,
        defaultBranch: repo.default_branch,
        description: repo.description,
      })),
    }
  } catch (error) {
    return errorResult(error instanceof Error ? error.message : "Could not list repositories.")
  }
}

export const listLinkedGithubBranches = async (owner: string, repo: string) => {
  const user = await requireUser()
  if (!user) return errorResult("Sign in first.")
  const auth = await getGithubAccessToken(user._id)
  if (!auth) return errorResult("Connect your GitHub account first.")
  try {
    const branches = await listGithubBranches(auth.accessToken, owner, repo)
    return {
      ok: true as const,
      branches: branches.map((branch) => ({
        name: branch.name,
        sha: branch.commit.sha,
      })),
    }
  } catch (error) {
    return errorResult(error instanceof Error ? error.message : "Could not list branches.")
  }
}

export const listLinkedGithubFiles = async (
  owner: string,
  repo: string,
  branch: string,
  pathPrefix = "",
) => {
  const user = await requireUser()
  if (!user) return errorResult("Sign in first.")
  const auth = await getGithubAccessToken(user._id)
  if (!auth) return errorResult("Connect your GitHub account first.")
  try {
    const listing = await listTextFilesUnderPrefix(
      auth.accessToken,
      owner,
      repo,
      branch,
      pathPrefix,
    )
    return {
      ok: true as const,
      files: listing.files.map((file) => ({
        path: file.path,
        sha: file.sha,
        size: file.size ?? 0,
      })),
      truncated: listing.truncated,
    }
  } catch (error) {
    return errorResult(error instanceof Error ? error.message : "Could not list files.")
  }
}

export const saveFolderGitLink = async (
  workspaceSlug: string,
  folderId: string,
  input: {
    owner: string
    repo: string
    branch: string
    pathPrefix: string
    autoSync: boolean
    commitMessageTemplate: string
    pullAfterLink?: boolean
  },
) => {
  const user = await requireUser()
  if (!user) return errorResult("Sign in first.")
  const linked = await linkFolderGitSync(user, workspaceSlug, folderId, input)
  if (!linked.ok) return linked
  if (input.pullAfterLink !== false) {
    const pulled = await pullFolderGitSync(user, workspaceSlug, folderId)
    revalidatePath(`/w/${workspaceSlug}`, "layout")
    if (!pulled.ok) return { ok: true as const, warning: pulled.error }
    return {
      ok: true as const,
      imported: pulled.imported,
      updated: pulled.updated,
    }
  }
  revalidatePath(`/w/${workspaceSlug}`, "layout")
  return { ok: true as const }
}

export const patchFolderGitSettings = async (
  workspaceSlug: string,
  folderId: string,
  patch: {
    autoSync?: boolean
    commitMessageTemplate?: string
    branch?: string
    pathPrefix?: string
  },
) => {
  const user = await requireUser()
  if (!user) return errorResult("Sign in first.")
  const result = await updateFolderGitSyncSettings(user, workspaceSlug, folderId, patch)
  if (result.ok) revalidatePath(`/w/${workspaceSlug}`, "layout")
  return result
}

export const removeFolderGitLink = async (workspaceSlug: string, folderId: string) => {
  const user = await requireUser()
  if (!user) return errorResult("Sign in first.")
  const result = await unlinkFolderGitSync(user, workspaceSlug, folderId)
  if (result.ok) revalidatePath(`/w/${workspaceSlug}`, "layout")
  return result
}

export const runFolderGitPull = async (workspaceSlug: string, folderId: string) => {
  const user = await requireUser()
  if (!user) return errorResult("Sign in first.")
  const result = await pullFolderGitSync(user, workspaceSlug, folderId)
  if (result.ok) revalidatePath(`/w/${workspaceSlug}`, "layout")
  return result
}

export const runFolderGitPush = async (workspaceSlug: string, folderId: string) => {
  const user = await requireUser()
  if (!user) return errorResult("Sign in first.")
  const result = await pushFolderGitSync(user, workspaceSlug, folderId)
  if (result.ok) revalidatePath(`/w/${workspaceSlug}`, "layout")
  return result
}

export const saveNoteGitLink = async (
  workspaceSlug: string,
  noteId: string,
  input: {
    owner: string
    repo: string
    branch: string
    path: string
    autoSync: boolean
    commitMessageTemplate: string
    populateFromRemote?: boolean
  },
) => {
  const user = await requireUser()
  if (!user) return errorResult("Sign in first.")
  const result = await linkNoteGitSync(user, workspaceSlug, noteId, input)
  if (result.ok) revalidatePath(`/w/${workspaceSlug}`, "layout")
  return result
}

export const patchNoteGitSettings = async (
  workspaceSlug: string,
  noteId: string,
  patch: { autoSync?: boolean; commitMessageTemplate?: string },
) => {
  const user = await requireUser()
  if (!user) return errorResult("Sign in first.")
  const result = await updateNoteGitSyncSettings(user, workspaceSlug, noteId, patch)
  if (result.ok) revalidatePath(`/w/${workspaceSlug}`, "layout")
  return result
}

export const removeNoteGitLink = async (workspaceSlug: string, noteId: string) => {
  const user = await requireUser()
  if (!user) return errorResult("Sign in first.")
  const result = await unlinkNoteGitSync(user, workspaceSlug, noteId)
  if (result.ok) revalidatePath(`/w/${workspaceSlug}`, "layout")
  return result
}

export const runNoteGitPull = async (workspaceSlug: string, noteId: string) => {
  const user = await requireUser()
  if (!user) return errorResult("Sign in first.")
  const result = await pullNoteGitSync(user, workspaceSlug, noteId)
  if (result.ok) revalidatePath(`/w/${workspaceSlug}`, "layout")
  return result
}

export const runNoteGitPush = async (workspaceSlug: string, noteId: string) => {
  const user = await requireUser()
  if (!user) return errorResult("Sign in first.")
  const result = await pushNoteGitSync(user, workspaceSlug, noteId)
  if (result.ok) revalidatePath(`/w/${workspaceSlug}`, "layout")
  return result
}

export const resolveNoteConflict = async (
  workspaceSlug: string,
  noteId: string,
  resolution: { mode: "local" | "remote" | "manual"; content?: string },
) => {
  const user = await requireUser()
  if (!user) return errorResult("Sign in first.")
  const result = await resolveNoteGitConflict(user, workspaceSlug, noteId, resolution)
  if (result.ok) revalidatePath(`/w/${workspaceSlug}`, "layout")
  return result
}
