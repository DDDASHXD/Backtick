"use client"

import { FolderSharing } from "./item-sharing"
import { ExtensionSlot } from "./extension-slots"
import { PinList, SortablePin, usePins } from "@/components/workspace-pins"
import { useExperimentals } from "@/components/experimentals"
import {
  Share01Icon,
  File01Icon,
  Folder01Icon,
  Globe02Icon,
  PinIcon,
  Tag01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import * as React from "react"
import { SectionHeading, FolderCard, DocumentCard, EmptyState, WorkspaceHeader, WorkspaceToolbar } from "./ui/workspace"
import { WorkspaceBanner } from "@/components/workspace-banner"

import {
  ActionContextMenu,
  linkActions,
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
import { Button } from "@/components/ui/button"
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
        <WorkspaceHeader>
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
        </WorkspaceHeader>
        {!inTrash ? (
          <WorkspaceToolbar>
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
          </WorkspaceToolbar>
        ) : null}
        <div className="@container/browser flex flex-col gap-6 @xl:gap-8">
          {shownFolders.length ? (
            <section className="grid gap-3">
              <SectionHeading
                icon={<HugeiconsIcon icon={Folder01Icon} />}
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
                  <SectionHeading icon={<HugeiconsIcon icon={PinIcon} />} label="Pins" count={group.notes.length} />
                ) : group.key !== "all" || inTrash ? (
                  <SectionHeading
                    icon={<HugeiconsIcon icon={inTrash ? File01Icon : Tag01Icon} />}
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
            <EmptyState>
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
            </EmptyState>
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

export function NoteCard(props: Omit<React.ComponentProps<typeof DocumentCard>, "children"|"note"> & {note:NoteRecord}){
  return <DocumentCard {...props}>
    <ExtensionSlot name="note-row" note={props.note} isList={props.isList}>{props.note.title}</ExtensionSlot>
  </DocumentCard>
}
