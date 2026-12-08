export const hasQuickNoteText = (content: string, title?: string) =>
  Boolean(content.trim() || title?.trim())

export const parseQuickNoteDraft = (input: unknown) => {
  if (!input || typeof input !== "object") return null
  const { workspace, content, title, tags } = input as Record<string, unknown>
  if (
    typeof workspace !== "string" ||
    typeof content !== "string" ||
    content.length > 500_000 ||
    (title !== undefined && typeof title !== "string") ||
    !Array.isArray(tags) ||
    !tags.every((tag): tag is string => typeof tag === "string") ||
    !hasQuickNoteText(content, title)
  ) {
    return null
  }
  return { workspace, content, title, tags }
}
