import {
  Bookmark01Icon,
  Copy01Icon,
  Delete02Icon,
  File01Icon,
  Folder01Icon,
  FolderMoveToIcon,
  FolderSyncIcon,
  GitPullRequestIcon,
  Settings01Icon,
  Tag01Icon,
} from "@hugeicons/core-free-icons"

import { linkActions, type MenuAction } from "@/components/action-context-menu"
import { actions } from "@/lib/actions"
import { openGitSyncUi } from "@/lib/git-sync-bridge"
import type { FolderGitSync, NoteGitSync } from "@/lib/git-sync-types"

export const createFileActions = (folderId?: string | null): MenuAction[] => [
  { label: "New note", icon: File01Icon, onSelect: () => void actions.file.newNote(folderId) },
  {
    label: "New folder",
    icon: Folder01Icon,
    onSelect: () => void actions.file.newFolder(folderId),
  },
]

export const folderActions = ({
  id,
  pins,
  name,
  href,
  onNavigate,
  leaveActiveView = false,
  publishing = [],
  github,
  gitSync,
}: {
  id: string
  pins: MenuAction[]
  name: string
  href?: string
  onNavigate?: () => void
  leaveActiveView?: boolean
  publishing?: MenuAction[]
  github: boolean
  gitSync?: FolderGitSync
}): MenuAction[] =>
  href
    ? [
        ...linkActions(href, onNavigate),
        ...createFileActions(id).map((action, index) => ({
          ...action,
          separatorBefore: index === 0,
        })),
        { label: "Rename", onSelect: () => void actions.file.renameFolder(id, name) },
        ...pins,
        ...publishing,
        ...(github ? [{
          label: gitSync ? "Git sync settings" : "Sync with repo",
          icon: gitSync ? Settings01Icon : FolderSyncIcon,
          separatorBefore: true,
          onSelect: () => openGitSyncUi({ type: "folder-settings", folderId: id }),
        }] : []),
        ...(github && gitSync && !gitSync.autoSync
          ? [
              {
                label: "Pull from GitHub",
                icon: GitPullRequestIcon,
                onSelect: () => openGitSyncUi({ type: "folder-pull", folderId: id }),
              },
              {
                label: "Push to GitHub",
                icon: FolderSyncIcon,
                onSelect: () => openGitSyncUi({ type: "folder-push", folderId: id }),
              },
            ]
          : []),
        {
          label: "Move to trash",
          icon: Delete02Icon,
          destructive: true,
          separatorBefore: true,
          onSelect: () => void actions.file.deleteFolder(id, leaveActiveView),
        },
      ]
    : [{ label: "Restore", onSelect: () => void actions.file.restoreFolder(id) }]

export const noteActions = ({
  id,
  pins,
  href,
  bookmarked,
  canTrash,
  onNavigate,
  onEditTags,
  github,
  gitSync,
}: {
  id: string
  pins: MenuAction[]
  href?: string
  bookmarked: boolean
  canTrash: boolean
  onNavigate?: () => void
  onEditTags?: () => void
  github: boolean
  gitSync?: NoteGitSync
}): MenuAction[] =>
  href
    ? [
        ...linkActions(href, onNavigate),
        {
          label: "Duplicate",
          icon: Copy01Icon,
          separatorBefore: true,
          onSelect: () => void actions.file.duplicate(id),
        },
        {
          label: bookmarked ? "Remove bookmark" : "Bookmark",
          icon: Bookmark01Icon,
          onSelect: () => void actions.file.bookmark(id),
        },
        ...pins,
        ...(onEditTags ? [{ label: "Edit tags", icon: Tag01Icon, onSelect: onEditTags }] : []),
        ...(github ? [{
          label: gitSync ? "Git sync settings" : "Sync with Git",
          icon: gitSync ? Settings01Icon : FolderSyncIcon,
          separatorBefore: true,
          onSelect: () =>
            openGitSyncUi({
              type: gitSync ? "note-settings" : "note-sync",
              noteId: id,
            }),
        }] : []),
        ...(github && gitSync && !gitSync.autoSync
          ? [
              {
                label: "Pull from GitHub",
                icon: GitPullRequestIcon,
                onSelect: () => openGitSyncUi({ type: "note-pull", noteId: id }),
              },
              {
                label: "Push to GitHub",
                icon: FolderSyncIcon,
                onSelect: () => openGitSyncUi({ type: "note-push", noteId: id }),
              },
            ]
          : []),
        ...(github && gitSync?.conflict
          ? [
              {
                label: "Resolve Git conflict",
                icon: Settings01Icon,
                onSelect: () => openGitSyncUi({ type: "note-conflict", noteId: id }),
              },
            ]
          : []),
        ...(canTrash
          ? [
              {
                label: "Move…",
                icon: FolderMoveToIcon,
                onSelect: () => void actions.file.move(id),
              },
              {
                label: "Move to trash",
                icon: Delete02Icon,
                destructive: true,
                separatorBefore: true,
                onSelect: () => void actions.file.delete(id),
              },
            ]
          : []),
      ]
    : [{ label: "Restore", onSelect: () => void actions.file.restore(id) }]
