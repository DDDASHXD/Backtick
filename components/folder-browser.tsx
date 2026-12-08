"use client"

import {
  File01Icon,
  Folder01Icon,
  Globe02Icon,
  MoreHorizontalIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import * as React from "react"
import { toast } from "sonner"

import {
  ActionContextMenu,
  ActionMenuItems,
  type MenuAction,
} from "@/components/action-context-menu"
import { FolderTrail } from "@/components/folder-trail"
import { formatWhen } from "@/lib/format"
import { folderChain, quickNotesView } from "@/lib/paths"
import { canManageNote } from "@/lib/permissions"
import { publishFolder, unpublishFolder } from "@/lib/server/mutations"
import type { FolderRecord, NoteRecord, WorkspaceSummary } from "@/lib/types"
import { cn } from "@/lib/utils"
import { createFileActions, folderActions, noteActions } from "@/lib/workspace-menu-actions"
import { NewMenu } from "@/components/new-menu"
import { QuickNoteButton } from "@/components/quick-note-button"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export const FolderBrowser = ({
  workspace,
  userId,
  folders,
  notes,
  bookmarks,
  folderId,
  view,
  tag,
}: {
  workspace: WorkspaceSummary
  userId: string
  folders: FolderRecord[]
  notes: NoteRecord[]
  bookmarks: string[]
  folderId: string | null
  view: string
  tag?: string
}) => {
  const [publishTarget, setPublishTarget] = React.useState<FolderRecord | null>(null)
  const chain = folderChain(
    folders.filter((folder) => !folder.deletedAt),
    folderId
  )
  const inQuickNotes = view === quickNotesView
  const title =
    view === "trash"
      ? "Trash"
      : view === "bookmarks"
        ? "Bookmarks"
        : view === "activity"
          ? "Activity"
          : view === "untagged"
            ? "Untagged"
            : view === "tag"
              ? tag || "Tag"
              : inQuickNotes
                ? "Quick notes"
                : (chain.at(-1)?.name ?? workspace.name)

  let shownFolders: FolderRecord[] = []
  let shownNotes: NoteRecord[] = []
  if (view === "trash") {
    shownFolders = folders.filter((folder) => folder.deletedAt)
    shownNotes = notes.filter((note) => note.deletedAt)
  } else if (view === "bookmarks") {
    shownNotes = notes.filter((note) => !note.deletedAt && bookmarks.includes(note.id))
  } else if (view === "activity") {
    shownNotes = notes
      .filter((note) => !note.deletedAt)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 20)
  } else if (view === "untagged") {
    shownNotes = notes.filter((note) => !note.deletedAt && note.tags.length === 0)
  } else if (view === "tag") {
    shownNotes = notes.filter((note) => !note.deletedAt && note.tags.includes(tag ?? ""))
  } else if (inQuickNotes) {
    shownNotes = notes
      .filter((note) => !note.deletedAt && note.quick)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  } else {
    shownFolders = folders.filter((folder) => !folder.deletedAt && folder.parentId === folderId)
    shownNotes = notes.filter((note) => !note.deletedAt && !note.quick && note.folderId === folderId)
  }

  const hrefFor = (id: string) => {
    const path = folderChain(
      folders.filter((folder) => !folder.deletedAt),
      id
    )
    return `/w/${workspace.slug}/folder/${path.map((folder) => folder.id).join("/")}`
  }
  const inFiles = view === "files" || view === ""
  const noteCount = (id: string) =>
    notes.filter((note) => !note.deletedAt && note.folderId === id).length

  const menuForFolder = (folder: FolderRecord) =>
    folderActions({
      id: folder.id,
      name: folder.name,
      href: folder.deletedAt ? undefined : hrefFor(folder.id),
      publishing: [
        { label: "Publish as site", icon: Globe02Icon, onSelect: () => setPublishTarget(folder) },
        ...(folder.publishedAt
          ? [
              {
                label: "Unpublish site",
                onSelect: () =>
                  void unpublishFolder(workspace.slug, folder.id).then((result) => {
                    if (!result.ok) toast(result.error)
                    else window.location.reload()
                  }),
              },
            ]
          : []),
      ],
    })
  const currentFolder = chain.at(-1)

  return (
    <div className="workspace-page @container">
      <ActionContextMenu
        trigger={<div className="workspace-page-inner min-h-full" />}
        actions={inFiles ? createFileActions(folderId) : []}
      >
        <header className="mb-7 flex flex-wrap items-end justify-between gap-3 @xl:mb-9">
          <div className="grid min-w-0 gap-2">
            <FolderTrail
              workspace={workspace}
              folders={folders}
              folderId={inFiles ? folderId : null}
              leaf={inFiles ? undefined : title}
            />
            <ActionContextMenu
              trigger={
                <h1
                  tabIndex={inFiles && currentFolder ? 0 : undefined}
                  className="workspace-title wrap-anywhere focus-visible:outline-ring"
                />
              }
              actions={inFiles && currentFolder ? menuForFolder(currentFolder) : []}
            >
              {title}
            </ActionContextMenu>
          </div>
          {inFiles ? <NewMenu className="rounded-full px-3" /> : null}
          {inQuickNotes ? <QuickNoteButton className="rounded-full px-3" /> : null}
        </header>
        {shownFolders.length === 0 && shownNotes.length === 0 ? (
          <p className="rounded-2xl bg-workspace-tile px-5 py-6 text-sm text-muted-foreground">
            {inQuickNotes ? "No quick notes yet." : "Nothing in here yet."}
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-border/70">
            {shownFolders.length > 0 ? (
              <WorkspaceSection label={view === "trash" ? "Deleted folders" : "Folders"} count={shownFolders.length}>
                {shownFolders.map((folder) => (
                  <ItemCard
                    key={folder.id}
                    kind="folder"
                    href={folder.deletedAt ? undefined : hrefFor(folder.id)}
                    icon={Folder01Icon}
                    title={folder.name}
                    meta={
                      folder.publishedAt && folder.siteSlug
                        ? `/p/${folder.siteSlug}`
                        : `${noteCount(folder.id)} ${noteCount(folder.id) === 1 ? "note" : "notes"}`
                    }
                    metaIcon={folder.publishedAt && folder.siteSlug ? Globe02Icon : undefined}
                    menuActions={menuForFolder(folder)}
                  />
                ))}
              </WorkspaceSection>
            ) : null}
            {shownNotes.length > 0 ? (
              <WorkspaceSection label={view === "trash" ? "Deleted notes" : "Notes"} count={shownNotes.length}>
                {shownNotes.map((note) => (
                  <ItemCard
                    key={note.id}
                    kind="note"
                    href={note.deletedAt ? undefined : `/w/${workspace.slug}/note/${note.id}`}
                    icon={File01Icon}
                    title={note.title}
                    meta={
                      note.published
                        ? `Published · ${formatWhen(note.updatedAt)}`
                        : formatWhen(note.updatedAt)
                    }
                    tags={note.tags}
                    menuActions={noteActions({
                      id: note.id,
                      href: note.deletedAt ? undefined : `/w/${workspace.slug}/note/${note.id}`,
                      bookmarked: bookmarks.includes(note.id),
                      canTrash: canManageNote({ id: userId }, note, workspace),
                    })}
                  />
                ))}
              </WorkspaceSection>
            ) : null}
          </div>
        )}
      </ActionContextMenu>
      <PublishFolderDialog
        key={publishTarget?.id ?? "closed"}
        folder={publishTarget}
        workspaceSlug={workspace.slug}
        notes={notes.filter((note) => !note.deletedAt)}
        folders={folders}
        onClose={() => setPublishTarget(null)}
      />
    </div>
  )
}

const WorkspaceSection = ({
  label,
  count,
  children,
}: {
  label: string
  count: number
  children: React.ReactNode
}) => (
  <section className="grid min-w-0 gap-3 py-5 first:pt-0 @xl:grid-cols-[8rem_minmax(0,1fr)] @xl:gap-6 @xl:py-7 @4xl:grid-cols-[11rem_minmax(0,1fr)]">
    <div className="flex min-w-0 items-baseline gap-2 @xl:block @xl:pt-2">
      <h2 className="wrap-anywhere text-base font-semibold tracking-tight">{label}</h2>
      <p className="shrink-0 text-xs tabular-nums text-muted-foreground @xl:mt-1">
        {count} {count === 1 ? "item" : "items"}
      </p>
    </div>
    <div className="grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-2.5">
      {children}
    </div>
  </section>
)

const MenuButton = () => (
  <DropdownMenuTrigger
    render={<Button variant="ghost" size="icon-sm" className="relative z-10 rounded-full text-muted-foreground" aria-label="Actions" />}
  >
    <HugeiconsIcon icon={MoreHorizontalIcon} />
  </DropdownMenuTrigger>
)

const ItemCard = ({
  kind,
  href,
  icon,
  title,
  meta,
  metaIcon,
  tags = [],
  menuActions,
}: {
  kind: "folder" | "note"
  href?: string
  icon: typeof File01Icon
  title: string
  meta: string
  metaIcon?: typeof File01Icon
  tags?: string[]
  menuActions: MenuAction[]
}) => (
  <ActionContextMenu
    trigger={
      <div className={cn(
        "relative flex min-h-16 min-w-0 items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-workspace-tile focus-within:bg-workspace-tile",
        kind === "folder" ? "bg-workspace-tile/75" : "bg-workspace-tile/45"
      )} />
    }
    actions={menuActions}
  >
    {href ? <Link href={href} className="absolute inset-0 rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-2" aria-label={title} /> : null}
    <span className={cn(
      "pointer-events-none relative flex size-9 shrink-0 items-center justify-center rounded-xl bg-workspace-paper",
      kind === "folder" ? "text-workspace-accent" : "text-muted-foreground"
    )}>
      <HugeiconsIcon icon={icon} aria-hidden="true" className="size-4" />
    </span>
    <div className="pointer-events-none relative min-w-0 flex-1">
      <p className="truncate text-sm font-semibold">{title}</p>
      <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <span className="flex max-w-full items-center gap-1">
          {metaIcon ? <HugeiconsIcon icon={metaIcon} aria-hidden="true" className="size-3 shrink-0" /> : null}
          <span className="truncate">{meta}</span>
        </span>
        {tags.slice(0, 2).map((tag) => (
          <span key={tag} className="max-w-[min(100%,8rem)] truncate rounded-full bg-workspace-chip px-2 py-0.5 text-[11px] font-medium text-foreground">
            {tag}
          </span>
        ))}
        {tags.length > 2 ? <span className="text-[11px] tabular-nums">+{tags.length - 2}</span> : null}
      </div>
    </div>
    <DropdownMenu>
      <MenuButton />
      <DropdownMenuContent className="min-w-44">
        <ActionMenuItems actions={menuActions} />
      </DropdownMenuContent>
    </DropdownMenu>
  </ActionContextMenu>
)

const PublishFolderDialog = ({
  folder,
  workspaceSlug,
  notes,
  folders,
  onClose,
}: {
  folder: FolderRecord | null
  workspaceSlug: string
  notes: NoteRecord[]
  folders: FolderRecord[]
  onClose: () => void
}) => {
  const [slug, setSlug] = React.useState(folder?.siteSlug ?? folder?.slug ?? "")
  const [indexNoteId, setIndexNoteId] = React.useState(folder?.siteIndexNoteId ?? "")
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)

  const inside = (note: NoteRecord) => {
    if (!folder) return false
    if (note.folderId === folder.id) return true
    const chain = folderChain(folders, note.folderId)
    return chain.some((item) => item.id === folder.id)
  }

  return (
    <Dialog open={Boolean(folder)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="settings-fields">
        <DialogHeader>
          <DialogTitle>Publish folder as a site</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <Label htmlFor="site-slug">Site address</Label>
          <Input id="site-slug" value={slug} onChange={(event) => setSlug(event.target.value)} />
          <Label htmlFor="site-index">Index page</Label>
          <select
            id="site-index"
            data-slot="native-select"
            className="rounded-lg border px-2.5 text-sm"
            value={indexNoteId}
            onChange={(event) => setIndexNoteId(event.target.value)}
          >
            <option value="">Generated list</option>
            {notes.filter(inside).map((note) => (
              <option key={note.id} value={note.id}>
                {note.title}
              </option>
            ))}
          </select>
          <p className="text-sm text-muted-foreground">
            Published notes in this folder become pages. Other notes stay private.
          </p>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button
            disabled={pending || !folder}
            onClick={() => {
              if (!folder) return
              setPending(true)
              void publishFolder(workspaceSlug, folder.id, slug, indexNoteId || null).then(
                (result) => {
                  setPending(false)
                  if (!result.ok) {
                    setError(result.error)
                    return
                  }
                  window.location.reload()
                }
              )
            }}
          >
            Publish site
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
