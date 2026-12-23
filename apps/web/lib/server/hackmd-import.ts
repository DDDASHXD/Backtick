import { createHash } from "node:crypto"
import { BSON, ObjectId, type UpdateFilter } from "mongodb"
import { revalidatePath } from "next/cache"

import { folders, hackmdImports, notes, oid, type HackmdImportDoc, type UserDoc } from "@/lib/db"
import {
  HackmdDataError,
  hackmdNoteFolder,
  orderHackmdFolders,
  type HackmdProgress,
} from "@/lib/hackmd-import"
import { normalizeNoteTitle } from "@/lib/note-title"
import {
  getHackmdAccount,
  getHackmdInventory,
  getHackmdNote,
  getHackmdSource,
  HackmdError,
  hackmdToken,
} from "@/lib/server/hackmd-api"
import { getCurrentUser } from "@/lib/server/session"
import {
  canInvite,
  createTeam,
  loadMembership,
  sendWorkspaceInvites,
  uniqueFolderSlug,
} from "@/lib/server/store"
import { parseWorkspaceSetup, type WorkspaceSetup } from "@/lib/workspace-setup"

type Destination = { slug: string } | { setup: WorkspaceSetup }

const expires = (days: number) => new Date(Date.now() + days * 86_400_000)
const stableId = (...parts: string[]) =>
  new ObjectId(createHash("sha256").update(JSON.stringify(parts)).digest().subarray(0, 12))

const itemId = (job: HackmdImportDoc, kind: "folder" | "note", id: string) =>
  stableId("hackmd", job.workspaceId.toHexString(), job.sourceKey, kind, id)

const message = (error: unknown) =>
  error instanceof HackmdError || error instanceof HackmdDataError
    ? error.message
    : "The HackMD import could not continue. Try again."

const resultOf = async <T>(run: () => Promise<T>) => {
  try {
    return { ok: true as const, data: await run() }
  } catch (error) {
    return { ok: false as const, error: message(error) }
  }
}

const signedIn = async () => {
  const user = await getCurrentUser()
  if (!user) throw new HackmdError("Sign in first.")
  return user
}

const destinationFor = async (user: UserDoc, slug: unknown) => {
  const loaded = typeof slug === "string" ? await loadMembership(user, slug) : null
  if (!loaded || !canInvite(loaded.membership.role)) {
    throw new HackmdError("Only workspace owners and admins can import into this workspace.")
  }
  return loaded.workspace
}

const progress = (job: HackmdImportDoc, slug: string): HackmdProgress => ({
  id: job._id.toHexString(),
  slug,
  sourceName: job.sourceName,
  folders: job.folders.length,
  notes: job.notes.length,
  processedFolders: job.processedFolders,
  processedNotes: job.processedNotes,
  addedFolders: job.addedFolders,
  addedNotes: job.addedNotes,
  unavailable: job.unavailable,
  done: !job.active,
})

const findJob = async (user: UserDoc, slug: string, id: unknown) => {
  const workspace = await destinationFor(user, slug)
  const jobId = typeof id === "string" ? oid(id) : null
  const job =
    jobId &&
    (await (
      await hackmdImports()
    ).findOne({
      _id: jobId,
      workspaceId: workspace._id,
      userId: user._id,
    }))
  if (!job) throw new HackmdError("That import could not be found.")
  return job
}

export const connectHackmdFor = async (input: unknown) =>
  resultOf(async () => {
    await signedIn()
    const account = await getHackmdAccount(hackmdToken(input))
    return account.sources.map(({ id, name, kind }) => ({ id, name, kind }))
  })

export const previewHackmdFor = async (input: unknown, sourceId: unknown) =>
  resultOf(async () => {
    await signedIn()
    const token = hackmdToken(input)
    const source = getHackmdSource(await getHackmdAccount(token), sourceId)
    const inventory = await getHackmdInventory(token, source.apiPath)
    return { folders: inventory.folders.length, notes: inventory.notes.length }
  })

export const listHackmdImportsFor = async (slug: string) =>
  resultOf(async () => {
    const user = await signedIn()
    const workspace = await destinationFor(user, slug)
    const jobs = await (
      await hackmdImports()
    )
      .aggregate<Omit<HackmdProgress, "id" | "slug"> & { _id: ObjectId }>([
        {
          $match: {
            workspaceId: workspace._id,
            userId: user._id,
            active: true,
          },
        },
        { $sort: { createdAt: -1 } },
        {
          $project: {
            sourceName: 1,
            folders: { $size: "$folders" },
            notes: { $size: "$notes" },
            processedFolders: 1,
            processedNotes: 1,
            addedFolders: 1,
            addedNotes: 1,
            unavailable: 1,
            done: { $literal: false },
          },
        },
      ])
      .toArray()
    return jobs.map(({ _id, ...job }) => ({
      ...job,
      id: _id.toHexString(),
      slug,
    }))
  })

export const startHackmdImportFor = async (
  input: unknown,
  sourceId: unknown,
  destination: Destination,
  memberRead: unknown,
  requestId: unknown,
) =>
  resultOf(async () => {
    const user = await signedIn()
    if (typeof requestId !== "string" || !/^[a-f0-9]{32}$/.test(requestId)) {
      throw new HackmdError("Could not start the import. Reopen the dialog and try again.")
    }
    if (
      !destination ||
      typeof destination !== "object" ||
      "setup" in destination === "slug" in destination
    ) {
      throw new HackmdError("Choose a destination.")
    }
    const parsed = "setup" in destination ? parseWorkspaceSetup(destination.setup) : null
    if (parsed?.error) throw new HackmdError(parsed.error)
    const existing = "slug" in destination ? await destinationFor(user, destination.slug) : null
    const id = stableId("hackmd-import", user._id.toHexString(), requestId)
    const token = hackmdToken(input)
    const account = await getHackmdAccount(token)
    const source = getHackmdSource(account, sourceId)
    const sourceKey = source.kind === "personal" ? `personal-${account.id}` : source.id
    const workspaceId = existing?._id ?? id
    const collection = await hackmdImports()
    const matching = { workspaceId, sourceKey, active: true }
    const previous = await collection.findOne({ $or: [{ _id: id }, matching] })
    if (previous) {
      if (!previous.workspaceId.equals(workspaceId) || previous.sourceKey !== sourceKey) {
        throw new HackmdError(
          "This request already started a different import. Reopen the dialog to start another.",
        )
      }
      if (!previous.userId.equals(user._id) || previous.sourceAccountId !== account.id) {
        throw new HackmdError(
          "This source already has a pending import. Resume it with the original account.",
        )
      }
      const workspace = existing ?? (await createImportWorkspace(parsed?.setup, id))
      return { progress: progress(previous, workspace.slug) }
    }

    const inventory = await getHackmdInventory(token, source.apiPath)
    const active = inventory.folders.length + inventory.notes.length > 0
    const job: HackmdImportDoc = {
      _id: id,
      workspaceId,
      userId: user._id,
      sourceId: source.id,
      sourceKey,
      sourceAccountId: account.id,
      sourceName: source.name,
      memberRead: memberRead === true,
      ...inventory,
      processedFolders: 0,
      processedNotes: 0,
      addedFolders: 0,
      addedNotes: 0,
      unavailable: 0,
      active,
      createdAt: new Date(),
      expiresAt: expires(active ? 30 : 1),
    }
    if (BSON.calculateObjectSize(job) > 15_000_000) {
      throw new HackmdError("This workspace is too large to import in one job.")
    }
    const workspace = existing ?? (await createImportWorkspace(parsed?.setup, id))
    try {
      await collection.insertOne(job)
    } catch (error) {
      const retry = await collection.findOne({ $or: [{ _id: id }, matching] })
      if (
        retry?.userId.equals(user._id) &&
        retry.sourceAccountId === account.id &&
        retry.workspaceId.equals(workspaceId) &&
        retry.sourceKey === sourceKey
      ) {
        return { progress: progress(retry, workspace.slug) }
      }
      if (retry)
        throw new HackmdError(
          "This source already has a pending import. Resume it with the original account.",
        )
      throw error
    }
    const invitations = parsed?.setup?.invites.length
      ? await sendWorkspaceInvites(workspace.slug, parsed.setup.invites)
      : undefined
    return { progress: progress(job, workspace.slug), invitations }
  })

const createImportWorkspace = async (setup: WorkspaceSetup | undefined, id: ObjectId) => {
  if (!setup) throw new HackmdError("Enter workspace details.")
  const result = await createTeam(setup.name, setup.slug, id)
  if (!result.ok) throw new HackmdError(result.error)
  return result
}

const remoteDate = (value: unknown, fallback: Date) => {
  if (typeof value !== "number" && typeof value !== "string") return fallback
  const date = new Date(value)
  return Number.isNaN(date.valueOf()) ? fallback : date
}

const activeParent = async (job: HackmdImportDoc, sourceId: string | null | undefined) => {
  if (!sourceId) return null
  const _id = itemId(job, "folder", sourceId)
  if (
    !(await (
      await folders()
    ).findOne({ _id, workspaceId: job.workspaceId, deletedAt: null }, { projection: { _id: 1 } }))
  ) {
    throw new HackmdError(
      "An imported folder is missing or in the trash. Restore it before resuming the import.",
    )
  }
  return _id
}

const importFolder = async (job: HackmdImportDoc, item: HackmdImportDoc["folders"][number]) => {
  const collection = await folders()
  const _id = itemId(job, "folder", item.id)
  const filter = { _id, workspaceId: job.workspaceId }
  const existing = await collection.findOne(filter, {
    projection: { hackmdImportId: 1 },
  })
  if (existing) return existing.hackmdImportId?.equals(job._id) ?? false
  const parentId = await activeParent(job, item.parentFolderId)
  const createdAt = remoteDate(item.createdAt, job.createdAt)
  const result = await collection.updateOne(
    filter,
    {
      $setOnInsert: {
        ...filter,
        parentId,
        name: item.name,
        slug: await uniqueFolderSlug(job.workspaceId, parentId, item.name),
        createdAt,
        updatedAt: remoteDate(item.updatedAt, createdAt),
        siteSlug: null,
        siteIndexNoteId: null,
        publishedAt: null,
        deletedAt: null,
        hackmdImportId: job._id,
      },
    },
    { upsert: true },
  )
  return result.upsertedCount === 1
}

const importNote = async (
  job: HackmdImportDoc,
  item: HackmdImportDoc["notes"][number],
  token: string,
  apiPath: string,
  detailsFolder: (paths: unknown) => string | null | undefined,
) => {
  const collection = await notes()
  const _id = itemId(job, "note", item.id)
  const filter = { _id, workspaceId: job.workspaceId }
  const existing = await collection.findOne(filter, {
    projection: { hackmdImportId: 1 },
  })
  if (existing) return existing.hackmdImportId?.equals(job._id) ? "added" : "existing"
  let note: Awaited<ReturnType<typeof getHackmdNote>>
  try {
    note = await getHackmdNote(token, apiPath, item.id)
  } catch (error) {
    if (
      error instanceof HackmdError &&
      (error.status === 403 || error.status === 404 || error.status === 413)
    ) {
      return "unavailable"
    }
    throw error
  }
  const folderId = await activeParent(
    job,
    item.folderId === undefined ? detailsFolder(note.folderPaths) : item.folderId,
  )
  const createdAt = remoteDate(note.createdAt, job.createdAt)
  const result = await collection.updateOne(
    filter,
    {
      $setOnInsert: {
        ...filter,
        folderId,
        title: normalizeNoteTitle(note.title),
        autoTitle: false,
        content: note.content,
        tags: note.tags,
        createdBy: job.userId,
        createdAt,
        updatedAt: remoteDate(note.updatedAt, createdAt),
        deletedAt: null,
        revision: 1,
        shareSlug: null,
        shareView: "view",
        readPermission: job.memberRead ? "workspace" : "owner",
        writePermission: job.memberRead ? "workspace" : "owner",
        commentsEnabled: false,
        publication: null,
        hackmdImportId: job._id,
      },
    },
    { upsert: true },
  )
  return result.upsertedCount === 1 ? "added" : "existing"
}

export const runHackmdBatchFor = async (input: unknown, slug: string, id: unknown) =>
  resultOf(async () => {
    const user = await signedIn()
    const job = await findJob(user, slug, id)
    if (!job.active) return { progress: progress(job, slug) }
    const token = hackmdToken(input)
    const started = Date.now()
    const collection = await hackmdImports()
    const leaseId = new ObjectId()
    const leaseFilter = { _id: job._id, "lease.id": leaseId }
    const claimed = await collection.findOneAndUpdate(
      {
        _id: job._id,
        active: true,
        $or: [{ lease: { $exists: false } }, { "lease.expiresAt": { $lte: new Date() } }],
      },
      {
        $set: {
          lease: { id: leaseId, expiresAt: new Date(started + 60_000) },
          expiresAt: expires(30),
        },
      },
      { returnDocument: "after" },
    )
    if (!claimed)
      throw new HackmdError("This import is already running. Wait a moment and try again.")

    const checkpoint = async (
      update: UpdateFilter<HackmdImportDoc>,
      rollback: () => Promise<unknown>,
    ) => {
      if ((await collection.updateOne(leaseFilter, update)).matchedCount) return
      // The destination may have been deleted during the upstream request.
      if (!(await collection.findOne({ _id: claimed._id }))) await rollback()
      throw new HackmdError(
        "The import was interrupted. Open workspace settings to check its status.",
      )
    }
    try {
      const account = await getHackmdAccount(token)
      if (account.id !== claimed.sourceAccountId)
        throw new HackmdError("Use a token from the HackMD account that started this import.")
      const source = getHackmdSource(account, claimed.sourceId)
      const hasTime = () => Date.now() - started < 15_000
      for (
        let i = 0;
        i < 32 && hasTime() && claimed.processedFolders < claimed.folders.length;
        i++
      ) {
        const item = claimed.folders[claimed.processedFolders]
        const added = Number(await importFolder(claimed, item))
        await checkpoint({ $inc: { processedFolders: 1, addedFolders: added } }, async () => {
          await (
            await folders()
          ).deleteOne({
            _id: itemId(claimed, "folder", item.id),
            hackmdImportId: claimed._id,
          })
        })
        claimed.processedFolders += 1
        claimed.addedFolders += added
      }
      if (claimed.processedFolders === claimed.folders.length) {
        let depths: ReturnType<typeof orderHackmdFolders>["depths"] | undefined
        const detailsFolder = (paths: unknown) =>
          hackmdNoteFolder(paths, (depths ??= orderHackmdFolders(claimed.folders).depths))
        for (let i = 0; i < 8 && hasTime() && claimed.processedNotes < claimed.notes.length; i++) {
          const item = claimed.notes[claimed.processedNotes]
          const outcome = await importNote(claimed, item, token, source.apiPath, detailsFolder)
          const added = Number(outcome === "added")
          const unavailable = Number(outcome === "unavailable")
          await checkpoint(
            { $inc: { processedNotes: 1, addedNotes: added, unavailable } },
            async () => {
              await (
                await notes()
              ).deleteOne({
                _id: itemId(claimed, "note", item.id),
                hackmdImportId: claimed._id,
              })
            },
          )
          claimed.processedNotes += 1
          claimed.addedNotes += added
          claimed.unavailable += unavailable
        }
      }
      if (
        claimed.processedFolders === claimed.folders.length &&
        claimed.processedNotes === claimed.notes.length
      ) {
        await collection.updateOne(leaseFilter, {
          $set: { active: false, expiresAt: expires(1) },
        })
        claimed.active = false
      }
      return { progress: progress(claimed, slug) }
    } catch (error) {
      return { progress: progress(claimed, slug), error: message(error) }
    } finally {
      await collection.updateOne(leaseFilter, { $unset: { lease: "" } })
      if (!claimed.active) revalidatePath("/", "layout")
    }
  })

export const endHackmdImportFor = async (slug: string, id: unknown) =>
  resultOf(async () => {
    const user = await signedIn()
    const job = await findJob(user, slug, id)
    if (!job.active) return true
    const result = await (
      await hackmdImports()
    ).updateOne(
      {
        _id: job._id,
        $or: [{ lease: { $exists: false } }, { "lease.expiresAt": { $lte: new Date() } }],
      },
      { $set: { active: false, expiresAt: expires(1) }, $unset: { lease: "" } },
    )
    if (!result.matchedCount)
      throw new HackmdError("This import is running. Wait for the current batch to finish.")
    return true
  })
