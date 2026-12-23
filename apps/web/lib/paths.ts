import type { FolderRecord, NoteRecord } from "@/lib/types"

export const quickNotesView = "quick-notes"

export const quickNotesPath = (workspaceSlug: string) =>
  `/w/${workspaceSlug}?view=${quickNotesView}`

export const sharedRootPath = "/shared"

export const sharedItemPath = (
  kind: "folder" | "note",
  id: string,
  accessKey = "direct",
) =>
  accessKey === "direct"
    ? `${sharedRootPath}/${kind}/${id}`
    : `/s/access/${accessKey}/${kind}/${id}`

export const folderChain = (folders: FolderRecord[], folderId: string | null) => {
  const byId = new Map(folders.map((folder) => [folder.id, folder]))
  const chain: FolderRecord[] = []
  const seen = new Set<string>()
  let current = folderId ? byId.get(folderId) : undefined
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    chain.push(current)
    current = current.parentId ? byId.get(current.parentId) : undefined
  }
  return chain.reverse()
}

export const publishedSite = (
  folders: FolderRecord[],
  folderId: string | null
) => {
  for (const folder of [...folderChain(folders, folderId)].reverse()) {
    if (folder.siteSlug && folder.publishedAt && !folder.deletedAt) return folder
  }
  return null
}

// Older unpublished folders did not own any routes. Once taken offline with
// the new flow, a site retains ownership so its pages cannot fall back to /p.
export const isSiteBoundary = (folder: FolderRecord) =>
  Boolean(folder.siteSlug && (folder.publishedAt || folder.siteOffline))

export const publicationSite = (folders: FolderRecord[], folderId: string | null) =>
  folderChain(folders, folderId).reverse().find(isSiteBoundary)

export const publicFolderPath = (
  folders: FolderRecord[],
  site: FolderRecord,
  folderId: string,
) => {
  const chain = folderChain(folders, folderId)
  const start = chain.findIndex((folder) => folder.id === site.id)
  if (start < 0 || !site.siteSlug) return null
  const tail = chain.slice(start + 1)
  if (tail.some(isSiteBoundary)) return null
  return `/p/${[site.siteSlug, ...tail.map((folder) => folder.slug)].map(encodeURIComponent).join("/")}`
}

export const notePublicPath = (
  folders: FolderRecord[],
  note: Pick<NoteRecord, "folderId" | "published" | "publicationSlug">
) => {
  if (!note.published || !note.publicationSlug) return null
  const chain = folderChain(folders, note.folderId)
  if (note.folderId && (!chain.length || chain[0].parentId || chain.some((folder) => folder.deletedAt))) {
    return null
  }
  const site = publicationSite(folders, note.folderId)
  if (!site) return `/p/${encodeURIComponent(note.publicationSlug)}`
  if (!site.publishedAt || !note.folderId) return null
  const path = publicFolderPath(folders, site, note.folderId)
  return path ? `${path}/${encodeURIComponent(note.publicationSlug)}` : null
}

export const canonicalNotePublicPath = (
  folders: FolderRecord[],
  note: Pick<NoteRecord, "id" | "folderId" | "published" | "publicationSlug">,
) => {
  const path = notePublicPath(folders, note)
  const site = path ? publicationSite(folders, note.folderId) : undefined
  return site?.siteSlug && site.siteIndexNoteId === note.id
    ? `/p/${encodeURIComponent(site.siteSlug)}`
    : path
}
