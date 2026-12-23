export type HackmdFolder = {
  id: string
  name: string
  parentFolderId: string | null
  createdAt?: unknown
  updatedAt?: unknown
}

export type HackmdSource = {
  id: string
  name: string
  kind: "personal" | "team"
}

export type HackmdProgress = {
  id: string
  slug: string
  sourceName: string
  folders: number
  notes: number
  processedFolders: number
  processedNotes: number
  addedFolders: number
  addedNotes: number
  unavailable: number
  done: boolean
}

export class HackmdDataError extends Error {}

export const isSourceId = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9_-]{1,160}$/.test(value)

export const orderHackmdFolders = (folders: HackmdFolder[]) => {
  const depths = new Map<string, number>()
  const byId = new Map(folders.map((folder) => [folder.id, folder]))
  if (byId.size !== folders.length) throw new HackmdDataError("HackMD returned duplicate folders.")

  const visit = (id: string, path: Set<string>): number => {
    const depth = depths.get(id)
    if (depth !== undefined) return depth
    const folder = byId.get(id)
    if (!folder || path.has(id) || path.size > 50) {
      throw new HackmdDataError(
        "HackMD returned an invalid folder hierarchy. Check the source and try again.",
      )
    }
    path.add(id)
    const result = folder.parentFolderId === null ? 0 : visit(folder.parentFolderId, path) + 1
    path.delete(id)
    depths.set(id, result)
    return result
  }
  for (const id of byId.keys()) visit(id, new Set())
  return {
    folders: folders.toSorted((a, b) => depths.get(a.id)! - depths.get(b.id)!),
    depths,
  }
}

// Use IDs and tree depth, so neither the breadcrumb order nor duplicate names matter.
export const hackmdNoteFolder = (paths: unknown, depths: ReadonlyMap<string, number>) => {
  if (paths === undefined) return undefined
  if (!Array.isArray(paths)) throw new HackmdDataError("HackMD returned invalid note folder data.")
  let deepest: string | null = null
  for (const path of paths) {
    const id: unknown = path?.id
    if (!isSourceId(id) || !depths.has(id)) {
      throw new HackmdDataError("A note points to a folder missing from HackMD’s folder list.")
    }
    if (deepest === null || depths.get(id)! > depths.get(deepest)!) deepest = id
  }
  return deepest
}
