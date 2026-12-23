"use client"

import {ExtensionSlot,clientHooks} from "./extension-slots"
import { PluginHost } from "@/components/plugin-host"
import { PinProvider } from "@/components/workspace-pins"
import { useExperimentals } from "@/components/experimentals"
import {
  Cancel01Icon,
  Menu01Icon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { usePathname, useRouter } from "next/navigation"
import * as React from "react"
import { toast } from "sonner"

import { ActionHost, type ActionHostValue } from "@/components/action-host"
import { usePersonalAppearance } from "@/components/app-appearance"
import { MobileQuickActions } from "@/components/mobile-quick-actions"
import { GitSyncHost } from "@/components/git-sync-host"
import { MoveNoteDialog, type NoteLocation } from "@/components/move-note-dialog"
import { NewWorkspaceDialog } from "@/components/new-workspace-dialog"
import { useNotificationCount } from "@/hooks/use-notification-count"
import { canManageNote } from "@/lib/permissions"
import { getSidebarAutoCollapseScope, rememberSidebar } from "@/lib/sidebar-preference"
import type { ShellData } from "@/lib/types"
import { cn } from "@/lib/utils"
import { rememberWorkspace } from "@/lib/workspace-preference"
import { WorkspaceSidebar } from "@/components/workspace-sidebar"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

const standaloneQuery = "(display-mode: standalone), (display-mode: minimal-ui)"
const desktopQuery = "(min-width: 48rem)"

const getStandaloneMode = () =>
  window.matchMedia(standaloneQuery).matches ||
  (window.navigator as Navigator & { standalone?: boolean }).standalone === true

const subscribeMedia = (query: string, onChange: () => void) => {
  const media = window.matchMedia(query)
  media.addEventListener("change", onChange)
  return () => media.removeEventListener("change", onChange)
}

const subscribeStandaloneMode = (onChange: () => void) => subscribeMedia(standaloneQuery, onChange)
const subscribeDesktop = (onChange: () => void) => subscribeMedia(desktopQuery, onChange)
const getDesktop = () => window.matchMedia(desktopQuery).matches

export const AppShell = ({
  data: original,
  initialSidebarCollapsed,
  initialWorkspaceId,
  children,
}: {
  data: ShellData
  initialSidebarCollapsed: boolean
  initialWorkspaceId?: string
  children: React.ReactNode
}) => {
  const revision = React.useSyncExternalStore(clientHooks.subscribe, clientHooks.snapshot, () => 0)
  const data = React.useMemo(() => clientHooks.run("shell.data", original) as ShellData, [original, revision])
  const { github } = useExperimentals()
  const pathname = usePathname()
  const router = useRouter()
  const { preferences: { autoCollapseSidebar } } = usePersonalAppearance()
  const standalone = React.useSyncExternalStore(subscribeStandaloneMode, getStandaloneMode, () => false)
  const desktop = React.useSyncExternalStore(subscribeDesktop, getDesktop, () => false)
  const refreshInbox = React.useCallback(() => router.refresh(), [router])
  const unreadNotifications = useNotificationCount(data.user.id, pathname, refreshInbox)
  const parts = pathname.split("/").filter(Boolean)
  const routeWorkspaceSlug = parts[0] === "w" ? parts[1] : undefined
  const visitedWorkspace = data.workspaces.find((workspace) => workspace.slug === routeWorkspaceSlug)
  const visitedWorkspaceId = visitedWorkspace?.id
  const [lastWorkspaceId, setLastWorkspaceId] = React.useState(initialWorkspaceId)
  if (visitedWorkspaceId && visitedWorkspaceId !== lastWorkspaceId) {
    setLastWorkspaceId(visitedWorkspaceId)
  }
  const activeWorkspace = visitedWorkspace ??
    data.workspaces.find((workspace) => workspace.id === lastWorkspaceId) ??
    data.workspaces.find((workspace) => workspace.slug === data.personalSlug)
  const workspaceSlug = activeWorkspace?.slug ?? data.personalSlug
  const noteId = parts[2] === "note" ? (parts[3] ?? null) : null
  const tree = data.trees[workspaceSlug] ?? data.trees[data.personalSlug]
  const userId = data.user.id
  const activeNote = noteId ? tree?.notes.find((note) => note.id === noteId) : undefined
  const openFolderId = parts[2] === "folder" ? parts.at(-1) : undefined
  const activeFolder = openFolderId
    ? tree?.folders.find((folder) => folder.id === openFolderId && !folder.deletedAt)
    : undefined
  const mayManageNote = Boolean(
    activeNote && canManageNote(data.user, activeNote, activeWorkspace ?? null)
  )
  const [workspaceOpen, setWorkspaceOpen] = React.useState(false)
  const [mobileOpen, setMobileOpen] = React.useState(false)
  const [preferredSidebarCollapsed, setPreferredSidebarCollapsed] =
    React.useState(initialSidebarCollapsed)
  const [sidebarExpandedFor, setSidebarExpandedFor] = React.useState<string | null>(null)
  const autoCollapseScope = autoCollapseSidebar ? getSidebarAutoCollapseScope(pathname) : null

  // An expansion applies until leaving the note or settings area, without changing the saved width.
  if (sidebarExpandedFor !== null && sidebarExpandedFor !== autoCollapseScope) {
    setSidebarExpandedFor(null)
  }
  const sidebarCollapsed = autoCollapseScope
    ? sidebarExpandedFor !== autoCollapseScope
    : preferredSidebarCollapsed
  const sidebarToggleLabel = sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
  const navigationId = React.useId()
  const navigationButton = React.useRef<HTMLButtonElement>(null)
  const closeNavigation = React.useCallback(() => setMobileOpen(false), [])
  const dismissNavigation = () => {
    closeNavigation()
    navigationButton.current?.focus()
  }
  const promptInput = React.useRef<HTMLInputElement>(null)
  const selectPromptValueOnFocus = React.useRef(false)
  const [promptRequest, setPromptRequest] = React.useState<
    (Parameters<ActionHostValue["ui"]["prompt"]>[0] & {
      resolve: (value: string | null) => void
    }) | null
  >(null)
  const [confirmRequest, setConfirmRequest] = React.useState<{
    title: string
    message: string
    confirmLabel: string
    resolve: (value: boolean) => void
  } | null>(null)
  const [locationRequest, setLocationRequest] = React.useState<{
    title: string
    current: NoteLocation
    folders: NonNullable<typeof tree>["folders"]
    resolve: (value: NoteLocation | null) => void
  } | null>(null)
  const [promptValue, setPromptValue] = React.useState("")

  React.useEffect(() => {
    if (visitedWorkspaceId) rememberWorkspace(userId, visitedWorkspaceId)
  }, [userId, visitedWorkspaceId])

  React.useEffect(() => {
    if (typeof window === "undefined") return
    const url = new URL(window.location.href)
    const connected = url.searchParams.get("github_connected")
    const githubError = url.searchParams.get("github_error")
    if (!connected && !githubError) return
    if (connected) toast(`Connected GitHub as ${connected}.`)
    if (githubError) toast(githubError)
    url.searchParams.delete("github_connected")
    url.searchParams.delete("github_error")
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`)
  }, [pathname])

  React.useEffect(() => {
    if (!mobileOpen) return
    return subscribeDesktop(() => {
      if (getDesktop()) closeNavigation()
    })
  }, [closeNavigation, mobileOpen])

  const context = React.useMemo<ActionHostValue>(
    () => ({
      workspaceSlug,
      folderId: activeFolder?.id ?? activeNote?.folderId ?? null,
      folderName: activeFolder?.name,
      noteId,
      noteIsDraft: Boolean(noteId && !activeNote),
      noteInTrash: Boolean(activeNote?.deletedAt),
      canManageNote: mayManageNote,
      role: data.user.role,
      ui: {
        overlayOpen: workspaceOpen || Boolean(promptRequest || confirmRequest || locationRequest),
        openNewWorkspace: () => {
          closeNavigation()
          setWorkspaceOpen(true)
        },
        prompt: (request) =>
          new Promise((resolve) => {
            selectPromptValueOnFocus.current = request.selectInitialValue === true
            setPromptValue(request.initialValue ?? "")
            setPromptRequest({ ...request, resolve })
          }),
        confirm: (request) =>
          new Promise((resolve) => {
            setConfirmRequest({ ...request, resolve })
          }),
        pickLocation: (request) =>
          new Promise((resolve) => {
            const folders = (tree?.folders ?? []).filter((folder) => !folder.deletedAt)
            const target = request.noteId
              ? tree?.notes.find((note) => note.id === request.noteId)
              : undefined
            setLocationRequest({
              title: request.title ?? "Move note",
              current: {
                folderId: request.currentFolderId ?? target?.folderId ?? null,
                quick: request.currentQuick ?? target?.quick ?? false,
              },
              folders,
              resolve,
            })
          }),
        toast: (message) => toast(message),
        navigate: (href) => {
          closeNavigation()
          router.push(String(clientHooks.run("navigate",href)))
        },
        refresh: () => router.refresh(),
      },
    }),
    [
      closeNavigation,
      confirmRequest,
      activeFolder,
      activeNote,
      data.user.role,
      locationRequest,
      mayManageNote,
      noteId,
      promptRequest,
      router,
      tree,
      workspaceOpen,
      workspaceSlug,
    ]
  )

  const sidebar = (
    <React.Suspense fallback={null}>
      <ExtensionSlot name="sidebar"><WorkspaceSidebar
        id={navigationId}
        collapsed={sidebarCollapsed}
        desktop={desktop}
        user={data.user}
        workspaces={data.workspaces}
        activeSlug={workspaceSlug}
        folders={tree?.folders ?? []}
        notes={tree?.notes ?? []}
        unreadNotifications={unreadNotifications}
        onNavigate={closeNavigation}
      /></ExtensionSlot>
    </React.Suspense>
  )

  return (
    <PluginHost shellData={data} pathname={pathname} workspace={activeWorkspace?.id ?? ""} slug={workspaceSlug} name={activeWorkspace?.name ?? ""} notes={tree?.notes ?? []} noteId={noteId}>
    <PinProvider slug={workspaceSlug} saved={tree?.pins ?? {}}>
    <ActionHost value={context} catalogue={data} historyKey={`backtick:palette:${data.user.id}`}>
      <div
        className={cn(
          "flex h-svh flex-col gap-1 overflow-hidden bg-sidebar px-1 pt-[max(0.25rem,env(safe-area-inset-top))] pb-[max(0.25rem,env(safe-area-inset-bottom))] md:flex-row md:p-2.5 lg:p-3",
          // Keep installed iOS apps clear of the status bar without the extra forehead padding.
          standalone && "max-md:supports-[-webkit-touch-callout:none]:[--pwa-top-inset:max(0.25rem,env(safe-area-inset-top))] max-md:supports-[-webkit-touch-callout:none]:pt-(--pwa-top-inset)"
        )}
        onKeyDown={(event) => {
          if (!mobileOpen || event.defaultPrevented || event.key !== "Escape") return
          if (!event.currentTarget.contains(event.target as Node)) return
          event.preventDefault()
          dismissNavigation()
        }}
      >
        {standalone ? (
          // Give iOS a solid top edge to sample instead of the light workspace.
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 top-0 z-10 hidden h-(--pwa-top-inset) bg-sidebar max-md:supports-[-webkit-touch-callout:none]:block"
          />
        ) : null}
        <ExtensionSlot name="mobile-navigation" open={mobileOpen} toggle={()=>setMobileOpen(open=>!open)} close={closeNavigation}>
        <nav
          aria-label="Quick navigation"
          className={cn(
            "workspace-navigation flex shrink-0 items-center gap-1 px-1 md:hidden",
            standalone && "max-md:order-last max-md:px-3 max-md:py-2"
          )}
        >
          <Button
            ref={navigationButton}
            variant="ghost"
            size="lg"
            className="workspace-mobile-navigation-toggle order-last ms-auto h-11 min-h-[44px] rounded-full"
            aria-expanded={mobileOpen}
            aria-controls={navigationId}
            onClick={() => setMobileOpen((open) => !open)}
          >
            Navigation
            <HugeiconsIcon icon={mobileOpen ? Cancel01Icon : Menu01Icon} aria-hidden="true" />
          </Button>
          <MobileQuickActions workspaceSlug={workspaceSlug} onNavigate={closeNavigation} />
        </nav></ExtensionSlot>
        <div
          data-nav-open={mobileOpen}
          className={cn(
            "relative grid min-h-0 min-w-0 flex-1 max-md:@container-size/workspace motion-safe:max-md:transition-[grid-template-rows] motion-safe:max-md:duration-300 md:flex md:gap-2.5",
            "[--nav-height:0%] data-[nav-open=true]:[--nav-height:calc(100%_-_clamp(4rem,15svh,8rem))]",
            standalone
              ? "grid-rows-[minmax(0,1fr)_var(--nav-height)]"
              : "grid-rows-[var(--nav-height)_minmax(0,1fr)]"
          )}
        >
          <div className="workspace-navigation absolute start-0 top-2.5 z-10 hidden md:block">
            <Tooltip>
              <TooltipTrigger
                type="button"
                delay={350}
                className="workspace-sidebar-icon-button"
                aria-label={sidebarToggleLabel}
                aria-expanded={!sidebarCollapsed}
                aria-controls={navigationId}
                onClick={() => {
                  const collapsed = !sidebarCollapsed
                  if (autoCollapseScope) {
                    setSidebarExpandedFor(collapsed ? null : autoCollapseScope)
                    return
                  }
                  setPreferredSidebarCollapsed(collapsed)
                  rememberSidebar(collapsed)
                }}
              >
                <HugeiconsIcon
                  icon={sidebarCollapsed ? PanelLeftOpenIcon : PanelLeftCloseIcon}
                  aria-hidden="true"
                  className="size-4 rtl:scale-x-[-1]"
                />
              </TooltipTrigger>
              <TooltipContent side="inline-end">{sidebarToggleLabel}</TooltipContent>
            </Tooltip>
          </div>
          <aside
            data-sidebar-collapsed={sidebarCollapsed}
            className={cn(
              "workspace-sidebar-panel min-h-0 shrink-0 max-md:overflow-y-auto max-md:overscroll-contain md:relative md:[--sidebar-expanded-width:13rem] lg:[--sidebar-expanded-width:14rem] xl:[--sidebar-expanded-width:15rem]",
              standalone && "max-md:row-start-2",
              !mobileOpen && "max-md:hidden"
            )}
          >
            {sidebar}
          </aside>
          <div
            data-slot="workspace-content"
            className={cn(
              "min-h-0 min-w-0 flex-1 overflow-hidden rounded-xl bg-workspace-paper shadow-[0_8px_24px_#0004] ring-1 ring-white/8 max-md:relative md:rounded-2xl",
              "has-[[data-slot=workspace-note-editor]]:rounded-none has-[[data-slot=workspace-note-editor]]:bg-sidebar has-[[data-slot=workspace-note-editor]]:shadow-none has-[[data-slot=workspace-note-editor]]:ring-0",
              standalone ? "max-md:row-start-1" : "max-md:row-start-2"
            )}
          >
            {/* Clip from the navigation edge without reflowing or remounting the editor. */}
            <div
              inert={mobileOpen}
              className={cn(
                "min-h-0 max-md:absolute max-md:inset-x-0 max-md:h-[100cqh] md:h-full",
                standalone ? "max-md:top-0" : "max-md:bottom-0"
              )}
            >
              <ExtensionSlot name="page">{children}</ExtensionSlot>
            </div>
            {mobileOpen ? (
              <button
                type="button"
                aria-label="Close navigation and return to content"
                className="absolute inset-0 w-full cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring md:hidden"
                onClick={dismissNavigation}
              />
            ) : null}
          </div>
        </div>
      </div>
      <NewWorkspaceDialog open={workspaceOpen} onOpenChange={setWorkspaceOpen} />
      {github && activeWorkspace && tree ? (
        <GitSyncHost
          workspaceSlug={workspaceSlug}
          folders={tree.folders}
          notes={tree.notes}
        />
      ) : null}
      <Dialog
        open={Boolean(promptRequest)}
        onOpenChange={(open) => {
          if (!open && promptRequest) {
            promptRequest.resolve(null)
            setPromptRequest(null)
          }
        }}
      >
        <DialogContent initialFocus={promptRequest?.selectInitialValue ? promptInput : undefined}>
          <DialogHeader>
            <DialogTitle>{promptRequest?.title}</DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              promptRequest?.resolve(promptValue.trim())
              setPromptRequest(null)
            }}
          >
            <Input
              ref={promptInput}
              value={promptValue}
              aria-label={promptRequest?.placeholder ?? promptRequest?.title}
              placeholder={promptRequest?.placeholder}
              onFocus={(event) => {
                if (!selectPromptValueOnFocus.current) return
                selectPromptValueOnFocus.current = false
                event.currentTarget.select()
              }}
              onChange={(event) => setPromptValue(event.target.value)}
            />
            <DialogFooter>
              <Button type="submit">Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(confirmRequest)}
        onOpenChange={(open) => {
          if (!open && confirmRequest) {
            confirmRequest.resolve(false)
            setConfirmRequest(null)
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirmRequest?.title}</DialogTitle>
            <DialogDescription>{confirmRequest?.message}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                confirmRequest?.resolve(false)
                setConfirmRequest(null)
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                confirmRequest?.resolve(true)
                setConfirmRequest(null)
              }}
            >
              {confirmRequest?.confirmLabel ?? "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <MoveNoteDialog
        open={Boolean(locationRequest)}
        title={locationRequest?.title}
        folders={locationRequest?.folders ?? []}
        current={locationRequest?.current ?? { folderId: null, quick: false }}
        onOpenChange={(open) => {
          if (!open && locationRequest) {
            locationRequest.resolve(null)
            setLocationRequest(null)
          }
        }}
        onPick={(location) => {
          locationRequest?.resolve(location)
          setLocationRequest(null)
        }}
      />
    </ActionHost>
    </PinProvider>
    </PluginHost>
  )
}
