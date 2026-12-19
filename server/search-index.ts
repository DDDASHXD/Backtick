import { setTimeout as sleep } from "node:timers/promises"
import { ObjectId, type Collection } from "mongodb"
import type { NoteDoc } from "../lib/db"
import { indexPath, meili, submit, version } from "../lib/server/meili"

export async function configureIndex() {
  await submit(indexPath() + "/settings", "PATCH", {
    searchableAttributes: ["title", "tags", "body"],
    filterableAttributes: ["workspace", "access", "author"],
    typoTolerance: { minWordSizeForTypos: { oneTypo: 3, twoTypos: 8 } },
  })
}

async function indexedVersions() {
  const versions = new Map<string, string>()
  for (let offset = 0; ; offset += 1000) {
    const { results } = await meili<{ results: { id: string; version: string }[] }>(
      indexPath() + `/documents?fields=id,version&limit=1000&offset=${offset}`
    )
    for (const doc of results) versions.set(doc.id, doc.version)
    if (results.length < 1000) return versions
  }
}

// Standalone MongoDB has no change streams. Poll the timestamp index, then
// periodically reconcile IDs to catch hard deletes, restores and missed writes.
export function createSync(collection: Collection<NoteDoc>) {
  let since: Date | undefined
  let versions = new Map<string, string>()
  return async function sync(full = false) {
    const next = new Date(Date.now() - 3000)
    if (full || !since) {
      versions = await indexedVersions()
      since = undefined
    }
    const removed = since ? new Set<string>() : new Set(versions.keys())
    const changed: ObjectId[] = []
    const cursor = collection.find(since ? { updatedAt: { $gte: since } } : {}).project<NoteDoc>({
      workspaceId: 1,
      updatedAt: 1,
      revision: 1,
      readPermission: 1,
      createdBy: 1,
      deletedAt: 1,
    })
    for await (const row of cursor) {
      const id = row._id.toString()
      if (row.deletedAt) {
        if (versions.has(id)) removed.add(id)
        continue
      }
      removed.delete(id)
      if (versions.get(id) !== version(row)) changed.push(row._id)
    }
    const ids = [...removed]
    for (let i = 0; i < ids.length; i += 1000) {
      const batch = ids.slice(i, i + 1000)
      await submit(indexPath() + "/documents/delete-batch", "POST", batch)
      for (const id of batch) versions.delete(id)
    }
    for (let i = 0; i < changed.length; i += 50) {
      const rows = await collection
        .find({ _id: { $in: changed.slice(i, i + 50) }, deletedAt: null })
        .project<NoteDoc>({ yjsState: 0, documentData: 0, customCss: 0 })
        .toArray()
      const docs = rows.map((row) => ({
        id: row._id.toString(),
        workspace: row.workspaceId.toString(),
        version: version(row),
        access: row.readPermission,
        author: row.createdBy.toString(),
        title: row.title,
        tags: row.tags,
        body: row.documentType ? (row.documentSearch ?? "") : row.content,
      }))
      if (!docs.length) continue
      await submit(indexPath() + "/documents?primaryKey=id", "POST", docs)
      for (const doc of docs) versions.set(doc.id, doc.version)
    }
    since = next
  }
}

export async function startSearchIndex(collection: Collection<NoteDoc>) {
  await collection.createIndex({ updatedAt: 1 })
  const sync = createSync(collection)
  let reconcileAt = 0
  for (;;) {
    try {
      if (!reconcileAt) await configureIndex()
      const full = Date.now() >= reconcileAt
      await sync(full)
      if (full) reconcileAt = Date.now() + 60000
      await sleep(1500)
    } catch (error) {
      console.error("Search sync failed, retrying", error)
      await sleep(5000)
      reconcileAt = 0
    }
  }
}
