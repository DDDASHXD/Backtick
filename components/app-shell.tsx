"use client"

import { Cancel01Icon, Menu01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { usePathname, useRouter } from "next/navigation"
import * as React from "react"
import { toast } from "sonner"

import { ActionHost, type ActionHostValue } from "@/components/action-host"
import { CommandPaletteButton } from "@/components/command-palette"
import { NotificationsLink } from "@/components/notifications-link"
import { useNotificationCount } from "@/hooks/use-notification-count"
import { canManageNote } from "@/lib/permissions"
import type { ShellData } from "@/lib/types"
import { cn } from "@/lib/utils"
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
import { createWorkspace } from "@/lib/server/mutations"

const standaloneQuery = "(display-mode: standalone), (display-mode: minimal-ui)"

const getStandaloneMode = () =>
  window.matchMedia(standaloneQuery).matches ||
  (window.navigator as Navigator & { standalone?: boolean }).standalone === true

const subscribeStandaloneMode = (onChange: () => void) => {
  const media = window.matchMedia(standaloneQuery)
  media.addEventListener("change", onChange)
  return () => media.removeEventListener("change", onChange)
}

export const AppShell = ({ data, children }: { data: ShellData; children: React.ReactNode }) => {
  const pathname = usePathname()
  const router = useRouter()
  const standalone = React.useSyncExternalStore(subscribeStandaloneMode, getStandaloneMode, () => false)
  const refreshInbox = React.useCallback(() => router.refresh(), [router])
  const unreadNotifications = useNotificationCount(data.user.id, pathname, refreshInbox)
  const parts = pathname.split("/").filter(Boolean)
  const workspaceSlug = parts[0] === "w" && parts[1] ? parts[1] : data.personalSlug
  const noteId = parts[2] === "note" ? (parts[3] ?? null) : null
  const tree = data.trees[workspaceSlug] ?? data.trees[data.personalSlug]
  const activeWorkspace = data.workspaces.find((workspace) => workspace.slug === workspaceSlug)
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
  const navigationId = React.useId()
  const navigationButton = React.useRef<HTMLButtonElement>(null)
  const closeNavigation = React.useCallback(() => setMobileOpen(false), [])
  const dismissNavigation = () => {
    closeNavigation()
    navigationButton.current?.focus()
  }
  const [promptRequest, setPromptRequest] = React.useState<{
    title: string
    placeholder?: string
    initialValue?: string
    resolve: (value: string | null) => void
  } | null>(null)
  const [confirmRequest, setConfirmRequest] = React.useState<{
    title: string
    message: string
    confirmLabel: string
    resolve: (value: boolean) => void
  } | null>(null)
  const [promptValue, setPromptValue] = React.useState("")

  React.useEffect(() => {
    if (!mobileOpen) return
    const desktop = window.matchMedia("(min-width: 48rem)")
    const onResize = (event: MediaQueryListEvent) => {
      if (event.matches) closeNavigation()
    }
    desktop.addEventListener("change", onResize)
    return () => desktop.removeEventListener("change", onResize)
  }, [closeNavigation, mobileOpen])

  const context = React.useMemo<ActionHostValue>(
    () => ({
      workspaceSlug,
      folderId: activeFolder?.id ?? activeNote?.folderId ?? null,
      folderName: activeFolder?.name,
      noteId,
      noteInTrash: Boolean(activeNote?.deletedAt),
      canManageNote: mayManageNote,
      role: data.user.role,
      ui: {
        overlayOpen: workspaceOpen || Boolean(promptRequest || confirmRequest),
        openNewWorkspace: () => {
          closeNavigation()
          setWorkspaceOpen(true)
        },
        prompt: (request) =>
          new Promise((resolve) => {
            setPromptValue(request.initialValue ?? "")
            setPromptRequest({ ...request, resolve })
          }),
        confirm: (request) =>
          new Promise((resolve) => {
            setConfirmRequest({ ...request, resolve })
          }),
        toast: (message) => toast(message),
        navigate: (href) => {
          closeNavigation()
          router.push(href)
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
      mayManageNote,
      noteId,
      promptRequest,
      router,
      workspaceOpen,
      workspaceSlug,
    ]
  )

  const sidebar = (
    <React.Suspense fallback={null}>
      <WorkspaceSidebar
        user={data.user}
        workspaces={data.workspaces}
        activeSlug={workspaceSlug}
        folders={tree?.folders ?? []}
        notes={tree?.notes ?? []}
        unreadNotifications={unreadNotifications}
        onNavigate={closeNavigation}
      />
    </React.Suspense>
  )

  return (
    <ActionHost value={context} catalogue={data} historyKey={`whackmd:palette:${data.user.id}`}>
      <div
        className={cn(
          "flex h-svh flex-col gap-1 overflow-hidden bg-sidebar px-1 pt-[max(0.25rem,env(safe-area-inset-top))] pb-[max(0.25rem,env(safe-area-inset-bottom))] md:flex-row md:p-2.5 lg:p-3",
          standalone && "max-md:supports-[-webkit-touch-callout:none]:[--pwa-top-inset:calc(env(safe-area-inset-top)_+_1.5rem)] max-md:supports-[-webkit-touch-callout:none]:pt-(--pwa-top-inset)"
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
        <nav
          aria-label="Quick navigation"
          className={cn(
            "workspace-navigation flex shrink-0 items-center gap-1 px-1 md:hidden",
            standalone && "max-md:order-last max-md:px-3 max-md:py-2"
          )}
        >
          <NotificationsLink
            unread={unreadNotifications}
            active={pathname === "/notifications"}
            compact
            onNavigate={closeNavigation}
          />
          <CommandPaletteButton compact className="size-11 rounded-full" />
          <Button
            ref={navigationButton}
            variant="ghost"
            size="lg"
            className="ms-auto h-11 rounded-full"
            aria-expanded={mobileOpen}
            aria-controls={navigationId}
            onClick={() => setMobileOpen((open) => !open)}
          >
            Navigation
            <HugeiconsIcon icon={mobileOpen ? Cancel01Icon : Menu01Icon} aria-hidden="true" />
          </Button>
        </nav>
        <div
          data-nav-open={mobileOpen}
          className={cn(
            "grid min-h-0 min-w-0 flex-1 max-md:@container-size/workspace motion-safe:max-md:transition-[grid-template-rows] motion-safe:max-md:duration-300 md:flex md:gap-2.5",
            "[--nav-height:0%] data-[nav-open=true]:[--nav-height:calc(100%_-_clamp(4rem,15svh,8rem))]",
            standalone
              ? "grid-rows-[minmax(0,1fr)_var(--nav-height)]"
              : "grid-rows-[var(--nav-height)_minmax(0,1fr)]"
          )}
        >
          <aside
            id={navigationId}
            className={cn(
              "min-h-0 shrink-0 max-md:overflow-y-auto max-md:overscroll-contain md:w-52 lg:w-56 xl:w-60",
              standalone && "max-md:row-start-2",
              !mobileOpen && "hidden md:block"
            )}
          >
            {sidebar}
          </aside>
          <div
            data-slot="workspace-content"
            className={cn(
              "min-h-0 min-w-0 flex-1 overflow-hidden rounded-xl bg-workspace-paper shadow-[0_8px_24px_#0004] ring-1 ring-white/8 max-md:relative md:rounded-2xl",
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
              {children}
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
      <Dialog open={workspaceOpen} onOpenChange={setWorkspaceOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New workspace</DialogTitle>
          </DialogHeader>
          <WorkspaceCreateForm />
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(promptRequest)}
        onOpenChange={(open) => {
          if (!open && promptRequest) {
            promptRequest.resolve(null)
            setPromptRequest(null)
          }
        }}
      >
        <DialogContent>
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
              value={promptValue}
              aria-label={promptRequest?.placeholder ?? promptRequest?.title}
              placeholder={promptRequest?.placeholder}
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
    </ActionHost>
  )
}

const WorkspaceCreateForm = () => {
  const [error, submit, pending] = React.useActionState(
    async (_previous: string | null, formData: FormData) => {
      const result = await createWorkspace(formData)
      return result.error
    },
    null
  )

  return (
    <form className="grid gap-3" action={submit}>
      <Input name="name" aria-label="Workspace name" placeholder="Workspace name" required />
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create"}
        </Button>
      </DialogFooter>
    </form>
  )
}
