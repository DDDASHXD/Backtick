"use client"

import {
  ArrowDown01Icon,
  Bookmark01Icon,
  Clock01Icon,
  Delete02Icon,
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
import { folderChain } from "@/lib/paths"
import type { FolderRecord, NoteRecord, PublicUser, WorkspaceSummary } from "@/lib/types"
import { cn } from "@/lib/utils"
import { createFileActions, folderActions } from "@/lib/workspace-menu-actions"
import { NewMenu } from "@/components/new-menu"
import { NotificationsLink } from "@/components/notifications-link"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

const navigationRow =
  "group flex items-center gap-2.5 rounded-full py-2 text-[13px] leading-4 text-muted-foreground outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium aria-[current=page]:text-sidebar-accent-foreground"
const navigationIcon = "size-4 shrink-0 group-aria-[current=page]:text-sidebar-active-icon"

export const WorkspaceSidebar = ({
  user,
  workspaces,
  activeSlug,
  folders,
  notes,
  unreadNotifications,
  onNavigate,
}: {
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
  const liveNotes = notes.filter((note) => !note.deletedAt)
  const tags = new Map<string, number>()
  for (const note of liveNotes) {
    for (const tag of note.tags) tags.set(tag, (tags.get(tag) ?? 0) + 1)
  }
  const untagged = liveNotes.filter((note) => note.tags.length === 0).length

  const hrefFor = (folderId: string) => {
    const chain = folderChain(liveFolders, folderId)
    return `/w/${activeSlug}/folder/${chain.map((folder) => folder.id).join("/")}`
  }

  const queryString = searchParams.toString()
  const here = queryString ? `${pathname}?${queryString}` : pathname
  const rootHref = `/w/${activeSlug}`
  const activeNote = pathname.startsWith(`${rootHref}/note/`)
    ? liveNotes.find((note) => `${rootHref}/note/${note.id}` === pathname)
    : undefined
  const activeFolderIds = new Set(
    pathname.startsWith(`${rootHref}/folder/`)
      ? pathname.slice(`${rootHref}/folder/`.length).split("/")
      : folderChain(liveFolders, activeNote?.folderId ?? null).map((folder) => folder.id)
  )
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

  return (
    <nav aria-label="Workspace navigation" className="workspace-navigation flex min-h-full w-full flex-col md:h-full md:min-h-0">
      <ActionContextMenu
        trigger={<div className="px-2 pt-1.5 pb-2" />}
        actions={workspaceMenu}
      >
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button
                type="button"
                className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left outline-none transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring aria-expanded:bg-sidebar-accent"
              />
            }
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sidebar-accent text-xs font-semibold text-sidebar-foreground ring-1 ring-sidebar-border">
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
      <div className="hidden shrink-0 px-2 pb-2 md:block">
        <CommandPaletteButton className="h-9 rounded-full border-transparent bg-sidebar-accent/70 px-3 hover:bg-sidebar-accent dark:border-transparent dark:bg-sidebar-accent/70 dark:hover:bg-sidebar-accent [&_kbd]:rounded-full" />
      </div>
      <div className="shrink-0 px-2 pb-3">
        <NewMenu
          className="h-8 w-full justify-start gap-2 rounded-full border-sidebar-border bg-transparent px-3 text-sidebar-foreground hover:bg-sidebar-accent aria-expanded:bg-sidebar-accent"
          size="default"
        />
      </div>
      <ActionContextMenu
        trigger={<div className="min-h-0 flex-1 px-2 pb-3 [scrollbar-width:thin] md:overflow-auto" />}
        actions={createFileActions()}
      >
        <SidebarLink
          href={rootHref}
          current={here}
          icon={Home01Icon}
          label="Home"
          onNavigate={onNavigate}
        />
        <SectionLabel>Folders</SectionLabel>
        <FolderTree
          folders={liveFolders}
          parentId={null}
          depth={0}
          hrefFor={hrefFor}
          menuFor={menuForFolder}
          pathname={pathname}
          onNavigate={onNavigate}
        />
        <SectionLabel>Library</SectionLabel>
        <SidebarLink
          href={`/w/${activeSlug}?view=untagged`}
          current={here}
          icon={Tag01Icon}
          label="Untagged"
          count={untagged}
          onNavigate={onNavigate}
        />
        <SidebarLink
          href={`/w/${activeSlug}?view=bookmarks`}
          current={here}
          icon={Bookmark01Icon}
          label="Bookmarks"
          onNavigate={onNavigate}
        />
        <SidebarLink
          href={`/w/${activeSlug}?view=activity`}
          current={here}
          icon={Clock01Icon}
          label="Activity"
          onNavigate={onNavigate}
        />
        <SidebarLink
          href={`/w/${activeSlug}?view=trash`}
          current={here}
          icon={Delete02Icon}
          label="Trash"
          onNavigate={onNavigate}
        />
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
      <div className="grid shrink-0 gap-0.5 border-t border-sidebar-border/70 px-2 pt-2 pb-1">
        <div className="hidden md:block">
          <NotificationsLink
            unread={unreadNotifications}
            active={pathname === "/notifications"}
            onNavigate={onNavigate}
          />
        </div>
        <ActionContextMenu trigger={<div />} actions={accountMenu}>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  type="button"
                  className="flex w-full items-center gap-2.5 rounded-full px-3 py-1.5 text-left outline-none transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring aria-expanded:bg-sidebar-accent"
                />
              }
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                {user.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{user.name}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56">
              <ActionMenuItems actions={accountMenu} />
            </DropdownMenuContent>
          </DropdownMenu>
        </ActionContextMenu>
      </div>
    </nav>
  )
}

const SectionLabel = ({ children }: { children: React.ReactNode }) => (
  <p className="px-3 pt-4 pb-1 text-[11px] font-medium text-muted-foreground">{children}</p>
)

const FolderTree = ({
  folders,
  parentId,
  depth,
  hrefFor,
  menuFor,
  pathname,
  onNavigate,
}: {
  folders: FolderRecord[]
  parentId: string | null
  depth: number
  hrefFor: (id: string) => string
  menuFor: (folder: FolderRecord) => MenuAction[]
  pathname: string
  onNavigate?: () => void
}) => {
  const children = folders.filter((folder) => folder.parentId === parentId)
  return (
    <>
      {children.map((folder) => {
        const href = hrefFor(folder.id)
        const active = pathname === href
        return (
          <div key={folder.id}>
            <ActionContextMenu
              trigger={
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  onNavigate={onNavigate}
                  className={cn(navigationRow, "pr-3")}
                  style={{ paddingInlineStart: 12 + depth * 14 }}
                />
              }
              actions={menuFor(folder)}
            >
              <HugeiconsIcon icon={Folder01Icon} className={navigationIcon} />
              <span className="truncate">{folder.name}</span>
            </ActionContextMenu>
            <FolderTree
              folders={folders}
              parentId={folder.id}
              depth={depth + 1}
              hrefFor={hrefFor}
              menuFor={menuFor}
              pathname={pathname}
              onNavigate={onNavigate}
            />
          </div>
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
  onNavigate,
}: {
  href: string
  current: string
  icon: typeof Folder01Icon
  label: string
  count?: number
  onNavigate?: () => void
}) => {
  const active = current === href
  return (
    <ActionContextMenu
      trigger={
        <Link
          href={href}
          aria-current={active ? "page" : undefined}
          onNavigate={onNavigate}
          className={cn(navigationRow, "px-3")}
        />
      }
      actions={linkActions(href, onNavigate)}
    >
      <HugeiconsIcon icon={icon} className={navigationIcon} />
      <span className="flex-1 truncate">{label}</span>
      {count !== undefined ? (
        <span className="text-[11px] tabular-nums text-muted-foreground">{count}</span>
      ) : null}
    </ActionContextMenu>
  )
}
