"use client"

import {
  ArrowDown01Icon,
  Bookmark01Icon,
  Clock01Icon,
  Delete02Icon,
  File01Icon,
  Folder01Icon,
  Home01Icon,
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
import { createFileActions, folderActions } from "@/lib/workspace-menu-actions"
import { NotificationsLink } from "@/components/notifications-link"
import { QuickNoteButton } from "@/components/quick-note-button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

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
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const active = workspaces.find((workspace) => workspace.slug === activeSlug)
  const liveFolders = folders.filter((folder) => !folder.deletedAt)
  const foldersByParent = new Map<string | null, FolderRecord[]>()
  for (const folder of liveFolders) {
    const siblings = foldersByParent.get(folder.parentId)
    if (siblings) siblings.push(folder)
    else foldersByParent.set(folder.parentId, [folder])
  }
  const liveNotes = notes.filter((note) => !note.deletedAt)
  const tags = new Map<string, number>()
  let quickNoteCount = 0
  let untagged = 0
  for (const note of liveNotes) {
    if (note.quick) quickNoteCount += 1
    if (note.tags.length === 0) untagged += 1
    for (const tag of note.tags) tags.set(tag, (tags.get(tag) ?? 0) + 1)
  }

  const hrefFor = (folderId: string) => {
    const chain = folderChain(liveFolders, folderId)
    return `/w/${activeSlug}/folder/${chain.map((folder) => folder.id).join("/")}`
  }

  const queryString = searchParams.toString()
  const here = queryString ? `${pathname}?${queryString}` : pathname
  const rootHref = `/w/${activeSlug}`
  const homeLink = { href: rootHref, icon: Home01Icon, label: "Home" }
  const libraryLinks = [
    { href: quickNotesPath(activeSlug), icon: File01Icon, label: "Quick notes", count: quickNoteCount },
    { href: `${rootHref}?view=untagged`, icon: Tag01Icon, label: "Untagged", count: untagged },
    { href: `${rootHref}?view=bookmarks`, icon: Bookmark01Icon, label: "Bookmarks" },
    { href: `${rootHref}?view=activity`, icon: Clock01Icon, label: "Activity" },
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
  const menuForFolder = ({ id, name }: Pick<FolderRecord, "id" | "name">) =>
    folderActions({
      id,
      name,
      href: hrefFor(id),
      onNavigate,
      leaveActiveView: activeFolderIds.has(id),
    })
  const workspaceSettings: MenuAction = {
    label: "Workspace settings",
    href: `${rootHref}/settings`,
    onSelect: onNavigate,
  }
  const workspaceMenu: MenuAction[] = [
    ...workspaces.map((workspace) => ({
      label: workspace.name,
      href: `/w/${workspace.slug}`,
      onSelect: onNavigate,
    })),
    { ...workspaceSettings, separatorBefore: true },
    { label: "Create workspace", onSelect: () => actions.workspace.create() },
  ]
  const accountMenu: MenuAction[] = [
    workspaceSettings,
    { label: "Members", href: `${rootHref}/members`, onSelect: onNavigate },
    { label: "Account", href: "/account", onSelect: onNavigate },
    ...(user.role === "admin" ? [{ label: "Admin", href: "/admin", onSelect: onNavigate }] : []),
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
      <ActionContextMenu
        trigger={<div className="pt-1.5 pb-2 max-md:px-2 md:ps-10 md:pt-2.5 md:pb-2.5" />}
        actions={workspaceMenu}
      >
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button
                type="button"
                className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left outline-none transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring aria-expanded:bg-sidebar-accent md:h-9 md:gap-2 md:px-1.5 md:py-0"
              />
            }
          >
            <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sidebar-accent text-xs font-semibold text-sidebar-foreground ring-1 ring-sidebar-border md:size-7">
              W
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold leading-tight">
                {active?.name ?? "Workspace"}
              </span>
              <span className="block truncate text-[11px] leading-tight text-muted-foreground">
                {active?.shared ? "Shared workspace" : "Personal workspace"}
              </span>
            </span>
            <HugeiconsIcon
              icon={ArrowDown01Icon}
              className="size-3.5 shrink-0 text-muted-foreground"
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-56">
            <ActionMenuItems actions={workspaceMenu} />
          </DropdownMenuContent>
        </DropdownMenu>
      </ActionContextMenu>
      <div className="hidden shrink-0 pb-2 md:block">
        <CommandPaletteButton className="workspace-sidebar-expanded-action h-9 rounded-full border-transparent bg-sidebar-accent/70 px-3 hover:bg-sidebar-accent md:gap-2.5 dark:border-transparent dark:bg-sidebar-accent/70 dark:hover:bg-sidebar-accent [&_kbd]:rounded-full" />
      </div>
      <div className="shrink-0 pb-3 max-md:px-2">
        <QuickNoteButton
          variant="outline"
          className="workspace-sidebar-expanded-action h-8 w-full justify-start gap-2 rounded-full border-sidebar-border bg-transparent px-3 text-sidebar-foreground hover:bg-sidebar-accent md:h-9 md:gap-2.5"
          size="default"
        />
      </div>
      <ActionContextMenu
        trigger={<div className="min-h-0 flex-1 pb-3 [scrollbar-width:thin] max-md:px-2 md:overflow-auto" />}
        actions={createFileActions()}
      >
        <SidebarLink {...homeLink} current={here} onNavigate={onNavigate} />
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
        <SectionLabel>Library</SectionLabel>
        {libraryLinks.map((link) => (
          <SidebarLink key={link.href} {...link} current={here} onNavigate={onNavigate} />
        ))}
        {tags.size > 0 ? <SectionLabel>Tags</SectionLabel> : null}
        {[...tags.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([tag, count]) => (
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
      </ActionContextMenu>
      <div className="grid shrink-0 gap-0.5 border-t border-sidebar-border/70 pt-2 pb-1 max-md:px-2">
        <div className="hidden md:block">
          <NotificationsLink
            unread={unreadNotifications}
            active={pathname === "/notifications"}
            className="h-9 ps-(--sidebar-icon-inset)"
            onNavigate={onNavigate}
          />
        </div>
        <SidebarAccountMenu name={user.name} items={accountMenu} />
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
          <CommandPaletteButton compact className="workspace-sidebar-icon-button" />
          <QuickNoteButton compact />
          <SidebarLink {...homeLink} current={here} compact onNavigate={onNavigate} />
          <hr className="my-1 ms-1.5 w-6 shrink-0 border-sidebar-border" />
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
          <SidebarAccountMenu name={user.name} items={accountMenu} compact />
        </div>
      </nav>
    </>
  )
}

const SidebarAccountMenu = ({
  name,
  items,
  compact = false,
}: {
  name: string
  items: MenuAction[]
  compact?: boolean
}) => (
  <ActionContextMenu trigger={<div />} actions={items}>
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label={compact ? `Account menu for ${name}` : undefined}
            title={compact ? "Account menu" : undefined}
            className={compact
              ? "workspace-sidebar-icon-button"
              : "flex w-full items-center gap-2.5 rounded-full px-3 py-1.5 text-left outline-none transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring aria-expanded:bg-sidebar-accent md:h-9 md:ps-1 md:py-0 md:focus-visible:ring-inset"
            }
          />
        }
      >
        <span
          aria-hidden="true"
          className={cn(
            "flex shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary",
            compact ? "size-6" : "size-7"
          )}
        >
          {name.slice(0, 1).toUpperCase()}
        </span>
        {compact ? null : <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={compact ? "inline-end" : "bottom"}
        align={compact ? "end" : "start"}
        className="w-56"
      >
        <ActionMenuItems actions={items} />
      </DropdownMenuContent>
    </DropdownMenu>
  </ActionContextMenu>
)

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
  icon: typeof Folder01Icon
  label: string
  count?: number
  compact?: boolean
  onNavigate?: () => void
}) => {
  const active = current === href
  return (
    <ActionContextMenu
      trigger={
        <Link
          href={href}
          aria-current={active ? "page" : undefined}
          aria-label={compact ? label : undefined}
          title={compact ? label : undefined}
          onNavigate={onNavigate}
          className={compact ? "group workspace-sidebar-icon-button" : cn(navigationRow, "px-3 md:ps-(--sidebar-icon-inset)")}
        />
      }
      actions={linkActions(href, onNavigate)}
    >
      <HugeiconsIcon icon={icon} aria-hidden="true" className={navigationIcon} />
      {compact ? null : <span className="flex-1 truncate">{label}</span>}
      {!compact && count !== undefined ? (
        <span className="text-[11px] tabular-nums text-muted-foreground">{count}</span>
      ) : null}
    </ActionContextMenu>
  )
}
