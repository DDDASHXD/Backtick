"use client"

import {
  ArrowUpDownIcon,
  DashboardSquare01Icon,
  Edit02Icon,
  File01Icon,
  Folder01Icon,
  HelpCircleIcon,
  SearchIcon,
  Share01Icon,
  UserCircleIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { cn } from "cn"
import * as React from "react"

import { SidebarRailTooltip } from "@/components/sidebar-rail-tooltip"
import { Button } from "@/components/ui/button"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command"
import { actions } from "@/lib/actions"
import {
  commandEntry,
  indexPalette,
  readPaletteHistory,
  rememberPaletteEntry,
  searchPalette,
  workspaceEntries,
  type PaletteCatalogue,
  type PaletteEntry,
} from "@/lib/actions/palette"
import { listActions } from "@/lib/actions/registry"
import { isApplePlatform, shortcutLabel } from "@/lib/actions/shortcuts"
import type { ActionContext } from "@/lib/actions/types"
import { getNoteActionsVersion, subscribeNoteActions } from "@/lib/editor-bridge"
import type { NoteHit } from "@/lib/actions/note-search"
import { paletteNotes } from "@/lib/server/mutations"

const icons = {
  File: File01Icon,
  Edit: Edit02Icon,
  View: ViewIcon,
  Share: Share01Icon,
  Workspace: DashboardSquare01Icon,
  Account: UserCircleIcon,
  Help: HelpCircleIcon,
  Notes: File01Icon,
  Folders: Folder01Icon,
  Workspaces: DashboardSquare01Icon,
} satisfies Record<PaletteEntry["group"], React.ComponentProps<typeof HugeiconsIcon>["icon"]>

const subscribePlatform = () => () => {}

const Key = ({ children }: { children: React.ReactNode }) => (
  <kbd className="inline-flex min-w-5 items-center justify-center rounded border bg-muted/50 px-1 py-0.5 font-sans text-[11px] leading-none font-medium text-muted-foreground">
    {children}
  </kbd>
)

export const CommandPaletteButton = ({
  compact = false,
  className,
}: {
  compact?: boolean
  className?: string
}) => {
  const apple = React.useSyncExternalStore(subscribePlatform, isApplePlatform, () => true)
  const binding = actions.view.commandPalette.shortcut?.[0]
  const shortcut = shortcutLabel(binding, apple)
  const label = `Search (${shortcut})`
  const button = (
    <Button
      variant={compact ? "ghost" : "outline"}
      size={compact ? "icon" : "default"}
      className={cn(!compact && "w-full justify-start gap-2 text-muted-foreground", className)}
      aria-label="Search"
      aria-haspopup="dialog"
      aria-keyshortcuts={
        binding?.key && `${apple ? "Meta" : "Control"}+${binding.key.toUpperCase()}`
      }
      title={compact ? undefined : label}
      onClick={() => actions.view.commandPalette()}
    >
      <HugeiconsIcon icon={SearchIcon} aria-hidden="true" />
      {compact ? null : (
        <>
          <span className="flex-1 text-left">Search...</span>
          <Key>{shortcut}</Key>
        </>
      )}
    </Button>
  )
  return compact ? <SidebarRailTooltip label={label}>{button}</SidebarRailTooltip> : button
}

export const CommandPalette = ({
  context,
  catalogue,
  storageKey,
  onClose,
  onExecute,
}: {
  context: ActionContext
  catalogue?: PaletteCatalogue
  storageKey?: string
  onClose: () => void
  onExecute: (entry: PaletteEntry) => void
}) => {
  const [query, setQuery] = React.useState("")
  const [selected, setSelected] = React.useState("")
  const [history] = React.useState(() => readPaletteHistory(storageKey))
  const [contentSearch, setContentSearch] = React.useState<{
    workspace: string
    query: string
    hits: NoteHit[]
    failed?: boolean
  } | null>(null)

  const inputRef = React.useRef<HTMLInputElement>(null)
  // The CodeMirror bridge and note view can change independently of the shell.
  React.useSyncExternalStore(subscribeNoteActions, getNoteActionsVersion, () => 0)

  const { workspaceSlug } = context
  const search = query.trim()
  const contentWorkspace = catalogue ? workspaceSlug : null
  const response =
    contentSearch?.workspace === contentWorkspace && contentSearch.query === search
      ? contentSearch
      : undefined

  React.useEffect(() => {
    if (!contentWorkspace || search.length < 2) return
    let active = true
    const timer = window.setTimeout(async () => {
      try {
        const hits = await paletteNotes(contentWorkspace, search)
        if (active) setContentSearch({ workspace: contentWorkspace, query: search, hits })
      } catch {
        if (active)
          setContentSearch({ workspace: contentWorkspace, query: search, hits: [], failed: true })
      }
    }, 85)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [contentWorkspace, search])

  const workspaceAction = actions.workspace.openItem
  const targets = React.useMemo(
    () =>
      catalogue && workspaceSlug ? workspaceEntries(catalogue, workspaceSlug, workspaceAction) : [],
    [catalogue, workspaceSlug, workspaceAction]
  )
  const indexedTargets = React.useMemo(() => indexPalette(targets), [targets])
  const commands = listActions()
    .filter((action) => action.palette !== false && action.enabled(context))
    .map(commandEntry)
  const groups = new Map<string, PaletteEntry[]>()

  if (search) {
    const results = searchPalette(
      [...indexPalette(commands), ...indexedTargets],
      search,
      response?.hits
    )
    groups.set("Results", results)
  } else {
    const byId = new Map([...commands, ...targets].map((entry) => [entry.id, entry]))
    const recent = history.flatMap((id) => byId.get(id) ?? [])
    const recentIds = new Set(recent.map((entry) => entry.id))
    if (recent.length) groups.set("Recent", recent)
    for (const entry of commands) {
      if (recentIds.has(entry.id)) continue
      const group = groups.get(entry.group) ?? []
      group.push(entry)
      groups.set(entry.group, group)
    }
    const workspaces = targets
      .filter((entry) => entry.group === "Workspaces" && !recentIds.has(entry.id))
      .sort((a, b) => Number(Boolean(b.currentWorkspace)) - Number(Boolean(a.currentWorkspace)))
      .slice(0, 5)
    if (workspaces.length) groups.set("Workspaces", workspaces)
  }

  const entries = [...groups.values()].flat()
  const active = entries.find((entry) => entry.id === selected) ?? entries[0]
  const execute = (entry: PaletteEntry) => {
    if (!entry.action.enabled(context)) return
    rememberPaletteEntry(storageKey, entry.id)
    onExecute(entry)
  }

  return (
    <CommandDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title="Command palette"
      description="Search and run commands. Use the arrow keys to select a result and Enter to run it."
      className="dark top-[min(12dvh,7rem)] flex max-h-[85dvh] flex-col gap-0 border bg-popover shadow-2xl sm:max-w-2xl"
      initialFocus={inputRef}
      finalFocus={false}
      showCloseButton
    >
      <Command
        label="Search commands"
        shouldFilter={false}
        loop
        vimBindings={false}
        value={active?.id ?? ""}
        onValueChange={setSelected}
        className="min-h-0 p-0! *:data-[slot=command-input-wrapper]:border-b *:data-[slot=command-input-wrapper]:p-2 *:data-[slot=command-input-wrapper]:pr-12 **:data-[slot=input-group]:h-10! **:data-[slot=input-group]:border-transparent **:data-[slot=input-group]:bg-transparent"
      >
        <CommandInput
          ref={inputRef}
          value={query}
          onValueChange={(value) => {
            setQuery(value)
            setSelected("")
          }}
          placeholder={catalogue ? "Search commands, notes, folders…" : "Search commands…"}
          className="min-w-0 text-base"
          spellCheck={false}
          autoComplete="off"
        />
        <CommandList label="Command results" className="min-h-0 max-h-[min(55dvh,26rem)] p-1.5">
          <CommandEmpty role="status" className="px-4 py-10 text-muted-foreground">
            <HugeiconsIcon icon={SearchIcon} aria-hidden="true" className="mx-auto mb-2 size-5" />
            {contentWorkspace && search.length >= 2 && response?.failed ? (
              <p>Note contents unavailable. Try reopening search.</p>
            ) : contentWorkspace && search.length >= 2 && !response?.hits ? (
              <p className="font-medium text-foreground">Searching note contents...</p>
            ) : (
              <>
                <p className="font-medium text-foreground">No matching results</p>
                <p className="mt-1 text-xs">Try a different command, keyword, or title.</p>
              </>
            )}
          </CommandEmpty>
          {[...groups].map(([label, items]) =>
            items.length ? (
              <CommandGroup key={label} heading={label}>
                {items.map((entry) => (
                  <CommandItem
                    key={entry.id}
                    value={entry.id}
                    onSelect={() => execute(entry)}
                    className="min-h-10 gap-2.5 px-2.5 data-selected:bg-primary/10"
                  >
                    <span className="grid size-7 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
                      <HugeiconsIcon
                        icon={icons[entry.group]}
                        aria-hidden="true"
                        className="size-4"
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{entry.title}</span>
                      {entry.excerpt && (
                        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                          {entry.excerpt.before}
                          <mark className="rounded-sm bg-amber-300/20 text-amber-100">
                            {entry.excerpt.match}
                          </mark>
                          {entry.excerpt.after}
                        </span>
                      )}
                    </span>
                    {entry.detail ? (
                      <span className="hidden max-w-[30%] truncate sm:block text-xs text-muted-foreground">
                        {entry.detail}
                      </span>
                    ) : entry.action.shortcut?.[0] ? (
                      <CommandShortcut>
                        <Key>{shortcutLabel(entry.action.shortcut[0])}</Key>
                      </CommandShortcut>
                    ) : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null
          )}
        </CommandList>
      </Command>
      <footer className="flex shrink-0 items-center justify-between gap-3 border-t bg-muted/30 px-3 py-2">
        <span className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:inline-flex">
          <HugeiconsIcon icon={ArrowUpDownIcon} aria-hidden="true" className="size-3.5" />
          Move selection
          <span className="mx-1 text-border">|</span>
          <Key>Esc</Key> Close
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto"
          disabled={!active}
          onClick={() => {
            if (active) execute(active)
          }}
        >
          {active?.args ? "Open result" : "Run command"} <Key>Enter</Key>
        </Button>
      </footer>
    </CommandDialog>
  )
}
