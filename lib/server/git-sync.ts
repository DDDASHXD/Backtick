import { markdownState } from "../collab/document-state"
import { encodeDocument, documentContext } from "../plugins/documents"
import { ObjectId } from "mongodb"

import {
  DEFAULT_COMMIT_MESSAGE,
  joinGitPath,
  renderCommitMessage,
  slugifyGitFilename,
  type FolderGitSync,
  type NoteGitSync,
} from "@/lib/git-sync-types"
import {
  readExperimentals,
  folders,
  notes,
  oid,
  toFolder,
  toNote,
  type FolderDoc,
  type NoteDoc,
  type UserDoc,
} from "@/lib/db"
import {
  commitGithubFiles,
  createOrUpdateSingleFile,
  getGithubFile,
  listTextFilesUnderPrefix,
} from "@/lib/server/github-api"
import { getGithubAccessToken } from "@/lib/server/github-oauth"
import { loadMembership } from "@/lib/server/store"
import { canManageNote, canWriteNote } from "@/lib/permissions"
import { newNoteDocument } from "@/lib/server/new-note"
import { uniqueFolderSlug } from "@/lib/server/store"

async function importFields(note: NoteDoc, content:string, actorId:string) {
  return note.documentType ? encodeDocument(documentContext(toNote(note,false), {id:actorId}),content,"import",note.documentData) : {content, ...(note.yjsState ? {yjsState:markdownState(note,content)} : {})}
}

type Ok<T> = { ok: true } & T
type Err = { ok: false; error: string; conflict?: NoteGitSync["conflict"] }
type Result<T = object> = Ok<T> | Err

const fail = (error: string): Err => ({ ok: false, error })

const requireAccessToken = async (user: UserDoc) => {
  const auth = await getGithubAccessToken(user._id)
  if (!auth) return null
  return auth.accessToken
}

const normalizePrefix = (pathPrefix: string) =>
  pathPrefix.replace(/^\/+|\/+$/g, "")

const folderDescendants = (all: FolderDoc[], rootId: ObjectId) => {
  const ids = new Set<string>([rootId.toString()])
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
  return ids
}

const relativeFolderPath = (
  all: FolderDoc[],
  rootId: ObjectId,
  folderId: ObjectId | null,
) => {
  if (!folderId || folderId.equals(rootId)) return ""
  const byId = new Map(all.map((folder) => [folder._id.toString(), folder]))
  const parts: string[] = []
  let current = byId.get(folderId.toString())
  while (current && !current._id.equals(rootId)) {
    parts.unshift(slugifyGitFilename(current.name))
    if (!current.parentId) break
    current = byId.get(current.parentId.toString())
  }
  return parts.join("/")
}

const ensureNotePath = (
  note: NoteDoc,
  sync: FolderGitSync,
  allFolders: FolderDoc[],
  rootId: ObjectId,
) => {
  if (note.gitSync?.path && note.gitSync.fromFolder) return note.gitSync.path
  const relative = relativeFolderPath(allFolders, rootId, note.folderId)
  const filename = `${slugifyGitFilename(note.title)}.md`
  return joinGitPath(sync.pathPrefix, relative, filename)
}

const writeNoteGitSync = async (noteId: ObjectId, gitSync: NoteGitSync | null) => {
  if (gitSync) {
    await (await notes()).updateOne({ _id: noteId }, { $set: { gitSync, updatedAt: new Date() } })
  } else {
    await (await notes()).updateOne(
      { _id: noteId },
      { $unset: { gitSync: "" }, $set: { updatedAt: new Date() } },
    )
  }
}

const writeFolderGitSync = async (folderId: ObjectId, gitSync: FolderGitSync | null) => {
  if (gitSync) {
    await (await folders()).updateOne(
      { _id: folderId },
      { $set: { gitSync, updatedAt: new Date() } },
    )
  } else {
    await (await folders()).updateOne(
      { _id: folderId },
      { $unset: { gitSync: "" }, $set: { updatedAt: new Date() } },
    )
  }
}

const ensureFolderChain = async (
  workspaceId: ObjectId,
  rootId: ObjectId,
  relativeDir: string,
  existing: FolderDoc[],
) => {
  if (!relativeDir) return rootId
  const parts = relativeDir.split("/").filter(Boolean)
  let parentId = rootId
  const list = [...existing]
  for (const part of parts) {
    const match = list.find(
      (folder) =>
        folder.parentId?.equals(parentId) &&
        !folder.deletedAt &&
        (folder.slug === part || slugifyGitFilename(folder.name) === part),
    )
    if (match) {
      parentId = match._id
      continue
    }
    const now = new Date()
    const id = new ObjectId()
    const folderSlug = await uniqueFolderSlug(workspaceId, parentId, part)
    const doc: FolderDoc = {
      _id: id,
      workspaceId,
      parentId,
      name: part.slice(0, 120),
      slug: folderSlug,
      siteSlug: null,
      siteIndexNoteId: null,
      publishedAt: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    }
    await (await folders()).insertOne(doc)
    list.push(doc)
    parentId = id
  }
  return parentId
}

export const linkFolderGitSync = async (
  user: UserDoc,
  workspaceSlug: string,
  folderId: string,
  input: {
    owner: string
    repo: string
    branch: string
    pathPrefix: string
    autoSync: boolean
    commitMessageTemplate: string
  },
): Promise<Result<{ folderId: string }>> => {
  const loaded = await loadMembership(user, workspaceSlug)
  if (!loaded) return fail("Workspace not found.")
  const id = oid(folderId)
  if (!id) return fail("Folder not found.")
  const folder = await (
    await folders()
  ).findOne({ _id: id, workspaceId: loaded.workspace._id, deletedAt: null })
  if (!folder) return fail("Folder not found.")
  if (!(await requireAccessToken(user))) {
    return fail("Connect your GitHub account first.")
  }

  const gitSync: FolderGitSync = {
    owner: input.owner.trim(),
    repo: input.repo.trim(),
    branch: input.branch.trim() || "main",
    pathPrefix: normalizePrefix(input.pathPrefix),
    autoSync: input.autoSync === true,
    commitMessageTemplate: input.commitMessageTemplate.trim() || DEFAULT_COMMIT_MESSAGE,
    lastSyncedAt: null,
    lastCommitSha: null,
    lastError: null,
    status: "idle",
  }
  await writeFolderGitSync(folder._id, gitSync)
  return { ok: true, folderId: folder._id.toString() }
}

export const updateFolderGitSyncSettings = async (
  user: UserDoc,
  workspaceSlug: string,
  folderId: string,
  patch: Partial<Pick<FolderGitSync, "autoSync" | "commitMessageTemplate" | "branch" | "pathPrefix">>,
): Promise<Result> => {
  const loaded = await loadMembership(user, workspaceSlug)
  if (!loaded) return fail("Workspace not found.")
  const id = oid(folderId)
  if (!id) return fail("Folder not found.")
  const folder = await (
    await folders()
  ).findOne({ _id: id, workspaceId: loaded.workspace._id, deletedAt: null })
  if (!folder?.gitSync) return fail("This folder is not linked to GitHub.")

  const gitSync: FolderGitSync = {
    ...folder.gitSync,
    ...(patch.autoSync !== undefined ? { autoSync: patch.autoSync } : {}),
    ...(patch.commitMessageTemplate !== undefined
      ? {
          commitMessageTemplate:
            patch.commitMessageTemplate.trim() || DEFAULT_COMMIT_MESSAGE,
        }
      : {}),
    ...(patch.branch !== undefined ? { branch: patch.branch.trim() || folder.gitSync.branch } : {}),
    ...(patch.pathPrefix !== undefined
      ? { pathPrefix: normalizePrefix(patch.pathPrefix) }
      : {}),
  }
  await writeFolderGitSync(folder._id, gitSync)
  return { ok: true }
}

export const unlinkFolderGitSync = async (
  user: UserDoc,
  workspaceSlug: string,
  folderId: string,
): Promise<Result> => {
  const loaded = await loadMembership(user, workspaceSlug)
  if (!loaded) return fail("Workspace not found.")
  const id = oid(folderId)
  if (!id) return fail("Folder not found.")
  const folder = await (
    await folders()
  ).findOne({ _id: id, workspaceId: loaded.workspace._id })
  if (!folder) return fail("Folder not found.")

  await writeFolderGitSync(folder._id, null)
  const tree = await (await folders()).find({ workspaceId: loaded.workspace._id }).toArray()
  const ids = folderDescendants(tree, folder._id)
  await (await notes()).updateMany(
    {
      workspaceId: loaded.workspace._id,
      folderId: { $in: [...ids].map((value) => new ObjectId(value)) },
      "gitSync.fromFolder": true,
    },
    { $unset: { gitSync: "" } },
  )
  return { ok: true }
}

export const linkNoteGitSync = async (
  user: UserDoc,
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
): Promise<Result<{ content?: string }>> => {
  const loaded = await loadMembership(user, workspaceSlug)
  if (!loaded) return fail("Workspace not found.")
  const id = oid(noteId)
  if (!id) return fail("Note not found.")
  const note = await (
    await notes()
  ).findOne({ _id: id, workspaceId: loaded.workspace._id, deletedAt: null })
  if (!note) return fail("Note not found.")
  if (!canManageNote({ id: user._id.toString() }, toNote(note, false), loaded.membership)) {
    return fail("You cannot manage this note.")
  }
  const accessToken = await requireAccessToken(user)
  if (!accessToken) return fail("Connect your GitHub account first.")

  const path = input.path.replace(/^\/+/, "").trim()
  if (!path) return fail("Choose a file path in the repository.")

  let remoteSha: string | null = null
  let content = note.content
  if (input.populateFromRemote !== false) {
    const remote = await getGithubFile(
      accessToken,
      input.owner.trim(),
      input.repo.trim(),
      path,
      input.branch.trim() || "main",
    )
    if (remote) {
      content = remote.content
      remoteSha = remote.sha
      const titleFromPath = path.split("/").pop()?.replace(/\.[^.]+$/, "") || note.title
      await (await notes()).updateOne(
        { _id: note._id },
        {
          $set: {
            ...await importFields(note, content,user._id.toString()),
            title: note.autoTitle ? titleFromPath : note.title,
            updatedAt: new Date(),
            revision: note.revision + 1,
          },
        },
      )
    }
  }

  const gitSync: NoteGitSync = {
    owner: input.owner.trim(),
    repo: input.repo.trim(),
    branch: input.branch.trim() || "main",
    path,
    autoSync: input.autoSync === true,
    commitMessageTemplate: input.commitMessageTemplate.trim() || DEFAULT_COMMIT_MESSAGE,
    remoteSha,
    lastSyncedAt: remoteSha ? new Date().toISOString() : null,
    lastError: null,
    conflict: null,
    fromFolder: false,
  }
  await writeNoteGitSync(note._id, gitSync)
  return { ok: true, content: input.populateFromRemote !== false ? content : undefined }
}

export const updateNoteGitSyncSettings = async (
  user: UserDoc,
  workspaceSlug: string,
  noteId: string,
  patch: Partial<Pick<NoteGitSync, "autoSync" | "commitMessageTemplate">>,
): Promise<Result> => {
  const loaded = await loadMembership(user, workspaceSlug)
  if (!loaded) return fail("Workspace not found.")
  const id = oid(noteId)
  if (!id) return fail("Note not found.")
  const note = await (
    await notes()
  ).findOne({ _id: id, workspaceId: loaded.workspace._id, deletedAt: null })
  if (!note?.gitSync) return fail("This note is not linked to GitHub.")
  if (!canManageNote({ id: user._id.toString() }, toNote(note, false), loaded.membership)) {
    return fail("You cannot manage this note.")
  }
  const gitSync: NoteGitSync = {
    ...note.gitSync,
    ...(patch.autoSync !== undefined ? { autoSync: patch.autoSync } : {}),
    ...(patch.commitMessageTemplate !== undefined
      ? {
          commitMessageTemplate:
            patch.commitMessageTemplate.trim() || DEFAULT_COMMIT_MESSAGE,
        }
      : {}),
  }
  await writeNoteGitSync(note._id, gitSync)
  return { ok: true }
}

export const unlinkNoteGitSync = async (
  user: UserDoc,
  workspaceSlug: string,
  noteId: string,
): Promise<Result> => {
  const loaded = await loadMembership(user, workspaceSlug)
  if (!loaded) return fail("Workspace not found.")
  const id = oid(noteId)
  if (!id) return fail("Note not found.")
  const note = await (
    await notes()
  ).findOne({ _id: id, workspaceId: loaded.workspace._id })
  if (!note) return fail("Note not found.")
  if (!canManageNote({ id: user._id.toString() }, toNote(note, false), loaded.membership)) {
    return fail("You cannot manage this note.")
  }
  await writeNoteGitSync(note._id, null)
  return { ok: true }
}

export const pushNoteGitSync = async (
  user: UserDoc,
  workspaceSlug: string,
  noteId: string,
): Promise<Result<{ commitSha?: string }>> => {
  const loaded = await loadMembership(user, workspaceSlug)
  if (!loaded) return fail("Workspace not found.")
  const id = oid(noteId)
  if (!id) return fail("Note not found.")
  const note = await (
    await notes()
  ).findOne({ _id: id, workspaceId: loaded.workspace._id, deletedAt: null })
  if (!note?.gitSync) return fail("This note is not linked to GitHub.")
  if (!canWriteNote({ id: user._id.toString() }, toNote(note, false), loaded.membership)) {
    return fail("You cannot edit this note.")
  }
  if (note.gitSync.conflict) {
    return {
      ok: false,
      error: "Resolve the merge conflict before pushing.",
      conflict: note.gitSync.conflict,
    }
  }
  const accessToken = await requireAccessToken(user)
  if (!accessToken) return fail("Connect your GitHub account first.")

  const { owner, repo, branch, path } = note.gitSync
  const remote = await getGithubFile(accessToken, owner, repo, path, branch)
  if (remote && note.gitSync.remoteSha && remote.sha !== note.gitSync.remoteSha) {
    if (remote.content !== note.content) {
      const conflict = {
        localContent: note.content,
        remoteContent: remote.content,
        remoteSha: remote.sha,
        detectedAt: new Date().toISOString(),
      }
      await writeNoteGitSync(note._id, { ...note.gitSync, conflict, lastError: "Conflict" })
      return { ok: false, error: "Remote file changed. Resolve the conflict.", conflict }
    }
  }

  try {
    const message = renderCommitMessage(note.gitSync.commitMessageTemplate, {
      path,
      title: note.title,
      repo: `${owner}/${repo}`,
      branch,
    })
    const result = await createOrUpdateSingleFile({
      accessToken,
      owner,
      repo,
      branch,
      path,
      content: note.content,
      message,
      sha: remote?.sha ?? note.gitSync.remoteSha,
    })
    await writeNoteGitSync(note._id, {
      ...note.gitSync,
      remoteSha: result.blobSha,
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
      conflict: null,
    })
    return { ok: true, commitSha: result.commitSha }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Push failed."
    await writeNoteGitSync(note._id, { ...note.gitSync, lastError: message })
    return fail(message)
  }
}

export const pullNoteGitSync = async (
  user: UserDoc,
  workspaceSlug: string,
  noteId: string,
): Promise<Result<{ content?: string; unchanged?: boolean }>> => {
  const loaded = await loadMembership(user, workspaceSlug)
  if (!loaded) return fail("Workspace not found.")
  const id = oid(noteId)
  if (!id) return fail("Note not found.")
  const note = await (
    await notes()
  ).findOne({ _id: id, workspaceId: loaded.workspace._id, deletedAt: null })
  if (!note?.gitSync) return fail("This note is not linked to GitHub.")
  if (!canWriteNote({ id: user._id.toString() }, toNote(note, false), loaded.membership)) {
    return fail("You cannot edit this note.")
  }
  const accessToken = await requireAccessToken(user)
  if (!accessToken) return fail("Connect your GitHub account first.")

  const remote = await getGithubFile(
    accessToken,
    note.gitSync.owner,
    note.gitSync.repo,
    note.gitSync.path,
    note.gitSync.branch,
  )
  if (!remote) {
    await writeNoteGitSync(note._id, {
      ...note.gitSync,
      lastError: "Remote file is missing. Deletes are not synced automatically.",
    })
    return fail("Remote file is missing. Deletes are not synced automatically.")
  }

  if (note.gitSync.remoteSha && remote.sha === note.gitSync.remoteSha) {
    return { ok: true, unchanged: true }
  }

  if (note.content === remote.content) {
    await writeNoteGitSync(note._id, {
      ...note.gitSync,
      remoteSha: remote.sha,
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
      conflict: null,
    })
    return { ok: true, unchanged: true }
  }

  // Remote moved and local content differs → conflict (do not overwrite silently).
  if (note.gitSync.remoteSha && remote.sha !== note.gitSync.remoteSha) {
    const conflict = {
      localContent: note.content,
      remoteContent: remote.content,
      remoteSha: remote.sha,
      detectedAt: new Date().toISOString(),
    }
    await writeNoteGitSync(note._id, { ...note.gitSync, conflict, lastError: "Conflict" })
    return { ok: false, error: "Remote file changed. Resolve the conflict.", conflict }
  }

  await (await notes()).updateOne(
    { _id: note._id },
    {
      $set: {
        ...await importFields(note, remote.content,user._id.toString()),
        updatedAt: new Date(),
        revision: note.revision + 1,
        gitSync: {
          ...note.gitSync,
          remoteSha: remote.sha,
          lastSyncedAt: new Date().toISOString(),
          lastError: null,
          conflict: null,
        },
      },
    },
  )
  return { ok: true, content: remote.content }
}

export const resolveNoteGitConflict = async (
  user: UserDoc,
  workspaceSlug: string,
  noteId: string,
  resolution: { mode: "local" | "remote" | "manual"; content?: string },
): Promise<Result<{ content: string }>> => {
  const loaded = await loadMembership(user, workspaceSlug)
  if (!loaded) return fail("Workspace not found.")
  const id = oid(noteId)
  if (!id) return fail("Note not found.")
  const note = await (
    await notes()
  ).findOne({ _id: id, workspaceId: loaded.workspace._id, deletedAt: null })
  if (!note?.gitSync?.conflict) return fail("No conflict to resolve.")
  if (!canWriteNote({ id: user._id.toString() }, toNote(note, false), loaded.membership)) {
    return fail("You cannot edit this note.")
  }

  const content =
    resolution.mode === "local"
      ? note.gitSync.conflict.localContent
      : resolution.mode === "remote"
        ? note.gitSync.conflict.remoteContent
        : (resolution.content ?? "")

  const remoteSha =
    resolution.mode === "remote" ? note.gitSync.conflict.remoteSha : note.gitSync.remoteSha

  await (await notes()).updateOne(
    { _id: note._id },
    {
      $set: {
        ...await importFields(note, content,user._id.toString()),
        updatedAt: new Date(),
        revision: note.revision + 1,
        gitSync: {
          ...note.gitSync,
          remoteSha,
          conflict: null,
          lastError: null,
        },
      },
    },
  )
  return { ok: true, content }
}

export const pullFolderGitSync = async (
  user: UserDoc,
  workspaceSlug: string,
  folderId: string,
): Promise<Result<{ imported: number; updated: number }>> => {
  const loaded = await loadMembership(user, workspaceSlug)
  if (!loaded) return fail("Workspace not found.")
  const id = oid(folderId)
  if (!id) return fail("Folder not found.")
  const folder = await (
    await folders()
  ).findOne({ _id: id, workspaceId: loaded.workspace._id, deletedAt: null })
  if (!folder?.gitSync) return fail("This folder is not linked to GitHub.")
  const accessToken = await requireAccessToken(user)
  if (!accessToken) return fail("Connect your GitHub account first.")

  await writeFolderGitSync(folder._id, { ...folder.gitSync, status: "syncing", lastError: null })

  try {
    const { owner, repo, branch, pathPrefix } = folder.gitSync
    const listing = await listTextFilesUnderPrefix(
      accessToken,
      owner,
      repo,
      branch,
      pathPrefix,
    )
    let allFolders = await (
      await folders()
    ).find({ workspaceId: loaded.workspace._id, deletedAt: null }).toArray()
    const descendantIds = folderDescendants(allFolders, folder._id)
    const existingNotes = await (
      await notes()
    )
      .find({
        workspaceId: loaded.workspace._id,
        deletedAt: null,
        $or: [
          { folderId: { $in: [...descendantIds].map((value) => new ObjectId(value)) } },
          { "gitSync.fromFolder": true, "gitSync.owner": owner, "gitSync.repo": repo },
        ],
      })
      .toArray()

    const byPath = new Map(
      existingNotes
        .filter((note) => note.gitSync?.path)
        .map((note) => [note.gitSync!.path, note]),
    )

    let imported = 0
    let updated = 0
    const prefix = normalizePrefix(pathPrefix)

    for (const file of listing.files) {
      const relative = prefix
        ? file.path === prefix
          ? file.path.split("/").pop() || file.path
          : file.path.slice(prefix.length + 1)
        : file.path
      if (!relative || relative.endsWith("/")) continue

      const remote = await getGithubFile(accessToken, owner, repo, file.path, branch)
      if (!remote) continue

      const existing = byPath.get(file.path)
      if (existing) {
        if (existing.gitSync?.remoteSha === remote.sha) continue
        if (
          existing.gitSync?.remoteSha &&
          existing.content !== remote.content &&
          existing.gitSync.remoteSha !== remote.sha
        ) {
          await writeNoteGitSync(existing._id, {
            ...existing.gitSync!,
            conflict: {
              localContent: existing.content,
              remoteContent: remote.content,
              remoteSha: remote.sha,
              detectedAt: new Date().toISOString(),
            },
            lastError: "Conflict",
          })
          continue
        }
        await (await notes()).updateOne(
          { _id: existing._id },
          {
            $set: {
              ...await importFields(existing, remote.content,user._id.toString()),
              updatedAt: new Date(),
              revision: existing.revision + 1,
              gitSync: {
                owner,
                repo,
                branch,
                path: file.path,
                autoSync: folder.gitSync.autoSync,
                commitMessageTemplate: folder.gitSync.commitMessageTemplate,
                remoteSha: remote.sha,
                lastSyncedAt: new Date().toISOString(),
                lastError: null,
                conflict: null,
                fromFolder: true,
              },
            },
          },
        )
        updated += 1
        continue
      }

      const slash = relative.lastIndexOf("/")
      const dir = slash >= 0 ? relative.slice(0, slash) : ""
      const base = slash >= 0 ? relative.slice(slash + 1) : relative
      const title = base.replace(/\.[^.]+$/, "") || base
      const parentFolderId = await ensureFolderChain(
        loaded.workspace._id,
        folder._id,
        dir,
        allFolders,
      )
      allFolders = await (
        await folders()
      ).find({ workspaceId: loaded.workspace._id, deletedAt: null }).toArray()

      const noteId = new ObjectId()
      const doc = newNoteDocument(noteId, loaded.workspace._id, user._id, parentFolderId)
      doc.title = title.slice(0, 200)
      doc.autoTitle = false
      doc.content = remote.content
      doc.gitSync = {
        owner,
        repo,
        branch,
        path: file.path,
        autoSync: folder.gitSync.autoSync,
        commitMessageTemplate: folder.gitSync.commitMessageTemplate,
        remoteSha: remote.sha,
        lastSyncedAt: new Date().toISOString(),
        lastError: null,
        conflict: null,
        fromFolder: true,
      }
      await (await notes()).insertOne(doc)
      imported += 1
    }

    await writeFolderGitSync(folder._id, {
      ...folder.gitSync,
      status: "idle",
      lastSyncedAt: new Date().toISOString(),
      lastCommitSha: listing.commitSha,
      lastError: listing.truncated
        ? "Repository tree was truncated; some files may be missing."
        : null,
    })
    return { ok: true, imported, updated }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Pull failed."
    await writeFolderGitSync(folder._id, {
      ...folder.gitSync,
      status: "error",
      lastError: message,
    })
    return fail(message)
  }
}

export const pushFolderGitSync = async (
  user: UserDoc,
  workspaceSlug: string,
  folderId: string,
): Promise<Result<{ committed: number; commitSha?: string }>> => {
  const loaded = await loadMembership(user, workspaceSlug)
  if (!loaded) return fail("Workspace not found.")
  const id = oid(folderId)
  if (!id) return fail("Folder not found.")
  const folder = await (
    await folders()
  ).findOne({ _id: id, workspaceId: loaded.workspace._id, deletedAt: null })
  if (!folder?.gitSync) return fail("This folder is not linked to GitHub.")
  const accessToken = await requireAccessToken(user)
  if (!accessToken) return fail("Connect your GitHub account first.")

  await writeFolderGitSync(folder._id, { ...folder.gitSync, status: "syncing", lastError: null })

  try {
    const allFolders = await (
      await folders()
    ).find({ workspaceId: loaded.workspace._id, deletedAt: null }).toArray()
    const ids = folderDescendants(allFolders, folder._id)
    const treeNotes = await (
      await notes()
    )
      .find({
        workspaceId: loaded.workspace._id,
        deletedAt: null,
        folderId: { $in: [...ids].map((value) => new ObjectId(value)) },
      })
      .toArray()

    const files: { path: string; content: string; note: NoteDoc }[] = []
    for (const note of treeNotes) {
      if (note.gitSync?.conflict) {
        await writeFolderGitSync(folder._id, {
          ...folder.gitSync,
          status: "conflict",
          lastError: `Conflict in “${note.title}”.`,
        })
        return fail(`Resolve conflicts before pushing (note: ${note.title}).`)
      }
      const path = ensureNotePath(note, folder.gitSync, allFolders, folder._id)
      files.push({ path, content: note.content, note })
    }

    if (files.length === 0) {
      await writeFolderGitSync(folder._id, { ...folder.gitSync, status: "idle" })
      return { ok: true, committed: 0 }
    }

    const message = renderCommitMessage(folder.gitSync.commitMessageTemplate, {
      path: folder.gitSync.pathPrefix || folder.name,
      title: folder.name,
      repo: `${folder.gitSync.owner}/${folder.gitSync.repo}`,
      branch: folder.gitSync.branch,
    })

    const result = await commitGithubFiles({
      accessToken,
      owner: folder.gitSync.owner,
      repo: folder.gitSync.repo,
      branch: folder.gitSync.branch,
      message,
      files: files.map(({ path, content }) => ({ path, content })),
    })

    const now = new Date().toISOString()
    for (const file of files) {
      const remote = await getGithubFile(
        accessToken,
        folder.gitSync.owner,
        folder.gitSync.repo,
        file.path,
        folder.gitSync.branch,
      )
      await writeNoteGitSync(file.note._id, {
        owner: folder.gitSync.owner,
        repo: folder.gitSync.repo,
        branch: folder.gitSync.branch,
        path: file.path,
        autoSync: folder.gitSync.autoSync,
        commitMessageTemplate: folder.gitSync.commitMessageTemplate,
        remoteSha: remote?.sha ?? file.note.gitSync?.remoteSha ?? null,
        lastSyncedAt: now,
        lastError: null,
        conflict: null,
        fromFolder: true,
      })
    }

    await writeFolderGitSync(folder._id, {
      ...folder.gitSync,
      status: "idle",
      lastSyncedAt: now,
      lastCommitSha: result?.commitSha ?? null,
      lastError: null,
    })
    return { ok: true, committed: files.length, commitSha: result?.commitSha }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Push failed."
    await writeFolderGitSync(folder._id, {
      ...folder.gitSync,
      status: "error",
      lastError: message,
    })
    return fail(message)
  }
}

export const maybeAutoPushNote = async (noteId: ObjectId) => {
  try {
    const note = await (await notes()).findOne({ _id: noteId, deletedAt: null })
    if (!note?.gitSync?.autoSync || note.gitSync.conflict) return
    if (!(await readExperimentals()).github) return
    const auth = await getGithubAccessToken(note.createdBy)
    if (!auth) return
    const { users, workspaces } = await import("@/lib/db")
    const workspace = await (await workspaces()).findOne({ _id: note.workspaceId })
    if (!workspace) return
    const user = await (await users()).findOne({ _id: note.createdBy })
    if (!user) return
    await pushNoteGitSync(user, workspace.slug, note._id.toString())
  } catch {
    // Auto-push must not break note saves.
  }
}

export const folderGitSyncSummary = (folder: FolderDoc) =>
  folder.gitSync ? toFolder(folder).gitSync : undefined
