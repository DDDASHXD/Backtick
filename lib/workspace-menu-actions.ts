import {
  Bookmark01Icon,
  Copy01Icon,
  Delete02Icon,
  File01Icon,
  Folder01Icon,
  FolderMoveToIcon,
  Tag01Icon,
} from "@hugeicons/core-free-icons"

import { linkActions, type MenuAction } from "@/components/action-context-menu"
import { actions } from "@/lib/actions"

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
  name,
  href,
  onNavigate,
  leaveActiveView = false,
  publishing = [],
}: {
  id: string
  name: string
  href?: string
  onNavigate?: () => void
  leaveActiveView?: boolean
  publishing?: MenuAction[]
}): MenuAction[] =>
  href
    ? [
        ...linkActions(href, onNavigate),
        ...createFileActions(id).map((action, index) => ({
          ...action,
          separatorBefore: index === 0,
        })),
        { label: "Rename", onSelect: () => void actions.file.renameFolder(id, name) },
        ...publishing,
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
  href,
  bookmarked,
  canTrash,
  onNavigate,
  onEditTags,
}: {
  id: string
  href?: string
  bookmarked: boolean
  canTrash: boolean
  onNavigate?: () => void
  onEditTags?: () => void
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
        ...(onEditTags ? [{ label: "Edit tags", icon: Tag01Icon, onSelect: onEditTags }] : []),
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
