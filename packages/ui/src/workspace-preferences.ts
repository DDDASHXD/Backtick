export const groupingOptions = [
  ["none", "None"],
  ["first-tag", "First tag"],
  ["all-tags", "All tags"],
] as const

export const groupOrderOptions = [
  ["recent", "Recently used"],
  ["name", "Tag name"],
] as const

export const noteSortOptions = [
  ["updated", "Last updated"],
  ["created", "Date created"],
  ["title", "Title"],
] as const

export type SortDirection = "asc" | "desc"
export type WorkspaceNotePreferences = {
  layout: "grid" | "list"
  grouping: (typeof groupingOptions)[number][0]
  groupOrder: (typeof groupOrderOptions)[number][0]
  groupDirection: SortDirection
  sortBy: (typeof noteSortOptions)[number][0]
  sortDirection: SortDirection
}

export const defaultNotePreferences: WorkspaceNotePreferences = {
  layout: "grid",
  grouping: "first-tag",
  groupOrder: "recent",
  groupDirection: "desc",
  sortBy: "updated",
  sortDirection: "desc",
}
