"use client"

import {
  Bookmark01Icon,
  File01Icon,
  Folder01Icon,
  Globe02Icon,
  MoreHorizontalIcon,
  Tag01Icon,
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
import { folderChain, quickNotesView } from "@/lib/paths"
import { canManageNote, canWriteNote } from "@/lib/permissions"
import { publishFolder, unpublishFolder } from "@/lib/server/mutations"
import type { FolderRecord, NoteRecord, WorkspaceSummary } from "@/lib/types"
import { useWorkspaceNotePreferences } from "@/lib/use-workspace-note-preferences"
import { cn } from "@/lib/utils"
import { createFileActions, folderActions, noteActions } from "@/lib/workspace-menu-actions"
import {
  filterWorkspaceNotes,
  groupWorkspaceNotes,
  tagLabel,
  tagsForNotes,
  type TagKey,
  type TagMatch,
} from "@/lib/workspace-notes"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { WorkspaceNoteTagEditor, WorkspaceTagFilter } from "@/components/workspace-tag-controls"
import { WorkspaceViewOptions } from "@/components/workspace-view-options"

type FolderBrowserProps = {
  workspace: WorkspaceSummary
  userId: string
  folders: FolderRecord[]
  notes: NoteRecord[]
  bookmarks: string[]
  folderId: string | null
  view: string
  tag?: string
}

export const FolderBrowser = (props: FolderBrowserProps) => (
  <FolderBrowserContent
    key={JSON.stringify([props.workspace.id, props.folderId, props.view, props.tag])}
    {...props}
  />
)

const FolderBrowserContent = ({
  workspace,
  userId,
  folders,
  notes,
  bookmarks,
  folderId,
  view,
  tag,
}: FolderBrowserProps) => {
  const [publishTarget, setPublishTarget] = React.useState<FolderRecord | null>(null)
  const [tagTarget, setTagTarget] = React.useState<NoteRecord | null>(null)
  const [selectedTags, setSelectedTags] = React.useState<TagKey[]>([])
  const [tagMatch, setTagMatch] = React.useState<TagMatch>("or")
  const [preferences, updatePreferences] = useWorkspaceNotePreferences(userId)
  const chain = folderChain(
    folders.filter((folder) => !folder.deletedAt),
    folderId
  )
  const inQuickNotes = view === quickNotesView
  const inTrash = view === "trash"
  const title = inTrash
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
  if (inTrash) {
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
    shownNotes = notes.filter((note) => !note.deletedAt && note.quick)
  } else {
    shownFolders = folders.filter((folder) => !folder.deletedAt && folder.parentId === folderId)
    shownNotes = notes.filter(
      (note) => !note.deletedAt && !note.quick && note.folderId === folderId
    )
  }

  const groupPreferences = inTrash ? { ...preferences, grouping: "none" as const } : preferences
  const matchingNotes = filterWorkspaceNotes(shownNotes, selectedTags, tagMatch)
  const groups = groupWorkspaceNotes(matchingNotes, groupPreferences)
  const filterTags = tagsForNotes(shownNotes, selectedTags)
  const isList = preferences.layout === "list"
  const savedBookmarks = new Set(bookmarks)
  const activeNotes = notes.filter((note) => !note.deletedAt)

  const hrefFor = (id: string) => {
    const path = folderChain(
      folders.filter((folder) => !folder.deletedAt),
      id
    )
    return `/w/${workspace.slug}/folder/${path.map((folder) => folder.id).join("/")}`
  }
  const inFiles = view === "files" || view === ""
  const countsByFolder = new Map<string, number>()
  for (const note of activeNotes) {
    if (note.folderId)
      countsByFolder.set(note.folderId, (countsByFolder.get(note.folderId) ?? 0) + 1)
  }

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
          {inQuickNotes ? <QuickNoteButton className="rounded-full px-3" /> : null}
        </header>
        {!inTrash ? (
          <div className="@container/toolbar mb-6 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
            <WorkspaceTagFilter
              tags={filterTags}
              selected={selectedTags}
              match={tagMatch}
              onSelected={setSelectedTags}
              onMatch={setTagMatch}
            />
            <div className="ms-auto flex max-w-full flex-wrap items-center justify-end gap-1.5 sm:gap-2">
              <WorkspaceViewOptions preferences={preferences} onChange={updatePreferences} />
              {inFiles ? <NewMenu size="default" className="px-3" /> : null}
            </div>
          </div>
        ) : null}
        <div className="@container/browser flex flex-col gap-6 @xl:gap-8">
          {shownFolders.length ? (
            <section className="grid gap-3">
              <SectionHeading
                icon={Folder01Icon}
                label={inTrash ? "Deleted folders" : "Folders"}
                count={shownFolders.length}
              />
              <div
                className={cn(
                  "grid min-w-0 gap-2.5",
                  !isList && "grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))]"
                )}
              >
                {shownFolders.map((folder) => {
                  const count = countsByFolder.get(folder.id) ?? 0
                  const site = folder.publishedAt && folder.siteSlug
                  return (
                    <FolderCard
                      key={folder.id}
                      href={folder.deletedAt ? undefined : hrefFor(folder.id)}
                      title={folder.name}
                      meta={site ? `/p/${site}` : `${count} ${count === 1 ? "note" : "notes"}`}
                      metaIcon={site ? Globe02Icon : undefined}
                      menuActions={menuForFolder(folder)}
                    />
                  )
                })}
              </div>
            </section>
          ) : null}
          {groups.map((group) => (
            <section
              key={group.key}
              aria-label={group.key === "all" && !inTrash ? "Notes" : undefined}
              className="grid min-w-0 gap-3"
            >
              {group.key !== "all" || inTrash ? (
                <SectionHeading
                  icon={inTrash ? File01Icon : Tag01Icon}
                  label={inTrash ? "Deleted notes" : tagLabel(group.tag)}
                  count={group.notes.length}
                />
              ) : null}
              <div
                data-slot={isList ? "workspace-note-list" : "workspace-note-grid"}
                className={cn(
                  "grid min-w-0 gap-2.5",
                  !isList && "@lg/browser:grid-cols-2 @3xl/browser:grid-cols-3"
                )}
              >
                {group.notes.map((note) => {
                  const href = note.deletedAt ? undefined : `/w/${workspace.slug}/note/${note.id}`
                  const bookmarked = savedBookmarks.has(note.id)
                  return (
                    <NoteCard
                      key={note.id}
                      note={note}
                      href={href}
                      bookmarked={bookmarked}
                      isList={isList}
                      showCreated={preferences.sortBy === "created"}
                      menuActions={noteActions({
                        id: note.id,
                        href,
                        bookmarked,
                        canTrash: canManageNote({ id: userId }, note, workspace),
                        onEditTags: canWriteNote({ id: userId }, note, workspace)
                          ? () => setTagTarget(note)
                          : undefined,
                      })}
                    />
                  )
                })}
              </div>
            </section>
          ))}
          {!matchingNotes.length && (selectedTags.length > 0 || !shownFolders.length) ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-workspace-tile px-4 py-3 text-sm text-muted-foreground">
              <p>
                {selectedTags.length
                  ? "No notes match your tag filters."
                  : inQuickNotes
                    ? "No quick notes yet."
                    : "Nothing in here yet."}
              </p>
              {selectedTags.length ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedTags([])}
                >
                  Clear filters
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </ActionContextMenu>
      {tagTarget ? (
        <WorkspaceNoteTagEditor
          key={tagTarget.id}
          note={tagTarget}
          tags={tagsForNotes(activeNotes).flatMap(({ tag }) => (tag === null ? [] : [tag]))}
          onClose={() => setTagTarget(null)}
        />
      ) : null}
      <PublishFolderDialog
        key={publishTarget?.id ?? "closed"}
        folder={publishTarget}
        workspaceSlug={workspace.slug}
        notes={activeNotes}
        folders={folders}
        onClose={() => setPublishTarget(null)}
      />
    </div>
  )
}

const SectionHeading = ({
  icon,
  label,
  count,
}: {
  icon: typeof File01Icon
  label: string
  count: number
}) => (
  <h2 className="flex min-w-0 items-start gap-2 text-sm font-semibold tracking-tight">
    <HugeiconsIcon
      icon={icon}
      aria-hidden="true"
      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
    />
    <span className="wrap-anywhere">{label}</span>
    <span className="mt-px shrink-0 text-xs font-normal text-muted-foreground tabular-nums">
      {count}
    </span>
  </h2>
)

const CardMenu = ({ title, actions }: { title: string; actions: MenuAction[] }) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      render={
        <Button
          variant="ghost"
          size="icon-sm"
          className="relative z-10 rounded-full text-muted-foreground"
          aria-label={`Actions for ${title}`}
        />
      }
    >
      <HugeiconsIcon icon={MoreHorizontalIcon} />
    </DropdownMenuTrigger>
    <DropdownMenuContent className="min-w-44">
      <ActionMenuItems actions={actions} />
    </DropdownMenuContent>
  </DropdownMenu>
)

const FolderCard = ({
  href,
  title,
  meta,
  metaIcon,
  menuActions,
}: {
  href?: string
  title: string
  meta: string
  metaIcon?: typeof File01Icon
  menuActions: MenuAction[]
}) => (
  <ActionContextMenu
    trigger={
      <div className="relative flex min-h-16 min-w-0 items-center gap-3 rounded-xl bg-workspace-tile/75 px-3 py-2.5 transition-colors focus-within:bg-workspace-tile hover:bg-workspace-tile" />
    }
    actions={menuActions}
  >
    {href ? (
      <Link
        href={href}
        className="absolute inset-0 rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-2"
        aria-label={title}
      />
    ) : null}
    <span className="pointer-events-none relative flex size-9 shrink-0 items-center justify-center rounded-xl bg-workspace-paper text-workspace-accent">
      <HugeiconsIcon icon={Folder01Icon} aria-hidden="true" className="size-4" />
    </span>
    <div className="pointer-events-none relative min-w-0 flex-1">
      <p className="truncate text-sm font-semibold">{title}</p>
      <span className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
        {metaIcon ? (
          <HugeiconsIcon icon={metaIcon} aria-hidden="true" className="size-3 shrink-0" />
        ) : null}
        <span className="truncate">{meta}</span>
      </span>
    </div>
    <CardMenu title={title} actions={menuActions} />
  </ActionContextMenu>
)

const noteDate = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" })

const NoteCard = ({
  note,
  href,
  bookmarked,
  isList,
  showCreated,
  menuActions,
}: {
  note: NoteRecord
  href?: string
  bookmarked: boolean
  isList: boolean
  showCreated: boolean
  menuActions: MenuAction[]
}) => {
  const date = showCreated ? note.createdAt : note.updatedAt
  const tags = [...new Set(note.tags)]
  return (
    <ActionContextMenu
      trigger={
        <div
          className={cn(
            "relative flex min-w-0 rounded-xl border border-border/55 bg-workspace-tile/55 transition-colors focus-within:bg-workspace-tile hover:bg-workspace-tile",
            isList ? "items-center gap-3 px-3 py-2" : "min-h-36 flex-col gap-2.5 p-3.5"
          )}
        />
      }
      actions={menuActions}
    >
      {href ? (
        <Link
          href={href}
          className="absolute inset-0 rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-2"
          aria-label={note.title}
          title={note.title}
        />
      ) : null}
      <div
        className={cn("flex shrink-0 items-center justify-between", !isList && "-mt-0.5 -me-0.5")}
      >
        <span className="pointer-events-none relative flex size-8 items-center justify-center rounded-lg bg-workspace-paper text-muted-foreground">
          <HugeiconsIcon icon={File01Icon} aria-hidden="true" className="size-4" />
        </span>
        {!isList ? <CardMenu title={note.title} actions={menuActions} /> : null}
      </div>
      <div
        className={cn(
          "pointer-events-none relative flex min-w-0 flex-1 flex-col gap-2",
          isList &&
            "gap-1 @lg/browser:flex-row @lg/browser:items-center @lg/browser:justify-between @lg/browser:gap-3"
        )}
      >
        <div className="min-w-0 space-y-1.5">
          <p
            className={cn(
              "line-clamp-2 text-sm font-semibold wrap-anywhere",
              isList && "@lg/browser:line-clamp-1"
            )}
          >
            {note.title}
          </p>
          {tags.length ? (
            <div className="flex min-w-0 flex-wrap items-center gap-1">
              {tags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="max-w-[min(100%,8rem)] truncate rounded-full bg-workspace-chip px-2 py-0.5 text-[11px] font-medium"
                >
                  {tag}
                </span>
              ))}
              {tags.length > 3 ? (
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  +{tags.length - 3}
                  <span className="sr-only"> more tags</span>
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
        <div
          className={cn(
            "flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground",
            isList ? "@lg/browser:shrink-0" : "mt-auto pt-1.5"
          )}
        >
          <time dateTime={date}>
            <span className="sr-only">{showCreated ? "Created " : "Updated "}</span>
            {noteDate.format(new Date(date))}
          </time>
          {note.published ? (
            <span className="inline-flex items-center gap-1">
              <HugeiconsIcon icon={Globe02Icon} aria-hidden="true" className="size-3.5" />
              Published
            </span>
          ) : null}
          {bookmarked ? (
            <span>
              <HugeiconsIcon icon={Bookmark01Icon} aria-hidden="true" className="size-3.5" />
              <span className="sr-only">Bookmarked</span>
            </span>
          ) : null}
        </div>
      </div>
      {isList ? <CardMenu title={note.title} actions={menuActions} /> : null}
    </ActionContextMenu>
  )
}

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
  const indexPages = [
    { value: "", label: "Generated list" },
    ...notes.filter(inside).map(({ id, title }) => ({ value: id, label: title })),
  ]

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
          <Select<string>
            items={indexPages}
            value={indexNoteId}
            onValueChange={(value) => setIndexNoteId(value ?? "")}
          >
            <SelectTrigger id="site-index" className="w-full min-w-0">
              <SelectValue className="min-w-0">
                <span className="truncate">
                  {indexPages.find(({ value }) => value === indexNoteId)?.label ??
                    "Current index page"}
                </span>
              </SelectValue>
            </SelectTrigger>
            <SelectContent align="start" alignItemWithTrigger={false}>
              {indexPages.map(({ value, label }) => (
                <SelectItem key={value} value={value} className="[&>span:first-child]:min-w-0">
                  <span className="truncate">{label}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
