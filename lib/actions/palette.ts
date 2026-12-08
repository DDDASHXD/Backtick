import { defaultFilter } from "cmdk"

import type { Action, ActionCategory } from "@/lib/actions/types"
import type { FolderRecord, ShellData } from "@/lib/types"

export type PaletteCatalogue = Pick<ShellData, "workspaces" | "trees">

export type PaletteEntry = {
  id: string
  title: string
  group: ActionCategory | "Notes" | "Folders" | "Workspaces"
  detail?: string
  keywords: string[]
  action: Action
  args?: [string]
  currentWorkspace?: boolean
}

export const commandEntry = (action: Action): PaletteEntry => ({
  id: action.id,
  title: action.name,
  group: action.category,
  keywords: [action.category, action.description ?? ""],
  action,
})

const ancestors = (folders: Map<string, FolderRecord>, id: string | null) => {
  const result: FolderRecord[] = []
  const seen = new Set<string>()
  let current = id
  while (current && !seen.has(current)) {
    const folder = folders.get(current)
    if (!folder) break
    result.push(folder)
    seen.add(current)
    current = folder.parentId
  }
  return result.reverse()
}

export const workspaceEntries = (
  catalogue: PaletteCatalogue,
  workspaceSlug: string | null,
  action: Action
): PaletteEntry[] =>
  catalogue.workspaces.flatMap((workspace) => {
    const root = `/w/${workspace.slug}`
    const currentWorkspace = workspace.slug === workspaceSlug
    const tree = catalogue.trees[workspace.slug]
    const result: PaletteEntry[] = [
      {
        id: `workspace:${workspace.id}`,
        title: workspace.name,
        group: "Workspaces",
        detail: currentWorkspace ? "Current workspace" : "Workspace",
        keywords: ["workspace switch", workspace.slug],
        action,
        args: [root],
        currentWorkspace,
      },
    ]
    if (!tree) return result

    const folders = new Map(
      tree.folders.filter((folder) => !folder.deletedAt).map((folder) => [folder.id, folder])
    )
    for (const folder of folders.values()) {
      const path = ancestors(folders, folder.id)
      const detail = [workspace.name, ...path.slice(0, -1).map((parent) => parent.name)].join(" / ")
      result.push({
        id: `folder:${folder.id}`,
        title: folder.name,
        group: "Folders",
        detail,
        keywords: ["folder", detail],
        action,
        args: [`${root}/folder/${path.map((parent) => parent.id).join("/")}`],
        currentWorkspace,
      })
    }

    for (const note of tree.notes) {
      if (note.deletedAt) continue
      const detail = [
        workspace.name,
        ...ancestors(folders, note.folderId).map((folder) => folder.name),
      ].join(" / ")
      result.push({
        id: `note:${note.id}`,
        title: note.title || "Untitled",
        group: "Notes",
        detail,
        keywords: ["note document", detail, ...note.tags],
        action,
        args: [`${root}/note/${note.id}`],
        currentWorkspace,
      })
    }
    return result
  })

const normalize = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase()

export const indexPalette = (entries: PaletteEntry[]) =>
  entries.map((entry) => ({
    entry,
    title: normalize(entry.title),
    id: normalize(entry.id),
    keywords: entry.keywords.map(normalize),
  }))

export const searchPalette = (entries: ReturnType<typeof indexPalette>, query: string) => {
  const needle = normalize(query)
  if (!needle) return []
  return entries
    .map(({ entry, title, id, keywords }) => ({
      entry,
      score:
        title === needle || id === needle
          ? 4
          : title.startsWith(needle)
            ? 3
            : title.includes(needle)
              ? 2
              : Math.max(
                  defaultFilter(title, needle),
                  defaultFilter(title, needle, keywords) * 0.75
                ),
    }))
    .filter(({ score }) => score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(Boolean(a.entry.args)) - Number(Boolean(b.entry.args)) ||
        Number(Boolean(b.entry.currentWorkspace)) - Number(Boolean(a.entry.currentWorkspace)) ||
        a.entry.title.localeCompare(b.entry.title)
    )
    .slice(0, 40)
    .map(({ entry }) => entry)
}

const historyLimit = 6

export const readPaletteHistory = (key?: string): string[] => {
  if (!key) return []
  try {
    const history: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]")
    if (Array.isArray(history)) {
      return [...new Set(history.filter((id): id is string => typeof id === "string"))].slice(
        0,
        historyLimit
      )
    }
  } catch {
    // The launcher still works when storage is disabled.
  }
  return []
}

export const rememberPaletteEntry = (key: string | undefined, id: string) => {
  if (!key) return
  try {
    const history = [id, ...readPaletteHistory(key).filter((entry) => entry !== id)]
    window.localStorage.setItem(key, JSON.stringify(history.slice(0, historyLimit)))
  } catch {
    // History is optional.
  }
}
