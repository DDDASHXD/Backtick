export type PinChange = {
  scope: string
  id: string
  action: "add" | "remove" | "move"
  target?: string
}

export function changePins(ids: string[], { action, id, target }: PinChange) {
  if (action === "add") return ids.includes(id) ? ids : [...ids, id]
  if (action === "remove") return ids.filter((item) => item !== id)
  const from = ids.indexOf(id)
  const to = target ? ids.indexOf(target) : -1
  if (from < 0 || to < 0 || from === to) return ids
  const next = [...ids]
  next.splice(from, 1)
  next.splice(to, 0, id)
  return next
}

export function visiblePins(
  shared: Record<string, string[]> = {},
  sidebar: string[] = [],
  notes: { id: string; folderId: string | null; deletedAt: string | null }[],
  folders: { id: string; deletedAt: string | null }[],
): Record<string, string[]> {
  const liveNotes = new Map(notes.filter((note) => !note.deletedAt).map((note) => [note.id, note]))
  const liveFolders = new Set(
    folders.filter((folder) => !folder.deletedAt).map((folder) => folder.id),
  )
  const result: Record<string, string[]> = {}
  for (const [scope, ids] of Object.entries(shared)) {
    if (scope !== "home" && !liveFolders.has(scope)) continue
    result[scope] = ids.filter((id) => {
      const note = liveNotes.get(id)
      return note && (scope === "home" || note.folderId === scope)
    })
  }
  result.sidebar = sidebar.filter((id) =>
    id.startsWith("folder:") ? liveFolders.has(id.slice(7)) : liveNotes.has(id),
  )
  return result
}
