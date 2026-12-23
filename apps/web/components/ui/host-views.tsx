"use client"

import * as React from "react"
import type {
  NoteRecord,
  FolderRecord,
  WorkspaceSummary,
  PublicUser,
} from "@/lib/types"
import type { DocumentCard } from "@backtick/ui/workspace"
import type { PersonPicker } from "../person-picker"

// Keep server actions, editor dependencies and extension slots out of the
// eager component registry. These are the real workspace-backed components.
export const ItemSharing: React.ComponentType<{
  id: string
  kind: "note" | "folder"
  replaceLegacy?: () => Promise<void>
}> = React.lazy(async () => ({
  default: (await import("../item-sharing")).ItemSharing,
}))

export const WorkspaceInviteRecipient: React.ComponentType<
  Omit<React.ComponentProps<typeof PersonPicker>, "searchUsers">
> = React.lazy(async () => ({
  default: (await import("../workspace-invite-recipient"))
    .WorkspaceInviteRecipient,
}))

export const NoteCard: React.ComponentType<
  Omit<React.ComponentProps<typeof DocumentCard>, "children" | "note"> & {
    note: NoteRecord
  }
> = React.lazy(async () => ({
  default: (await import("../folder-browser")).NoteCard,
}))

export const FolderBrowser: React.ComponentType<{
  workspace: WorkspaceSummary
  userId: string
  folders: FolderRecord[]
  notes: NoteRecord[]
  bookmarks: string[]
  folderId: string | null
  view: string
  tag?: string
}> = React.lazy(async () => ({
  default: (await import("../folder-browser")).FolderBrowser,
}))

export const WorkspaceSidebar: React.ComponentType<{
  id: string
  collapsed: boolean
  desktop: boolean
  user: PublicUser
  workspaces: WorkspaceSummary[]
  activeSlug: string
  folders: FolderRecord[]
  notes: NoteRecord[]
  unreadNotifications: number
  onNavigate?: () => void
}> = React.lazy(async () => ({
  default: (await import("../workspace-sidebar")).WorkspaceSidebar,
}))

export const MarkdownView: React.ComponentType<{
  content: string
  className?: string
  hideFrontmatter?: boolean
  headingAnchors?: boolean
  internalSource?: string
  shareContext?: string
}> = React.lazy(async () => ({
  default: (await import("../markdown-view")).MarkdownView,
}))

export const MarkdownField: React.ComponentType<
  Pick<
    React.ComponentProps<"textarea">,
    | "id"
    | "name"
    | "value"
    | "defaultValue"
    | "placeholder"
    | "className"
    | "rows"
    | "disabled"
    | "required"
    | "maxLength"
  > & { singleLine?: boolean; onValueChange?: (value: string) => void }
> = React.lazy(async () => ({
  default: (await import("../markdown-field")).MarkdownField,
}))

export const WorkspacePicker: React.ComponentType<{
  workspaces: WorkspaceSummary[]
  activeSlug: string
  compact?: boolean
  onNavigate?: () => void
}> = React.lazy(async () => ({
  default: (await import("../workspace-picker")).WorkspacePicker,
}))

export const NewWorkspaceDialog: React.ComponentType<{
  open: boolean
  onOpenChange: (open: boolean) => void
}> = React.lazy(async () => ({
  default: (await import("../new-workspace-dialog")).NewWorkspaceDialog,
}))

export const NewMenu: React.ComponentType<{
  className?: string
  size?: "sm" | "default"
}> = React.lazy(async () => ({
  default: (await import("../new-menu")).NewMenu,
}))

export const CommandPaletteButton: React.ComponentType<{
  className?: string
  compact?: boolean
}> = React.lazy(async () => ({
  default: (await import("../command-palette")).CommandPaletteButton,
}))

export const QuickNoteButton: React.ComponentType<{
  className?: string
  compact?: boolean
}> = React.lazy(async () => ({
  default: (await import("../quick-note-button")).QuickNoteButton,
}))

export const NoteFormatToolbar: React.ComponentType<{
  className?: string
  restoreFocus?: () => HTMLElement | true | null | undefined
}> = React.lazy(async () => ({
  default: (await import("../note-format-toolbar")).NoteFormatToolbar,
}))

export const NoteAuthorDialog: React.ComponentType<
  React.ComponentProps<typeof import("../note-author-dialogs").NoteAuthorDialog>
> = React.lazy(async () => ({
  default: (await import("../note-author-dialogs")).NoteAuthorDialog,
}))

export const NoteEditor: React.ComponentType<
  Pick<
    NoteRecord,
    | "shareSlug"
    | "shareView"
    | "readPermission"
    | "writePermission"
    | "commentsEnabled"
    | "published"
    | "publicationSlug"
    | "publicationDescription"
    | "publicationCover"
    | "publicationTopics"
    | "folderId"
  > &
    Partial<
      Pick<
        NoteRecord,
        | "publicationCommentsEnabled"
        | "publicationTitle"
        | "publicationIndexable"
        | "publicationShowAuthor"
        | "publicationShowTopics"
        | "publicationCommentAudience"
        | "gitSync"
      >
    > & {
      noteId: string
      initialTitle: string
      initialAutoTitle: boolean
      initialContent: string
      initialCustomCss?: string
      initialTags: string[]
      availableTags?: string[]
      initialRevision: number
      authorName?: string
      publicPath?: string | null
      shareContext?: string
      uploadOrigin?: string
      imageUploadLimitMb: number
      folders: FolderRecord[]
      quickNote?: boolean
      initialAuthorTab?: "share" | "publish"
      canManage: boolean
      people?: { id: string; name: string; email: string }[]
      workspace?: { slug: string; name: string }
      sharedAccessKey?: string
    }
> = React.lazy(async () => ({
  default: (await import("../note-editor")).NoteEditor,
}))
