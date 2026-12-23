import { isSiteBoundary } from "@/lib/paths"
import type { FolderRecord, NoteRecord } from "@/lib/types"

export type FolderSiteSettings = { title: string; description: string; indexable: boolean }

export const folderSiteTitleLimit = 200
export const folderSiteDescriptionLimit = 300

export const folderSiteSettings = (folder: FolderRecord): FolderSiteSettings => ({
  title: folder.siteTitle ?? "",
  description: folder.siteDescription ?? "",
  indexable: folder.siteIndexable !== false,
})

export const folderSitePath = (slug: string) => `/p/${encodeURIComponent(slug)}`

export const listFolderSiteContents = (folder: FolderRecord, folders: FolderRecord[], notes: NoteRecord[]) => {
  const children = new Map<string, FolderRecord[]>()
  for (const child of folders) {
    if (child.deletedAt || !child.parentId) continue
    const siblings = children.get(child.parentId) ?? []
    siblings.push(child)
    children.set(child.parentId, siblings)
  }

  const paths = new Map([[folder.id, { url: "", label: "" }]])
  const sites: { folder: FolderRecord; label: string }[] = []
  for (const [id, path] of paths) {
    for (const child of children.get(id) ?? []) {
      if (paths.has(child.id)) continue
      const label = path.label ? `${path.label} / ${child.name}` : child.name
      if (isSiteBoundary(child)) sites.push({ folder: child, label })
      else paths.set(child.id, { url: `${path.url}/${encodeURIComponent(child.slug)}`, label })
    }
  }

  const entries = notes.flatMap((note) => {
    const folderPath = note.folderId && paths.get(note.folderId)
    if (!folderPath || note.deletedAt) return []
    const path = note.published && note.publicationSlug
      ? `${folderPath.url}/${encodeURIComponent(note.publicationSlug)}`
      : null
    return [{ note, folderLabel: folderPath.label, path }]
  })

  const counts = new Map<string, number>()
  for (const { path } of entries) if (path) counts.set(path, (counts.get(path) ?? 0) + 1)

  return {
    folders: folders.filter((child) => paths.has(child.id)),
    entries: entries.map(({ note, folderLabel, path }) => {
      const childPath = note.folderId && children.get(note.folderId)
      const collision = childPath && childPath.some((child) => child.slug === note.publicationSlug)
      return {
        note,
        folderLabel,
        path: path && !collision && counts.get(path) === 1 ? path : null,
        title: note.publicationTitle || note.title,
      }
    }).sort((a, b) => a.folderLabel.localeCompare(b.folderLabel) || a.title.localeCompare(b.title) || a.note.id.localeCompare(b.note.id)),
    sites: sites.sort((a, b) => a.label.localeCompare(b.label)),
  }
}
