"use client"

import { defineAction } from "@/lib/actions/registry"
import type { ActionContext, ShortcutBinding } from "@/lib/actions/types"
import { copyText } from "@/lib/clipboard"
import { getEditorBridge, getNoteUi } from "@/lib/editor-bridge"
import { quickNotesView } from "@/lib/paths"
import { isEditingView, type ViewMode } from "@/lib/view-mode"
import { editingTimeMarkdown } from "@/lib/markdown-time"
import {
  createFolder,
  createNote,
  deleteFolder,
  deleteNote,
  duplicateNote,
  moveNote,
  renameFolder,
  restoreFolder,
  restoreNote,
  signOut,
  startQuickNote,
  toggleBookmark,
} from "@/lib/server/mutations"

const editorReady = (ctx: ActionContext) =>
  Boolean(getEditorBridge(ctx.noteId)) && isEditingView(getNoteUi(ctx.noteId)?.viewMode)

const withEditor =
  (run: (bridge: NonNullable<ReturnType<typeof getEditorBridge>>) => void) =>
  (ctx: ActionContext) => {
    const bridge = getEditorBridge(ctx.noteId)
    if (!bridge) return
    run(bridge)
    bridge.focus()
  }

export const newNote = defineAction({
  id: "file.newNote",
  name: "New note",
  description: "create file document markdown",
  category: "File",
  shortcut: [{ key: "n", primary: true, alt: true }],
  enabled: (ctx) => Boolean(ctx.workspaceSlug),
  run: async (ctx, folderId: unknown, tag: unknown) => {
    if (!ctx.workspaceSlug) return
    const target = typeof folderId === "string" || folderId === null ? folderId : ctx.folderId
    const result = await createNote(ctx.workspaceSlug, target, typeof tag === "string" ? tag : null)
    if (!result.ok) {
      ctx.ui.toast(result.error)
      return
    }
    ctx.ui.navigate(`/w/${ctx.workspaceSlug}/note/${result.id}`)
  },
})

export const newQuickNote = defineAction({
  id: "file.newQuickNote",
  name: "New quick note",
  description: "capture a note outside folders",
  category: "File",
  enabled: (ctx) => Boolean(ctx.workspaceSlug),
  run: async (ctx) => {
    if (!ctx.workspaceSlug) return
    try {
      const result = await startQuickNote(ctx.workspaceSlug)
      if (!result.ok) {
        ctx.ui.toast(result.error)
        return
      }
      ctx.ui.navigate(`/w/${ctx.workspaceSlug}/note/${result.id}?draft=quick`)
    } catch {
      ctx.ui.toast("Could not create a quick note. Try again.")
    }
  },
})

export const newFolder = defineAction({
  id: "file.newFolder",
  name: "New folder",
  description: "create directory",
  category: "File",
  shortcut: [{ key: "n", primary: true, shift: true, alt: true }],
  enabled: (ctx) => Boolean(ctx.workspaceSlug),
  run: async (ctx, folderId: unknown) => {
    if (!ctx.workspaceSlug) return
    const target = typeof folderId === "string" || folderId === null ? folderId : ctx.folderId
    const { openGitSyncUi } = await import("@/lib/git-sync-bridge")
    if (openGitSyncUi({ type: "new-folder", parentId: target ?? null })) return
    const name = await ctx.ui.prompt({
      title: "New folder",
      placeholder: "Folder name",
      initialValue: "Untitled folder",
      selectInitialValue: true,
    })
    if (!name) return
    const result = await createFolder(ctx.workspaceSlug, target, name)
    if (!result.ok) ctx.ui.toast(result.error)
    else ctx.ui.refresh()
  },
})

export const renameFolderAction = defineAction({
  id: "file.renameFolder",
  name: "Rename folder",
  category: "File",
  enabled: (ctx) => Boolean(ctx.workspaceSlug && ctx.folderId && ctx.folderName !== undefined),
  run: async (ctx, folderId: unknown, current: unknown) => {
    const id = typeof folderId === "string" ? folderId : ctx.folderId
    if (!ctx.workspaceSlug || !id) return
    const name = await ctx.ui.prompt({
      title: "Rename folder",
      initialValue: typeof current === "string" ? current : (ctx.folderName ?? ""),
    })
    if (!name) return
    const result = await renameFolder(ctx.workspaceSlug, id, name)
    if (!result.ok) ctx.ui.toast(result.error)
    else ctx.ui.refresh()
  },
})

export const deleteFolderAction = defineAction({
  id: "file.deleteFolder",
  name: "Move folder to trash",
  category: "File",
  enabled: (ctx) => Boolean(ctx.workspaceSlug && ctx.folderId && ctx.folderName !== undefined),
  run: async (ctx, folderId: unknown, leaveActiveView: unknown) => {
    const id = typeof folderId === "string" ? folderId : ctx.folderId
    if (!ctx.workspaceSlug || !id) return
    const yes = await ctx.ui.confirm({
      title: "Move folder to trash",
      message: "Notes and folders inside it move to the trash as well.",
      confirmLabel: "Move to trash",
    })
    if (!yes) return
    const result = await deleteFolder(ctx.workspaceSlug, id)
    if (!result.ok) ctx.ui.toast(result.error)
    else {
      if (ctx.folderId === id || leaveActiveView === true)
        ctx.ui.navigate(`/w/${ctx.workspaceSlug}`)
      else ctx.ui.refresh()
    }
  },
})

export const restoreFolderAction = defineAction({
  id: "file.restoreFolder",
  name: "Restore folder",
  category: "File",
  palette: false,
  run: async (ctx, folderId: unknown) => {
    if (!ctx.workspaceSlug || typeof folderId !== "string") return
    const result = await restoreFolder(ctx.workspaceSlug, folderId)
    if (!result.ok) ctx.ui.toast(result.error)
    else ctx.ui.refresh()
  },
})

export const duplicate = defineAction({
  id: "file.duplicate",
  name: "Duplicate note",
  category: "File",
  enabled: (ctx) => Boolean(ctx.noteId && ctx.workspaceSlug && !ctx.noteInTrash && !ctx.noteIsDraft),
  run: async (ctx, noteId: unknown) => {
    const id = typeof noteId === "string" ? noteId : ctx.noteId
    if (!ctx.workspaceSlug || !id) return
    await getNoteUi(id)?.flush()
    const result = await duplicateNote(ctx.workspaceSlug, id)
    if (!result.ok) ctx.ui.toast(result.error)
    else ctx.ui.navigate(`/w/${ctx.workspaceSlug}/note/${result.id}`)
  },
})

export const moveNoteAction = defineAction({
  id: "file.move",
  name: "Move note",
  description: "relocate folder quick notes workspace",
  category: "File",
  enabled: (ctx) =>
    Boolean(ctx.noteId && ctx.workspaceSlug && !ctx.noteInTrash && !ctx.noteIsDraft && ctx.canManageNote),
  run: async (ctx, noteId: unknown) => {
    const id = typeof noteId === "string" ? noteId : ctx.noteId
    if (!ctx.workspaceSlug || !id) return
    const destination = await ctx.ui.pickLocation({
      title: "Move note",
      noteId: id,
    })
    if (!destination) return
    await getNoteUi(id)?.flush()
    const result = await moveNote(ctx.workspaceSlug, id, destination)
    if (!result.ok) ctx.ui.toast(result.error)
    else {
      ctx.ui.toast("Note moved.")
      ctx.ui.refresh()
    }
  },
})

export const removeNote = defineAction({
  id: "file.delete",
  name: "Move note to trash",
  category: "File",
  enabled: (ctx) =>
    Boolean(ctx.noteId && ctx.workspaceSlug && !ctx.noteInTrash && ctx.canManageNote),
  run: async (ctx, noteId: unknown) => {
    const id = typeof noteId === "string" ? noteId : ctx.noteId
    if (!ctx.workspaceSlug || !id) return
    const yes = await ctx.ui.confirm({
      title: "Move note to trash",
      message: "You can restore it from the trash.",
      confirmLabel: "Move to trash",
    })
    if (!yes) return
    const result = await deleteNote(ctx.workspaceSlug, id)
    if (!result.ok) ctx.ui.toast(result.error)
    else if (ctx.noteId === id) ctx.ui.navigate(`/w/${ctx.workspaceSlug}`)
    else ctx.ui.refresh()
  },
})

export const restoreNoteAction = defineAction({
  id: "file.restore",
  name: "Restore note",
  category: "File",
  palette: false,
  run: async (ctx, noteId: unknown) => {
    if (!ctx.workspaceSlug || typeof noteId !== "string") return
    const result = await restoreNote(ctx.workspaceSlug, noteId)
    if (!result.ok) ctx.ui.toast(result.error)
    else ctx.ui.refresh()
  },
})

export const bookmark = defineAction({
  id: "file.bookmark",
  name: "Toggle bookmark",
  description: "save star favorite note",
  category: "File",
  enabled: (ctx) => Boolean(ctx.noteId && ctx.workspaceSlug && !ctx.noteInTrash && !ctx.noteIsDraft),
  run: async (ctx, noteId: unknown) => {
    const id = typeof noteId === "string" ? noteId : ctx.noteId
    if (!id) return
    const result = await toggleBookmark(id)
    if (!result.ok) ctx.ui.toast(result.error)
    else {
      ctx.ui.toast(result.bookmarked ? "Note bookmarked." : "Bookmark removed.")
      ctx.ui.refresh()
    }
  },
})

export const saveNote = defineAction({
  id: "file.save",
  name: "Save note",
  category: "File",
  shortcut: [{ key: "s", primary: true }],
  shortcutActive: false,
  enabled: (ctx) => Boolean(getNoteUi(ctx.noteId)),
  run: (ctx) => getNoteUi(ctx.noteId)?.flush(),
})

const format = (
  id: string,
  name: string,
  shortcut: ShortcutBinding | undefined,
  run: (ctx: ActionContext) => void,
  description?: string
) =>
  defineAction({
    id,
    name,
    description,
    category: "Edit",
    shortcut: shortcut ? [shortcut] : undefined,
    shortcutActive: false,
    enabled: editorReady,
    run,
  })

export const undoAction = format(
  "edit.undo",
  "Undo",
  { key: "z", primary: true },
  withEditor((bridge) => bridge.undo())
)
export const redoAction = format(
  "edit.redo",
  "Redo",
  { key: "z", primary: true, shift: true },
  withEditor((bridge) => bridge.redo())
)
export const bold = format(
  "edit.bold",
  "Bold",
  { key: "b", primary: true },
  withEditor((bridge) => bridge.wrap("**"))
)
export const italic = format(
  "edit.italic",
  "Italic",
  { key: "i", primary: true },
  withEditor((bridge) => bridge.wrap("*"))
)
export const strike = format(
  "edit.strike",
  "Strikethrough",
  { key: "x", primary: true, shift: true },
  withEditor((bridge) => bridge.wrap("~~"))
)
export const highlight = format(
  "edit.highlight",
  "Highlight",
  undefined,
  withEditor((bridge) => bridge.wrap("==")),
  "mark emphasized text"
)
export const insertTime = format(
  "edit.insertTime",
  "Insert editing time",
  undefined,
  withEditor((bridge) => bridge.insert(`${editingTimeMarkdown()}\n`)),
  "timestamp quote time"
)
export const heading = format(
  "edit.heading",
  "Heading",
  undefined,
  withEditor((bridge) => bridge.prefixLines("## ")),
  "format selected lines as a heading"
)
export const code = format(
  "edit.code",
  "Inline code",
  { key: "e", primary: true },
  withEditor((bridge) => bridge.wrap("`"))
)
export const codeBlock = format(
  "edit.codeBlock",
  "Code block",
  undefined,
  withEditor((bridge) => bridge.wrap("```\n", "\n```"))
)
export const bulletList = format(
  "edit.bulletList",
  "Bulleted list",
  undefined,
  withEditor((bridge) => bridge.prefixLines("- "))
)
export const orderedList = format(
  "edit.orderedList",
  "Numbered list",
  undefined,
  withEditor((bridge) => bridge.prefixLines("1. "))
)
export const alphabeticalList = format(
  "edit.alphabeticalList",
  "Alphabetical list",
  undefined,
  withEditor((bridge) => bridge.prefixLines("a. ")),
  "abc letter ordered"
)
export const taskList = format(
  "edit.taskList",
  "Task list",
  undefined,
  withEditor((bridge) => bridge.prefixLines("- [ ] ")),
  "checklist checkbox todo"
)
export const link = format(
  "edit.link",
  "Link",
  { key: "k", primary: true, shift: true },
  withEditor((bridge) => bridge.wrap("[", "](url)"))
)
export const image = format(
  "edit.image",
  "Image",
  undefined,
  (ctx) => getEditorBridge(ctx.noteId)?.openImage(),
  "insert upload picture"
)
export const table = format(
  "edit.table",
  "Table",
  undefined,
  withEditor((bridge) => bridge.insert("\n| Column | Column |\n| --- | --- |\n|  |  |\n"))
)
export const separator = format(
  "edit.separator",
  "Separator",
  undefined,
  withEditor((bridge) => bridge.insert("\n\n---\n\n"))
)
export const comment = format(
  "edit.comment",
  "Comment",
  undefined,
  withEditor((bridge) => bridge.insert("<!-- comment -->"))
)

const modeAction = (id: string, name: string, mode: ViewMode, key?: string) =>
  defineAction({
    id,
    name,
    category: "View",
    shortcut: key ? [{ key, primary: true, alt: true }] : undefined,
    enabled: (ctx) => Boolean(getNoteUi(ctx.noteId)),
    run: (ctx) => getNoteUi(ctx.noteId)?.setViewMode(mode),
  })

export const splitView = modeAction("view.split", "Split view", "split", "1")
export const editorView = modeAction("view.editor", "Editor only", "editor", "2")
export const previewView = modeAction("view.preview", "Preview only", "preview", "3")
export const bookView = modeAction("view.book", "Book mode", "book", "4")
export const slideView = modeAction("view.slide", "Slide mode", "slide", "5")

export const commandPalette = defineAction({
  id: "view.commandPalette",
  name: "Command palette",
  description: "commands search",
  category: "View",
  palette: false,
  shortcut: [
    { key: "p", primary: true },
    { key: "p", primary: true, shift: true },
  ],
  run: (ctx) => {
    if (ctx.ui.commandPaletteOpen) ctx.ui.closeCommandPalette()
    else ctx.ui.openCommandPalette()
  },
})

export const shortcuts = defineAction({
  id: "help.shortcuts",
  name: "Keyboard shortcuts",
  category: "Help",
  shortcut: [{ key: "/", primary: true }],
  run: (ctx) => ctx.ui.openShortcuts(),
})

export const openShare = defineAction({
  id: "share.open",
  name: "Share",
  description: "link permissions",
  category: "Share",
  enabled: (ctx) => Boolean(getNoteUi(ctx.noteId)?.openShare),
  run: (ctx) => getNoteUi(ctx.noteId)?.openShare?.(),
})

export const copyShareLink = defineAction({
  id: "share.copyLink",
  name: "Copy share link",
  category: "Share",
  enabled: (ctx) => Boolean(getNoteUi(ctx.noteId)?.sharePath),
  run: async (ctx) => {
    const path = getNoteUi(ctx.noteId)?.sharePath
    if (!path) {
      ctx.ui.toast("Enable a share link first.")
      return
    }
    const copied = await copyText(`${window.location.origin}${path}`)
    ctx.ui.toast(copied ? "Share link copied." : "Could not copy the share link.")
  },
})

export const openPublish = defineAction({
  id: "publish.open",
  name: "Publish",
  description: "public page site",
  category: "Share",
  enabled: (ctx) => Boolean(getNoteUi(ctx.noteId)?.openPublish),
  run: (ctx) => getNoteUi(ctx.noteId)?.openPublish?.(),
})

export const newWorkspace = defineAction({
  id: "workspace.create",
  name: "New workspace",
  category: "Workspace",
  enabled: (ctx) => Boolean(ctx.role),
  run: (ctx) => ctx.ui.openNewWorkspace(),
})

export const openWorkspaceItem = defineAction({
  id: "workspace.openItem",
  name: "Open workspace item",
  category: "Workspace",
  palette: false,
  enabled: (ctx) => Boolean(ctx.workspaceSlug),
  run: (ctx, href) => {
    if (ctx.workspaceSlug && typeof href === "string" && href.startsWith("/w/")) {
      ctx.ui.navigate(href)
    }
  },
})

const libraryAction = (view: string, name: string, description?: string) =>
  defineAction({
    id: `workspace.${view}`,
    name,
    description,
    category: "Workspace",
    enabled: (ctx) => Boolean(ctx.workspaceSlug),
    run: (ctx) => {
      if (ctx.workspaceSlug) ctx.ui.navigate(`/w/${ctx.workspaceSlug}?view=${view}`)
    },
  })

export const openQuickNotes = libraryAction(quickNotesView, "Open quick notes")
export const openBookmarks = libraryAction("bookmarks", "Open bookmarks", "saved starred notes")
export const openActivity = libraryAction("activity", "Open activity", "recently edited notes")
export const openTrash = libraryAction("trash", "Open trash", "deleted notes and folders")

export const members = defineAction({
  id: "workspace.members",
  name: "Workspace members",
  category: "Workspace",
  enabled: (ctx) => Boolean(ctx.workspaceSlug),
  run: (ctx) => {
    if (ctx.workspaceSlug) ctx.ui.navigate(`/w/${ctx.workspaceSlug}/settings/members`)
  },
})

export const workspaceSettings = defineAction({
  id: "workspace.settings",
  name: "Workspace settings",
  category: "Workspace",
  enabled: (ctx) => Boolean(ctx.workspaceSlug),
  run: (ctx) => {
    if (ctx.workspaceSlug) ctx.ui.navigate(`/w/${ctx.workspaceSlug}/settings`)
  },
})

export const account = defineAction({
  id: "account.settings",
  name: "Account settings",
  category: "Account",
  enabled: (ctx) => Boolean(ctx.role),
  run: (ctx) => ctx.ui.navigate("/settings/account"),
})

export const openNotifications = defineAction({
  id: "account.notifications",
  name: "Open notifications",
  description: "inbox invitations unread",
  category: "Account",
  enabled: (ctx) => Boolean(ctx.role),
  run: (ctx) => ctx.ui.navigate("/notifications"),
})

export const admin = defineAction({
  id: "account.admin",
  name: "Admin",
  category: "Account",
  enabled: (ctx) => ctx.role === "admin",
  run: (ctx) => ctx.ui.navigate("/admin"),
})

export const signOutAction = defineAction({
  id: "account.signOut",
  name: "Sign out",
  category: "Account",
  enabled: (ctx) => Boolean(ctx.role),
  run: () => signOut(),
})
