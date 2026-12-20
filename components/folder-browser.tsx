"use client"

import { FolderSharing } from "./item-sharing"
import { ExtensionSlot } from "./extension-slots"
import { PinList, SortablePin, usePins } from "@/components/workspace-pins"
import { useExperimentals } from "@/components/experimentals"
import {
  Share01Icon,
  Bookmark01Icon,
  File01Icon,
  Folder01Icon,
  Globe02Icon,
  MoreHorizontalIcon,
  PinIcon,
  PlusSignIcon,
  Tag01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import * as React from "react"
import { WorkspaceBanner } from "@/components/workspace-banner"

import {
  ActionContextMenu,
  ActionMenuItems,
  linkActions,
  type MenuAction,
} from "@/components/action-context-menu"
import { FolderSiteDialog } from "@/components/folder-site-dialog"
import { FolderTrail } from "@/components/folder-trail"
import { folderChain, quickNotesView, sharedItemPath } from "@/lib/paths"
import { SharedCreate } from "@/components/shared-controls"
import { canManageNote, canWriteNote } from "@/lib/permissions"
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
import { actions } from "@/lib/actions"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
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
  shared?: {
    accessKey: string
    rootListing?: boolean
    listedNoteIds?: string[]
    canCreate?: boolean
    emptyLabel?: string
  }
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
  shared,
}: FolderBrowserProps) => {
  const { github, workspaceBanner } = useExperimentals()
  const [siteTargetId, setSiteTargetId] = React.useState<string | null>(null)
  const [tagTarget, setTagTarget] = React.useState<NoteRecord | null>(null)
  const [selectedTags, setSelectedTags] = React.useState<TagKey[]>([])
  const [tagMatch, setTagMatch] = React.useState<TagMatch>("or")
  const [preferences, updatePreferences] = useWorkspaceNotePreferences(userId)
  const [shareTarget,setShareTarget]=React.useState<FolderRecord|null>(null)
  const canManageSites = workspace.role === "owner" || workspace.role === "admin"
  const siteTarget = canManageSites
    ? folders.find((folder) => folder.id === siteTargetId && !folder.deletedAt)
    : undefined
  const chain = folderChain(
    folders.filter((folder) => !folder.deletedAt),
    folderId
  )
  const currentFolder = chain.at(-1)
  React.useEffect(() => {
    if (!github || shared || !currentFolder?.gitSync?.autoSync) return
    let cancelled = false
    void import("@/lib/server/git-sync-actions").then(({ runFolderGitPull }) =>
      runFolderGitPull(workspace.slug, currentFolder.id).then((result) => {
        if (cancelled || result.ok) return
        // Soft failure; manual pull remains available from the menu.
      }),
    )
    return () => {
      cancelled = true
    }
  }, [github, shared, currentFolder?.id, currentFolder?.gitSync?.autoSync, workspace.slug])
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
  } else if (shared?.rootListing) {
    shownFolders = folders.filter((folder) => !folder.deletedAt)
    shownNotes = notes.filter(
      (note) =>
        !note.deletedAt &&
        (!shared.listedNoteIds || shared.listedNoteIds.includes(note.id)),
    )
  } else {
    shownFolders = folders.filter((folder) => !folder.deletedAt && folder.parentId === folderId)
    shownNotes = notes.filter(
      (note) => !note.deletedAt && !note.quick && note.folderId === folderId
    )
  }

  const groupPreferences = inTrash ? { ...preferences, grouping: "none" as const } : preferences
  const { pins, notePins, folderPins } = usePins()
  const inFiles = view === "files" || view === ""
  const inWorkspaceFiles = inFiles && !shared
  const scope = folderId ?? "home"
  const byId = new Map(notes.map((note) => [note.id, note]))
  const pinned = (inWorkspaceFiles ? pins[scope] ?? [] : []).flatMap((id) => {
    const note = byId.get(id)
    return note && !note.deletedAt && (!folderId || note.folderId === folderId) ? [note] : []
  })
  const pinnedIds = new Set(pinned.map((note) => note.id))
  const regular = shownNotes.filter((note) => !pinnedIds.has(note.id))
  const matchingNotes = filterWorkspaceNotes(regular, selectedTags, tagMatch)
  const matchingPins = filterWorkspaceNotes(pinned, selectedTags, tagMatch)
  const groups = groupWorkspaceNotes(matchingNotes, groupPreferences)
  if (matchingPins.length) groups.unshift({ key: "pins", notes: matchingPins, tag: null, latest: "" })
  const filterTags = tagsForNotes([...pinned, ...regular], selectedTags)
  const isList = preferences.layout === "list"
  const savedBookmarks = new Set(bookmarks)
  const activeNotes = notes.filter((note) => !note.deletedAt)

  const hrefFor = (id: string) => {
    if (shared) return sharedItemPath("folder", id, shared.accessKey)
    const path = folderChain(
      folders.filter((folder) => !folder.deletedAt),
      id
    )
    return `/w/${workspace.slug}/folder/${path.map((folder) => folder.id).join("/")}`
  }
  const noteHref = (id: string) =>
    shared ? sharedItemPath("note", id, shared.accessKey) : `/w/${workspace.slug}/note/${id}`
  const countsByFolder = new Map<string, number>()
  for (const note of activeNotes) {
    if (note.folderId)
      countsByFolder.set(note.folderId, (countsByFolder.get(note.folderId) ?? 0) + 1)
  }

  const menuForFolder = (folder: FolderRecord) =>
    shared
      ? linkActions(hrefFor(folder.id))
      : folderActions({
          pins: folderPins(folder.id),
          github,
          id: folder.id,
          name: folder.name,
          href: folder.deletedAt ? undefined : hrefFor(folder.id),
          gitSync: folder.gitSync,
          publishing: canManageSites && !folder.deletedAt
            ? [{label:"Share",icon:Share01Icon,onSelect:()=>setShareTarget(folder)}, { label: "Manage site", icon: Globe02Icon, onSelect: () => setSiteTargetId(folder.id) }]
            : [],
        })
  return (
    <div className="workspace-page @container">
      <FolderSharing folder={shareTarget} close={()=>setShareTarget(null)}/>
      <ActionContextMenu
        trigger={<div className="workspace-page-inner min-h-full" />}
        actions={inWorkspaceFiles ? createFileActions(folderId) : []}
      >
        <header className="mb-7 flex flex-wrap items-end justify-between gap-3 @xl:mb-9">
          {workspaceBanner && inWorkspaceFiles && !folderId && workspace.bannerUrl ? (
            <WorkspaceBanner key={workspace.bannerUrl} src={workspace.bannerUrl} name={workspace.name} />
          ) : (
            <div className="grid min-w-0 gap-2">
              <FolderTrail
                workspace={workspace}
                folders={folders}
                folderId={inFiles ? folderId : null}
                leaf={inFiles ? undefined : title}
                sharedAccessKey={shared?.accessKey}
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
          )}
          {inWorkspaceFiles && currentFolder && canManageSites ? (
            <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={()=>setShareTarget(currentFolder)}><HugeiconsIcon icon={Share01Icon}/>Share</Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSiteTargetId(currentFolder.id)}
            >
              <HugeiconsIcon icon={Globe02Icon} aria-hidden="true" />
              Manage site
            </Button></div>
          ) : null}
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
              {inWorkspaceFiles ? <NewMenu size="default" className="px-3" /> : null}
              {shared?.canCreate && folderId ? (
                <SharedCreate id={folderId} context={"grant:" + shared.accessKey} />
              ) : null}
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
                  const siteAddress = !folder.deletedAt && folder.siteSlug
                    ? `/p/${folder.siteSlug}`
                    : null
                  const manageSite = canManageSites && siteAddress
                    ? () => setSiteTargetId(folder.id)
                    : undefined
                  const siteMeta = siteAddress && (folder.publishedAt || manageSite)
                    ? folder.publishedAt ? siteAddress : "Site offline"
                    : null
                  return (
                    <FolderCard
                      key={folder.id}
                      href={folder.deletedAt ? undefined : hrefFor(folder.id)}
                      title={folder.name}
                      meta={siteMeta ?? `${count} ${count === 1 ? "note" : "notes"}`}
                      site={Boolean(siteMeta)}
                      onManageSite={manageSite}
                      menuActions={menuForFolder(folder)}
                    />
                  )
                })}
              </div>
            </section>
          ) : null}
          {groups.map((group) => {
            const cards = (
              <div
                data-slot={isList ? "workspace-note-list" : "workspace-note-grid"}
                className={cn(
                  "grid min-w-0 gap-2.5",
                  !isList && "@lg/browser:grid-cols-2 @3xl/browser:grid-cols-3"
                )}
              >
                {group.notes.map((note) => {
                  const href = note.deletedAt ? undefined : noteHref(note.id)
                  const bookmarked = savedBookmarks.has(note.id)
                  const card = (
                    <ExtensionSlot key={note.id} name="note-card" note={note} isList={isList} href={href}>
                    <NoteCard
                      note={note}
                      href={href}
                      bookmarked={bookmarked}
                      isList={isList}
                      showCreated={preferences.sortBy === "created"}
                      menuActions={
                        shared
                          ? href
                            ? linkActions(href)
                            : []
                          : noteActions({
                              pins: notePins(note.id, note.folderId),
                              github,
                              id: note.id,
                              href,
                              bookmarked,
                              gitSync: note.gitSync,
                              canTrash: canManageNote({ id: userId }, note, workspace),
                              onEditTags: canWriteNote({ id: userId }, note, workspace)
                                ? () => setTagTarget(note)
                                : undefined,
                            })
                      }
                    />
                    </ExtensionSlot>
                  )
                  return group.key === "pins" ? (
                    <SortablePin key={note.id} id={note.id} label={note.title}>{card}</SortablePin>
                  ) : card
                })}
              </div>
            )
            return (
              <section
                key={group.key}
                aria-label={group.key === "all" && !inTrash ? "Notes" : undefined}
                className="grid min-w-0 gap-3"
              >
                {group.key === "pins" ? (
                  <SectionHeading icon={PinIcon} label="Pins" count={group.notes.length} />
                ) : group.key !== "all" || inTrash ? (
                  <SectionHeading
                    icon={inTrash ? File01Icon : Tag01Icon}
                    label={inTrash ? "Deleted notes" : tagLabel(group.tag)}
                    count={group.notes.length}
                    createLabel={group.tag === null ? "Create new untagged note" : "Create new note with this tag"}
                    onCreate={inTrash || shared ? undefined : () => actions.file.newNote(folderId, group.tag)}
                  />
                ) : null}
                {group.key === "pins" ? (
                  <PinList scope={scope} ids={group.notes.map((note) => note.id)}>{cards}</PinList>
                ) : cards}
              </section>
            )
          })}
          {!matchingPins.length && !matchingNotes.length && (selectedTags.length > 0 || !shownFolders.length) ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-workspace-tile px-4 py-3 text-sm text-muted-foreground">
              <p>
                {selectedTags.length
                  ? "No notes match your tag filters."
                    : inQuickNotes
                    ? "No quick notes yet."
                    : (shared?.emptyLabel ?? "Nothing in here yet.")}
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
      {siteTarget ? (
        <FolderSiteDialog
          key={siteTarget.id}
          folder={siteTarget}
          workspaceSlug={workspace.slug}
          notes={activeNotes}
          folders={folders}
          onClose={() => setSiteTargetId(null)}
        />
      ) : null}
    </div>
  )
}

const SectionHeading = ({
  icon,
  label,
  count,
  createLabel,
  onCreate,
}: {
  icon: typeof File01Icon
  label: string
  count: number
  createLabel?: string
  onCreate?: () => unknown
}) => {
  const [pending, startTransition] = React.useTransition()
  return (
    <div className="group/heading flex w-fit min-w-0 max-w-full items-start">
      <h2 className="flex min-w-0 items-start gap-2 text-sm font-semibold">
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
      {onCreate && (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="-my-0.5 ml-1 shrink-0 text-muted-foreground transition-opacity [@media(hover:hover)]:opacity-0 group-hover/heading:opacity-100 focus-visible:opacity-100"
                aria-label={createLabel}
                aria-busy={pending}
                disabled={pending}
                onClick={() => startTransition(async () => { await onCreate() })}
              />
            }
          >
            <HugeiconsIcon icon={PlusSignIcon} aria-hidden="true" />
          </TooltipTrigger>
          <TooltipContent>{createLabel}</TooltipContent>
        </Tooltip>
      )}
    </div>
  )
}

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
  site,
  onManageSite,
  menuActions,
}: {
  href?: string
  title: string
  meta: string
  site: boolean
  onManageSite?: () => void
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
      {onManageSite ? (
        <button
          type="button"
          onClick={onManageSite}
          aria-label={`Manage site for ${title}: ${meta}`}
          className="pointer-events-auto mt-1 flex max-w-full items-center gap-1 rounded-xs text-xs text-muted-foreground hover:underline focus-visible:outline-ring"
        >
          <HugeiconsIcon icon={Globe02Icon} aria-hidden="true" className="size-3 shrink-0" />
          <span className="truncate">{meta}</span>
        </button>
      ) : (
        <span className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
          {site ? (
            <HugeiconsIcon icon={Globe02Icon} aria-hidden="true" className="size-3 shrink-0" />
          ) : null}
          <span className="truncate">{meta}</span>
        </span>
      )}
    </div>
    <CardMenu title={title} actions={menuActions} />
  </ActionContextMenu>
)

const noteDate = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" })

export const NoteCard = ({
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
          data-document-id={note.id}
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
            <ExtensionSlot name="note-row" note={note} isList={isList}>{note.title}</ExtensionSlot>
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
