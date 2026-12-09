import { diffLines } from "@/lib/collab/diff"

export type LineHistorySnapshot = {
  id: string | null
  createdAt: string
  createdBy: string | null
  content: string
}

export type LineHistoryEntry = {
  versionId: string | null
  createdAt: string
  createdBy: string | null
  text: string
  previousText: string | null
}

/** Map a 0-based line in `after` back to the matching line in `before`, or -1 if it was inserted. */
export const mapLineBackward = (before: string, after: string, afterIndex: number) => {
  const b = after.split("\n")
  if (afterIndex < 0 || afterIndex >= b.length) return -1
  const changes = diffLines(before, after)
  let ai = 0
  let bi = 0
  let i = 0
  while (i < changes.length) {
    const line = changes[i]
    if (line.type === "same") {
      if (bi === afterIndex) return ai
      ai += 1
      bi += 1
      i += 1
      continue
    }
    // Treat remove+add runs as replacements so edited lines keep ancestry.
    const removes: number[] = []
    while (i < changes.length && changes[i].type === "remove") {
      removes.push(ai)
      ai += 1
      i += 1
    }
    const adds: number[] = []
    while (i < changes.length && changes[i].type === "add") {
      adds.push(bi)
      bi += 1
      i += 1
    }
    const addPos = adds.indexOf(afterIndex)
    if (addPos >= 0) {
      if (!removes.length) return -1
      return removes[Math.min(addPos, removes.length - 1)]
    }
  }
  return -1
}

/**
 * Build newest-first edit history for the line currently at `lineNumber` (1-based)
 * in `currentContent`, by walking note snapshots oldest → newest.
 */
export const buildLineHistory = (
  snapshots: LineHistorySnapshot[],
  lineNumber: number,
  currentContent: string
): LineHistoryEntry[] => {
  const lineIndex = lineNumber - 1
  if (lineIndex < 0) return []

  const ordered = [...snapshots].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const chain: LineHistorySnapshot[] = [
    ...ordered,
    {
      id: null,
      createdAt: new Date().toISOString(),
      createdBy: null,
      content: currentContent,
    },
  ]

  type Raw = { versionId: string | null; createdAt: string; createdBy: string | null; text: string }
  const raw: Raw[] = []
  let index = lineIndex

  for (let i = chain.length - 1; i >= 0; i -= 1) {
    const snap = chain[i]
    const lines = snap.content.split("\n")
    if (index < 0 || index >= lines.length) break
    raw.push({
      versionId: snap.id,
      createdAt: snap.createdAt,
      createdBy: snap.createdBy,
      text: lines[index],
    })
    if (i === 0) break
    index = mapLineBackward(chain[i - 1].content, snap.content, index)
  }

  // raw is newest → oldest; collapse consecutive identical texts, keep newest metadata.
  const collapsed: LineHistoryEntry[] = []
  for (let i = 0; i < raw.length; i += 1) {
    const entry = raw[i]
    const older = raw[i + 1]
    if (collapsed.length && collapsed[collapsed.length - 1].text === entry.text) continue
    collapsed.push({
      versionId: entry.versionId,
      createdAt: entry.createdAt,
      createdBy: entry.createdBy,
      text: entry.text,
      previousText: older && older.text !== entry.text ? older.text : null,
    })
  }
  return collapsed
}
