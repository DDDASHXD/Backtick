import { isSiteBoundary } from "@/lib/paths"
import type { FolderRecord, NoteRecord } from "@/lib/types"

export type ReaderDestination = { id: string; title: string; href: string }
type ReaderSiteNote = ReaderDestination & { description: string }

export type ReaderBranch = {
  id: string
  title: string
  href: string
  branches: ReaderBranch[]
  pages: ReaderSiteNote[]
  pageCount: number
}

const byTitle = (left: ReaderDestination, right: ReaderDestination) =>
  left.title.localeCompare(right.title, "en", {
    numeric: true,
    sensitivity: "base",
  }) || left.href.localeCompare(right.href)

const append = <T>(groups: Map<string, T[]>, parent: string, value: T) => {
  const children = groups.get(parent)
  if (children) children.push(value)
  else groups.set(parent, [value])
}

export const buildReaderSite = ({
  site,
  folders,
  pages,
  indexId,
}: {
  site: FolderRecord
  folders: FolderRecord[]
  pages: NoteRecord[]
  indexId?: string | null
}) => {
  const home = `/p/${encodeURIComponent(site.siteSlug ?? site.slug)}`
  const childFolders = new Map<string, FolderRecord[]>()
  const childPages = new Map<string, NoteRecord[]>()
  const branchesById = new Map<string, ReaderBranch>()
  const seen = new Set<string>()

  for (const folder of folders) {
    if (
      folder.parentId &&
      !folder.deletedAt &&
      !isSiteBoundary(folder)
    ) {
      append(childFolders, folder.parentId, folder)
    }
  }
  for (const page of pages) {
    if (
      page.folderId &&
      page.id !== indexId &&
      page.published &&
      !page.deletedAt
    ) {
      append(childPages, page.folderId, page)
    }
  }

  const visit = (
    folder: FolderRecord,
    href: string,
  ): ReaderBranch | undefined => {
    if (seen.has(folder.id)) return
    seen.add(folder.id)
    // The resolver already checked page eligibility. Build links from the
    // public branch, which does not include ancestors above the site root.
    const leafPages = (childPages.get(folder.id) ?? [])
      .flatMap((page) =>
        page.publicationSlug
          ? [
              {
                id: page.id,
                title: page.title,
                href: `${href}/${encodeURIComponent(page.publicationSlug)}`,
                description: page.publicationDescription,
              },
            ]
          : [],
      )
      .sort(byTitle)
    const branches = (childFolders.get(folder.id) ?? [])
      .flatMap(
        (child) =>
          visit(child, `${href}/${encodeURIComponent(child.slug)}`) ?? [],
      )
      .sort(byTitle)
    const pageCount = branches.reduce(
      (sum, branch) => sum + branch.pageCount,
      leafPages.length,
    )
    const branch = {
      id: folder.id,
      title: folder.name,
      href,
      branches,
      pages: leafPages,
      pageCount,
    }
    branchesById.set(folder.id, branch)
    return branch
  }
  const root = visit(site, home)!
  const ordered: ReaderDestination[] = [
    { id: indexId ?? site.id, title: site.name, href: home },
  ]
  const collect = (branch: ReaderBranch) => {
    for (const page of branch.pages) ordered.push(page)
    for (const child of branch.branches) collect(child)
  }
  collect(root)
  return { root, branchesById, ordered }
}

export const readerNeighbors = (
  pages: ReaderDestination[],
  currentId: string,
) => {
  const index = pages.findIndex((page) => page.id === currentId)
  return index < 0 ? {} : { previous: pages[index - 1], next: pages[index + 1] }
}
