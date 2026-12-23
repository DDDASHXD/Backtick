export const maxNoteTags = 20
export const maxNoteTagLength = 40

export const normalizeNoteTag = (tag: string) => tag.trim().toLowerCase().slice(0, maxNoteTagLength)

export const cleanEditedNoteTags = (
  tags: string[],
  existing: string[],
  available: string[] = []
) => {
  const saved = new Set(existing)
  const known = new Set(available)
  // Imported tags may have different casing or exceed today's limits.
  const retained = new Set(tags.filter((tag) => saved.has(tag)))
  let newSlots = maxNoteTags - retained.size
  const result = new Set<string>()
  for (const tag of tags) {
    if (retained.has(tag)) {
      result.add(tag)
    } else {
      const clean = known.has(tag) ? tag : normalizeNoteTag(tag)
      if (!clean || newSlots <= 0 || retained.has(clean) || result.has(clean)) continue
      result.add(clean)
      newSlots--
    }
  }
  return [...result]
}
