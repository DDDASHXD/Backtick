import * as React from "react"

import {
  defaultNotePreferences,
  groupingOptions,
  groupOrderOptions,
  noteSortOptions,
  type WorkspaceNotePreferences,
} from "@/lib/workspace-notes"

const preferenceEvent = "backtick:workspace-note-preferences"
const inMemory = new Map<string, string>()

const readPreferences = (key: string) => {
  const fallback = inMemory.get(key)
  if (fallback !== undefined) return fallback
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

const parsePreferences = (raw: string | null): WorkspaceNotePreferences => {
  if (!raw) return defaultNotePreferences
  try {
    const saved = JSON.parse(raw) as Partial<WorkspaceNotePreferences> | null
    return {
      layout: saved?.layout === "list" ? "list" : "grid",
      grouping:
        groupingOptions.find(([value]) => value === saved?.grouping)?.[0] ??
        defaultNotePreferences.grouping,
      groupOrder:
        groupOrderOptions.find(([value]) => value === saved?.groupOrder)?.[0] ??
        defaultNotePreferences.groupOrder,
      groupDirection: saved?.groupDirection === "asc" ? "asc" : "desc",
      sortBy:
        noteSortOptions.find(([value]) => value === saved?.sortBy)?.[0] ??
        defaultNotePreferences.sortBy,
      sortDirection: saved?.sortDirection === "asc" ? "asc" : "desc",
    }
  } catch {
    return defaultNotePreferences
  }
}

const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange)
  window.addEventListener(preferenceEvent, onChange)
  return () => {
    window.removeEventListener("storage", onChange)
    window.removeEventListener(preferenceEvent, onChange)
  }
}

export const useWorkspaceNotePreferences = (userId: string) => {
  const key = `backtick:workspace-note-preferences:v1:${userId}`
  const raw = React.useSyncExternalStore(
    subscribe,
    () => readPreferences(key),
    () => null
  )
  const preferences = React.useMemo(() => parsePreferences(raw), [raw])

  const update = (changes: Partial<WorkspaceNotePreferences>) => {
    const next = JSON.stringify({ ...parsePreferences(readPreferences(key)), ...changes })
    try {
      window.localStorage.setItem(key, next)
      inMemory.delete(key)
    } catch {
      inMemory.set(key, next)
    }
    window.dispatchEvent(new Event(preferenceEvent))
  }

  return [preferences, update] as const
}
