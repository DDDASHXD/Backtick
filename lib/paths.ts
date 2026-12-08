import type { FolderRecord, NoteRecord } from "@/lib/types"

export const quickNotesView = "quick-notes"

export const quickNotesPath = (workspaceSlug: string) =>
  `/w/${workspaceSlug}?view=${quickNotesView}`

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

export const notePublicPath = (
  folders: FolderRecord[],
  note: Pick<NoteRecord, "folderId" | "published" | "publicationSlug">
) => {
  if (!note.published || !note.publicationSlug) return null
  const site = publishedSite(folders, note.folderId)
  if (!site?.siteSlug) return `/p/${note.publicationSlug}`
  const chain = folderChain(folders, note.folderId)
  const start = chain.findIndex((folder) => folder.id === site.id)
  const tail = chain
    .slice(start + 1)
    .map((folder) => folder.slug)
    .concat(note.publicationSlug)
  return `/p/${site.siteSlug}/${tail.join("/")}`
}
