export type TagKey = string | null
export type TagMatch = "and" | "or"
export type TagOption = { tag: TagKey; count: number }

export const tagLabel = (tag: TagKey) =>
  tag === null ? "Untagged" : tag === "Untagged" ? "Untagged (tag)" : tag
