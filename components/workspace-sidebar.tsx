"use client"

import { ExtensionSlot } from "./extension-slots"

import { usePlugins } from "./plugin-host"
import { noteView, pluginIcon, viewPath, viewTitle } from "./plugin-ui"
import { PinList, SortablePin, usePins } from "@/components/workspace-pins"
import { useExperimentals } from "@/components/experimentals"
import {
  ArrowDown01Icon,
  Bookmark01Icon,
  Clock01Icon,
  Delete02Icon,
  File01Icon,
  Folder01Icon,
  FolderShared01Icon,
  Home01Icon,
  Setting07Icon,
  Tag01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import * as React from "react"

import {
  ActionContextMenu,
  ActionMenuItems,
  linkActions,
  type MenuAction,
} from "@/components/action-context-menu"
import { CommandPaletteButton } from "@/components/command-palette"
import { actions } from "@/lib/actions"
import { folderChain, quickNotesPath } from "@/lib/paths"
import type { FolderRecord, NoteRecord, PublicUser, WorkspaceSummary } from "@/lib/types"
import { cn } from "@/lib/utils"
import { sidebarTagPageSize, sortSidebarTags } from "@/lib/workspace-notes"
import { createFileActions, folderActions } from "@/lib/workspace-menu-actions"
import { NotificationsLink } from "@/components/notifications-link"
import { QuickNoteButton } from "@/components/quick-note-button"
import { IdentityAvatar } from "@/components/identity-avatar"
import { SidebarRailTooltip } from "@/components/sidebar-rail-tooltip"
import { WorkspacePicker } from "@/components/workspace-picker"
import { Button, buttonVariants } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

const navigationRow =
  "group flex items-center gap-2.5 rounded-full py-2 text-[13px] leading-4 text-muted-foreground outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium aria-[current=page]:text-sidebar-accent-foreground md:min-h-9"
const navigationIcon = "size-4 shrink-0 group-aria-[current=page]:text-sidebar-active-icon"

export const WorkspaceSidebar = ({
  id,
  collapsed,
  desktop,
  user,
  workspaces,
  activeSlug,
  folders,
  notes,
  unreadNotifications,
  onNavigate,
}: {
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
}) => {
  const { pins, folderPins, notePins } = usePins()
  const { github } = useExperimentals()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const liveFolders = folders.filter((folder) => !folder.deletedAt)
  const foldersByParent = new Map<string | null, FolderRecord[]>()
  for (const folder of liveFolders) {
    const siblings = foldersByParent.get(folder.parentId)
    if (siblings) siblings.push(folder)
    else foldersByParent.set(folder.parentId, [folder])
  }
  const workspaceViews = usePlugins().items
    .filter(({ active, m }) => active && m.view && !noteView(m))
    .map(({ m }) => ({
      label: viewTitle(m),
      href: viewPath(activeSlug, m),
      icon: pluginIcon(m),
    }))
  const liveNotes = notes.filter((note) => !note.deletedAt)
  const tags = new Map<string, number>()
  let quickNoteCount = 0
  let untagged = 0
  for (const note of liveNotes) {
    if (note.quick) quickNoteCount += 1
    if (note.tags.length === 0) untagged += 1
    for (const tag of new Set(note.tags)) tags.set(tag, (tags.get(tag) ?? 0) + 1)
  }
  const sortedTags = sortSidebarTags(tags)
  const currentTag =
    searchParams.get("view") === "tag" ? searchParams.get("tag") : null
  const currentTagIndex = currentTag
    ? sortedTags.findIndex(([tag]) => tag === currentTag)
    : -1
  const [tagVisibility, setTagVisibility] = React.useState({
    slug: activeSlug,
    count: sidebarTagPageSize,
  })
  if (tagVisibility.slug !== activeSlug) {
    setTagVisibility({ slug: activeSlug, count: sidebarTagPageSize })
  }
  const visibleTagCount =
    tagVisibility.slug === activeSlug ? tagVisibility.count : sidebarTagPageSize
  const shownTagCount = Math.min(
    sortedTags.length,
    Math.max(
      visibleTagCount,
      currentTagIndex >= 0 ? currentTagIndex + 1 : sidebarTagPageSize,
    ),
  )

  const hrefFor = (folderId: string) => {
    const chain = folderChain(liveFolders, folderId)
    return `/w/${activeSlug}/folder/${chain.map((folder) => folder.id).join("/")}`
  }

  const queryString = searchParams.toString()
  const here = queryString ? `${pathname}?${queryString}` : pathname
  const rootHref = `/w/${activeSlug}`
  const libraryLinks = [
    { href: rootHref, icon: Home01Icon, label: "Home" },
    { href: "/shared", icon: FolderShared01Icon, label: "Shared with you" },
    { href: quickNotesPath(activeSlug), icon: File01Icon, label: "Quick notes", count: quickNoteCount },
    { href: `${rootHref}?view=untagged`, icon: Tag01Icon, label: "Untagged", count: untagged },
    { href: `${rootHref}?view=bookmarks`, icon: Bookmark01Icon, label: "Bookmarks" },
    { href: `${rootHref}?view=activity`, icon: Clock01Icon, label: "Activity" },
    ...workspaceViews,
    { href: `${rootHref}?view=trash`, icon: Delete02Icon, label: "Trash" },
  ]
  const activeNote = pathname.startsWith(`${rootHref}/note/`)
    ? liveNotes.find((note) => `${rootHref}/note/${note.id}` === pathname)
    : undefined
  const folderPrefix = `${rootHref}/folder/`
  const folderPathname = pathname.startsWith(folderPrefix) ? pathname : null
  const activeFolderIds = new Set(
    folderPathname
      ? folderPathname.slice(folderPrefix.length).split("/")
      : folderChain(liveFolders, activeNote?.folderId ?? null).map((folder) => folder.id)
  )
  const [expansion, setExpansion] = React.useState(() => ({
    folderPathname,
    expandedFolders: new Set(folderPathname ? activeFolderIds : []),
  }))
  const { expandedFolders } = expansion

  // Reveal the folder on navigation, but let users collapse it while staying on the page.
  if (expansion.folderPathname !== folderPathname) {
    setExpansion({
      folderPathname,
      expandedFolders: folderPathname
        ? new Set([...expandedFolders, ...activeFolderIds])
        : expandedFolders,
    })
  }

  const toggleFolder = (id: string) => {
    setExpansion((previous) => {
      const next = new Set(previous.expandedFolders)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return { ...previous, expandedFolders: next }
    })
  }
  const menuForFolder = (folder: Pick<FolderRecord, "id" | "name" | "gitSync">) =>
    folderActions({
      pins: folderPins(folder.id),
      github,
      id: folder.id,
      name: folder.name,
      href: hrefFor(folder.id),
      gitSync: folder.gitSync,
      onNavigate,
      leaveActiveView: activeFolderIds.has(folder.id),
    })
  const pinned = new Set(pins.sidebar)
  const shortcuts = new Map([
    ...liveFolders.filter((folder) => pinned.has(`folder:${folder.id}`)).map((folder) => [`folder:${folder.id}`, {
      label: folder.name, href: hrefFor(folder.id), icon: Folder01Icon, pins: folderPins(folder.id),
    }] as const),
    ...liveNotes.filter((note) => pinned.has(note.id)).map((note) => [note.id, {
      note, label: note.title, href: `${rootHref}/note/${note.id}`, icon: File01Icon, pins: notePins(note.id, note.folderId),
    }] as const),
  ])
  const sidebarIds = (pins.sidebar ?? []).filter((id) => shortcuts.has(id))
  const settingsHref = user.role === "admin" ? "/admin" : "/settings"
  const settingsActive = /^\/(settings|admin)(\/|$)/.test(pathname)
  const accountMenu: MenuAction[] = [
    { label: "Account", href: "/settings/account", onSelect: onNavigate },
    { label: "Shortcuts", onSelect: () => actions.help.shortcuts() },
    { label: "Sign out", separatorBefore: true, onSelect: () => actions.account.signOut() },
  ]

  const expanded = (
    <nav
      id={id}
      aria-label="Workspace navigation"
      inert={desktop && collapsed}
      className="workspace-navigation workspace-sidebar-expanded flex min-h-full w-full flex-col md:h-full md:min-h-0 md:pe-1"
    >
      <div className="pt-1.5 pb-2 max-md:px-2 md:ps-10 md:pt-2.5 md:pb-2.5">
        <WorkspacePicker workspaces={workspaces} activeSlug={activeSlug} onNavigate={onNavigate} />
      </div>
      <div className="shrink-0 pb-3 max-md:px-2 md:pb-2">
        <QuickNoteButton
          className="workspace-sidebar-quick-note workspace-sidebar-expanded-action h-8 w-full justify-start gap-2 rounded-full px-3 md:h-9 md:gap-2.5"
          size="default"
        />
      </div>
      <div className="hidden shrink-0 pb-3 md:block">
        <CommandPaletteButton className="workspace-sidebar-expanded-action h-9 rounded-full border-transparent bg-sidebar-accent/70 px-3 hover:bg-sidebar-accent md:gap-2.5 dark:border-transparent dark:bg-sidebar-accent/70 dark:hover:bg-sidebar-accent [&_kbd]:rounded-full" />
      </div>
      <ActionContextMenu
        trigger={<div className="min-h-0 flex-1 pb-3 [scrollbar-width:thin] max-md:px-2 md:overflow-auto" />}
        actions={createFileActions()}
      >
        <SectionLabel>Library</SectionLabel>
        {libraryLinks.map((link) => (
          <SidebarLink key={link.href} {...link} current={pathname.startsWith("/shared/")?"/shared":here} onNavigate={onNavigate} />
        ))}
        <ExtensionSlot name="sidebar-section" onNavigate={onNavigate} />
        {sidebarIds.length ? (
          <>
            <SectionLabel>Pins</SectionLabel>
            <PinList scope="sidebar" ids={sidebarIds}>
              {sidebarIds.map((id) => {
                const shortcut = shortcuts.get(id)!
                return (
                  <SortablePin key={id} id={id} label={shortcut.label}>
                    <SidebarLink {...shortcut} current={here} onNavigate={onNavigate} />
                  </SortablePin>
                )
              })}
            </PinList>
          </>
        ) : null}
        <SectionLabel>Folders</SectionLabel>
        <ul>
          <FolderTree
            foldersByParent={foldersByParent}
            parentId={null}
            depth={0}
            expandedFolders={expandedFolders}
            toggleFolder={toggleFolder}
            hrefFor={hrefFor}
            menuFor={menuForFolder}
            pathname={pathname}
            onNavigate={onNavigate}
          />
        </ul>
        {sortedTags.length > 0 ? <SectionLabel>Tags</SectionLabel> : null}
        {sortedTags.slice(0, shownTagCount).map(([tag, count]) => (
          <SidebarLink
            key={tag}
            href={`/w/${activeSlug}?view=tag&tag=${encodeURIComponent(tag)}`}
            current={here}
            icon={Tag01Icon}
            label={tag}
            count={count}
            onNavigate={onNavigate}
          />
        ))}
        {shownTagCount < sortedTags.length ? (
          <Button
            type="button"
            variant="ghost"
            className={cn(
              navigationRow,
              "h-auto w-full justify-start px-3 font-normal md:ps-(--sidebar-icon-inset)",
            )}
            onClick={() =>
              setTagVisibility({
                slug: activeSlug,
                count: Math.max(visibleTagCount, shownTagCount) + sidebarTagPageSize,
              })
            }
          >
            Show more...
          </Button>
        ) : null}
      </ActionContextMenu>
      <div className="grid shrink-0 gap-0.5 border-t border-sidebar-border/70 pt-2 pb-1 max-md:px-2">
        <NotificationsLink
          unread={unreadNotifications}
          active={pathname === "/notifications"}
          className="h-9 md:ps-(--sidebar-icon-inset)"
          onNavigate={onNavigate}
        />
        <SidebarSettingsLink href={settingsHref} active={settingsActive} onNavigate={onNavigate} />
        <SidebarAccountMenu name={user.name} avatarUrl={user.avatarUrl} items={accountMenu} />
      </div>
    </nav>
  )

  return (
    <>
      {expanded}
      <nav
        aria-label="Workspace shortcuts"
        inert={!collapsed}
        className="workspace-navigation workspace-sidebar-rail absolute inset-y-0 start-0 hidden w-10 flex-col gap-1 pt-12 pb-1 md:flex"
      >
        <div className="workspace-sidebar-rail-actions flex min-h-0 flex-1 flex-col items-start gap-0.5 overflow-y-auto [scrollbar-width:none]">
          <WorkspacePicker workspaces={workspaces} activeSlug={activeSlug} onNavigate={onNavigate} compact />
          <ExtensionSlot name="sidebar-rail" onNavigate={onNavigate} />
          <QuickNoteButton compact variant="default" className="workspace-sidebar-quick-note rounded-full focus-visible:ring-inset" />
          <CommandPaletteButton compact className="workspace-sidebar-icon-button" />
          <Separator className="my-1 ms-1.5 w-6 bg-sidebar-border" />
          {libraryLinks.map((link) => (
            <SidebarLink key={link.href} {...link} current={here} compact onNavigate={onNavigate} />
          ))}
        </div>
        <div className="workspace-sidebar-rail-footer flex shrink-0 flex-col items-start gap-0.5 pt-1">
          <NotificationsLink
            unread={unreadNotifications}
            active={pathname === "/notifications"}
            compact
            className="workspace-sidebar-icon-button"
            onNavigate={onNavigate}
          />
          <SidebarSettingsLink href={settingsHref} active={settingsActive} onNavigate={onNavigate} compact />
          <SidebarAccountMenu name={user.name} avatarUrl={user.avatarUrl} items={accountMenu} compact />
        </div>
      </nav>
    </>
  )
}

const SidebarSettingsLink = ({ href, active, onNavigate, compact = false }: {
  href: string
  active: boolean
  onNavigate?: () => void
  compact?: boolean
}) => {
  const link = (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      onNavigate={onNavigate}
      aria-label={compact ? "Settings" : undefined}
      className={cn(
        buttonVariants({ variant: "ghost", size: compact ? "icon-lg" : "lg" }),
        "hover:bg-sidebar-accent",
        compact ? "workspace-sidebar-icon-button" : cn(navigationRow, "w-full justify-start px-3 md:ps-(--sidebar-icon-inset)"),
      )}
    >
      <HugeiconsIcon icon={Setting07Icon} aria-hidden="true" className={navigationIcon} />
      {compact ? null : "Settings"}
    </Link>
  )

  return compact ? <SidebarRailTooltip label="Settings">{link}</SidebarRailTooltip> : link
}

const SidebarAccountMenu = ({
  name,
  avatarUrl,
  items,
  compact = false,
}: {
  name: string
  avatarUrl?: string
  items: MenuAction[]
  compact?: boolean
}) => {
  const menu = (
    <ActionContextMenu trigger={<div />} actions={items}>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            compact ? (
              <TooltipTrigger
                delay={350}
                render={
                  <Button
                    variant="ghost"
                    size="icon-lg"
                    aria-label={`Account menu for ${name}`}
                    className="workspace-sidebar-icon-button"
                  />
                }
              />
            ) : (
              <Button
                variant="ghost"
                size="lg"
                className="flex w-full items-center gap-2.5 rounded-full px-3 py-1.5 text-left outline-none transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring aria-expanded:bg-sidebar-accent md:h-9 md:ps-1 md:py-0 md:focus-visible:ring-inset"
              />
            )
          }
        >
          <IdentityAvatar name={name} kind="account" imageUrl={avatarUrl} className={compact ? "size-6" : "size-7"} />
          {compact ? null : <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          surface="theme"
          side={compact ? "inline-end" : "bottom"}
          align={compact ? "end" : "start"}
          className="w-56"
        >
          <ActionMenuItems actions={items} />
        </DropdownMenuContent>
      </DropdownMenu>
    </ActionContextMenu>
  )

  if (!compact) return menu

  return (
    <Tooltip>
      {menu}
      <TooltipContent side="inline-end">Account</TooltipContent>
    </Tooltip>
  )
}

const SectionLabel = ({ children }: { children: React.ReactNode }) => (
  <p className="px-3 pt-4 pb-1 text-[11px] font-medium text-muted-foreground md:ps-(--sidebar-icon-inset)">{children}</p>
)

const FolderTree = ({
  foldersByParent,
  parentId,
  depth,
  expandedFolders,
  toggleFolder,
  hrefFor,
  menuFor,
  pathname,
  onNavigate,
}: {
  foldersByParent: ReadonlyMap<string | null, FolderRecord[]>
  parentId: string | null
  depth: number
  expandedFolders: ReadonlySet<string>
  toggleFolder: (id: string) => void
  hrefFor: (id: string) => string
  menuFor: (folder: FolderRecord) => MenuAction[]
  pathname: string
  onNavigate?: () => void
}) => {
  const children = foldersByParent.get(parentId) ?? []
  return (
    <>
      {children.map((folder) => {
        const href = hrefFor(folder.id)
        const active = pathname === href
        const hasChildren = foldersByParent.has(folder.id)
        const expanded = expandedFolders.has(folder.id)
        const childListId = `sidebar-folder-children-${folder.id}`
        return (
          <li key={folder.id}>
            <ActionContextMenu trigger={<div className="relative" />} actions={menuFor(folder)}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                onNavigate={onNavigate}
                className={cn(navigationRow, hasChildren ? "pe-10" : "pe-3")}
                style={{ paddingInlineStart: `calc(var(--sidebar-icon-inset, 12px) + ${depth * 14}px)` }}
              >
                <HugeiconsIcon icon={Folder01Icon} aria-hidden="true" className={navigationIcon} />
                <span className="truncate">{folder.name}</span>
              </Link>
              {hasChildren ? (
                <button
                  type="button"
                  aria-label={`${expanded ? "Collapse" : "Expand"} ${folder.name}`}
                  aria-expanded={expanded}
                  aria-controls={childListId}
                  onClick={() => toggleFolder(folder.id)}
                  className="absolute inset-y-0 end-1 grid w-8 place-items-center rounded-full text-muted-foreground outline-none hover:bg-sidebar-border hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset"
                >
                  <HugeiconsIcon
                    icon={ArrowDown01Icon}
                    aria-hidden="true"
                    className={cn("size-3.5", !expanded && "-rotate-90 rtl:rotate-90")}
                  />
                </button>
              ) : null}
            </ActionContextMenu>
            {hasChildren ? (
              <ul id={childListId} hidden={!expanded}>
                {expanded ? (
                  <FolderTree
                    foldersByParent={foldersByParent}
                    parentId={folder.id}
                    depth={depth + 1}
                    expandedFolders={expandedFolders}
                    toggleFolder={toggleFolder}
                    hrefFor={hrefFor}
                    menuFor={menuFor}
                    pathname={pathname}
                    onNavigate={onNavigate}
                  />
                ) : null}
              </ul>
            ) : null}
          </li>
        )
      })}
    </>
  )
}

const SidebarLink = ({
  note,
  pins = [],
  href,
  current,
  icon,
  label,
  count,
  compact = false,
  onNavigate,
}: {
  href: string
  current: string
  note?:NoteRecord
  pins?: MenuAction[]
  icon: typeof Folder01Icon
  label: string
  count?: number
  compact?: boolean
  onNavigate?: () => void
}) => {
  const active = current === href
  const link = (
    <ActionContextMenu
      trigger={
        compact ? (
          <TooltipTrigger
            delay={350}
            render={
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                aria-label={label}
                onNavigate={onNavigate}
                className="group workspace-sidebar-icon-button"
              />
            }
          />
        ) : (
          <Link
            href={href}
            aria-current={active ? "page" : undefined}
            onNavigate={onNavigate}
            className={cn(navigationRow, "px-3 md:ps-(--sidebar-icon-inset)")}
          />
        )
      }
      actions={[...linkActions(href, onNavigate), ...pins]}
    >
      <HugeiconsIcon icon={icon} aria-hidden="true" className={navigationIcon} />
      {compact ? null : <span className="flex-1 truncate">{note ? <ExtensionSlot name="note-row" note={note} isList={true} sidebar={true}>{label}</ExtensionSlot> : label}</span>}
      {!compact && count !== undefined ? (
        <span className="text-[11px] tabular-nums text-muted-foreground">{count}</span>
      ) : null}
    </ActionContextMenu>
  )

  if (!compact) return link

  return (
    <Tooltip>
      {link}
      <TooltipContent side="inline-end">{label}</TooltipContent>
    </Tooltip>
  )
}
