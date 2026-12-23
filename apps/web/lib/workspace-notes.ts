import type { NoteRecord } from "./types"
import type { TagKey, TagMatch, TagOption } from "@backtick/ui/workspace-tags"
import type { WorkspaceNotePreferences } from "@backtick/ui/workspace-preferences"

export {
  defaultNotePreferences,
  groupOrderOptions,
  groupingOptions,
  noteSortOptions,
  type SortDirection,
  type WorkspaceNotePreferences,
} from "@backtick/ui/workspace-preferences"
export {
  tagLabel,
  type TagKey,
  type TagMatch,
  type TagOption,
} from "@backtick/ui/workspace-tags"

type BrowserNote = Pick<NoteRecord, "id" | "tags" | "title" | "createdAt" | "updatedAt">

const tagCollator = new Intl.Collator("en", { sensitivity: "base", numeric: true })
const compareTagNames = (a: string, b: string) =>
  tagCollator.compare(a, b) || a.localeCompare(b, "en")

export const sidebarTagPageSize = 5

export const sortSidebarTags = (tags: Iterable<readonly [string, number]>) =>
  [...tags].sort(
    ([aTag, aCount], [bTag, bCount]) =>
      bCount - aCount || compareTagNames(aTag, bTag),
  )

export const tagsForNotes = (notes: BrowserNote[], include: TagKey[] = []): TagOption[] => {
  const counts = new Map<TagKey, number>(include.map((tag) => [tag, 0]))
  for (const note of notes) {
    const tags = note.tags.length ? new Set(note.tags) : [null]
    for (const tag of tags) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  return Array.from(counts, ([tag, count]) => ({ tag, count })).sort((a, b) =>
    a.tag === null ? 1 : b.tag === null ? -1 : compareTagNames(a.tag, b.tag)
  )
}

export const filterWorkspaceNotes = <T extends BrowserNote>(
  notes: T[],
  selected: TagKey[],
  match: TagMatch
) => {
  if (!selected.length) return notes
  return notes.filter((note) => {
    const hasTag = (tag: TagKey) =>
      tag === null ? note.tags.length === 0 : note.tags.includes(tag)
    return match === "and" ? selected.every(hasTag) : selected.some(hasTag)
  })
}

type NoteGroup<T> = { key: string; tag: TagKey; latest: string; notes: T[] }

export const groupWorkspaceNotes = <T extends BrowserNote>(
  notes: T[],
  { grouping, groupOrder, groupDirection, sortBy, sortDirection }: WorkspaceNotePreferences
): NoteGroup<T>[] => {
  if (!notes.length) return []
  const sortFactor = sortDirection === "asc" ? 1 : -1
  const sorted = [...notes].sort((a, b) => {
    const difference =
      sortBy === "title"
        ? compareTagNames(a.title, b.title)
        : (sortBy === "created" ? a.createdAt : a.updatedAt).localeCompare(
            sortBy === "created" ? b.createdAt : b.updatedAt
          )
    return (
      difference * sortFactor || b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id)
    )
  })

  if (grouping === "none") return [{ key: "all", tag: null, latest: "", notes: sorted }]

  const groups = new Map<TagKey, NoteGroup<T>>()
  for (const note of sorted) {
    const tags = !note.tags.length
      ? [null]
      : grouping === "first-tag"
        ? note.tags.slice(0, 1)
        : new Set(note.tags)
    for (const tag of tags) {
      let group = groups.get(tag)
      if (!group) {
        group = { key: tag === null ? "untagged" : `tag:${tag}`, tag, latest: "", notes: [] }
        groups.set(tag, group)
      }
      if (note.updatedAt > group.latest) group.latest = note.updatedAt
      group.notes.push(note)
    }
  }

  const groupFactor = groupDirection === "asc" ? 1 : -1
  return [...groups.values()].sort((a, b) => {
    if (a.tag === null) return 1
    if (b.tag === null) return -1
    const byName = compareTagNames(a.tag, b.tag)
    return (
      (groupOrder === "recent" ? a.latest.localeCompare(b.latest) : byName) * groupFactor || byName
    )
  })
}
