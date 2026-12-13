export type ShortcutBinding = {
  key?: string
  code?: string
  primary?: boolean
  shift?: boolean
  alt?: boolean
}

export type ActionCategory =
  | "File"
  | "Edit"
  | "View"
  | "Share"
  | "Workspace"
  | "Account"
  | "Help"

export type ActionContext = {
  workspaceSlug: string | null
  folderId: string | null
  folderName?: string
  noteId: string | null
  noteIsDraft?: boolean
  noteInTrash?: boolean
  canManageNote?: boolean
  role: "admin" | "member" | null
  ui: {
    commandPaletteOpen: boolean
    overlayOpen: boolean
    openCommandPalette: () => void
    closeCommandPalette: () => void
    openShortcuts: () => void
    openNewWorkspace: () => void
    prompt: (request: {
      title: string
      placeholder?: string
      initialValue?: string
      selectInitialValue?: boolean
    }) => Promise<string | null>
    confirm: (request: {
      title: string
      message: string
      confirmLabel: string
    }) => Promise<boolean>
    pickLocation: (request: {
      title?: string
      noteId?: string
      currentFolderId?: string | null
      currentQuick?: boolean
    }) => Promise<{ folderId: string | null; quick: boolean } | null>
    toast: (message: string) => void
    navigate: (href: string) => void
    refresh: () => void
  }
}

export type ActionSpec = {
  id: string
  name: string
  description?: string
  shortcut?: readonly ShortcutBinding[]
  category: ActionCategory
  palette?: boolean
  shortcutActive?: boolean
  enabled?: (ctx: ActionContext) => boolean
  run: (ctx: ActionContext, ...args: unknown[]) => unknown
}

export type Action = {
  (...args: unknown[]): unknown
  id: string
  name: string
  description?: string
  shortcut?: readonly ShortcutBinding[]
  category: ActionCategory
  palette?: boolean
  shortcutActive: boolean
  enabled: (context?: ActionContext) => boolean
}
