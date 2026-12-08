"use client"

import { unstable_rethrow } from "next/navigation"
import * as React from "react"
import { flushSync } from "react-dom"

import { CommandPalette } from "@/components/command-palette"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { PaletteCatalogue, PaletteEntry } from "@/lib/actions/palette"
import { bindActionHost, getActionHost, listActions } from "@/lib/actions/registry"
import { isTypingTarget, matchingShortcutActions, shortcutLabel } from "@/lib/actions/shortcuts"
import type { Action, ActionContext } from "@/lib/actions/types"
import { getNoteUi } from "@/lib/editor-bridge"

export type ActionHostValue = Omit<ActionContext, "ui"> & {
  ui: Omit<
    ActionContext["ui"],
    "commandPaletteOpen" | "openCommandPalette" | "closeCommandPalette" | "openShortcuts"
  >
}

const executeAction = (context: ActionContext, action: Action, args: unknown[] = []) => {
  if (!action.enabled(context)) return
  const showError = (error: unknown) => {
    unstable_rethrow(error)
    context.ui.toast(`Could not run “${action.name}”. Try again.`)
  }
  try {
    void Promise.resolve(action(...args)).catch(showError)
  } catch (error) {
    showError(error)
  }
}

export const ActionHost = ({
  value,
  children,
  catalogue,
  historyKey,
}: {
  value: ActionHostValue
  children: React.ReactNode
  catalogue?: PaletteCatalogue
  historyKey?: string
}) => {
  const [paletteOpen, setPaletteOpen] = React.useState(false)
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false)
  const returnFocus = React.useRef<HTMLElement | null>(null)
  const closePalette = React.useCallback(() => setPaletteOpen(false), [])
  const openPalette = React.useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      returnFocus.current = document.activeElement
    }
    setPaletteOpen(true)
  }, [])
  const context = React.useMemo<ActionContext>(
    () => ({
      ...value,
      ui: {
        ...value.ui,
        commandPaletteOpen: paletteOpen,
        overlayOpen: value.ui.overlayOpen || shortcutsOpen,
        openCommandPalette: openPalette,
        closeCommandPalette: closePalette,
        openShortcuts: () => setShortcutsOpen(true),
      },
    }),
    [closePalette, openPalette, paletteOpen, shortcutsOpen, value]
  )
  React.useLayoutEffect(() => {
    bindActionHost(context)
    return () => {
      if (getActionHost() === context) bindActionHost(null)
    }
  }, [context])

  React.useLayoutEffect(() => {
    if (paletteOpen) return
    const target = returnFocus.current
    returnFocus.current = null
    if (target?.isConnected) target.focus({ preventScroll: true })
  }, [paletteOpen])

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return
      const current = getActionHost()
      if (!current) return
      const overlayOpen = current.ui.overlayOpen || getNoteUi(current.noteId)?.overlayOpen
      const matches = matchingShortcutActions(event, listActions())
      const palette = matches.find((action) => action.id === "view.commandPalette")
      if (palette?.enabled(current)) {
        if (overlayOpen && !current.ui.commandPaletteOpen) return
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) executeAction(current, palette)
        return
      }
      if (isTypingTarget(event.target)) return
      if (current.ui.commandPaletteOpen || overlayOpen || !matches.length) return
      event.preventDefault()
      event.stopPropagation()
      const action = matches.find((item) => item.enabled(current))
      if (action && !event.repeat) executeAction(current, action)
    }
    window.addEventListener("keydown", onKeyDown, true)
    return () => window.removeEventListener("keydown", onKeyDown, true)
  }, [])

  const runFromPalette = ({ action, args }: PaletteEntry) => {
    // Close the dialog before actions move focus or open another overlay. Keep picker
    // actions in the same user gesture so browsers allow the native file chooser.
    flushSync(closePalette)
    const current = getActionHost()
    if (current) executeAction(current, action, args)
  }

  return (
    <>
      {children}
      {paletteOpen ? (
        <CommandPalette
          context={context}
          catalogue={catalogue}
          storageKey={historyKey}
          onClose={closePalette}
          onExecute={runFromPalette}
        />
      ) : null}
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} context={context} />
    </>
  )
}

const ShortcutsDialog = ({
  open,
  onOpenChange,
  context,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  context: ActionContext
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[80dvh] overflow-auto">
      <DialogHeader>
        <DialogTitle>Keyboard shortcuts</DialogTitle>
        <DialogDescription>Open the command palette to find and run actions.</DialogDescription>
      </DialogHeader>
      <dl className="grid gap-2">
        {listActions()
          .filter((action) => action.shortcut?.length && action.enabled(context))
          .map((action) => (
            <div key={action.id} className="flex items-center justify-between gap-3 text-sm">
              <dt>{action.name}</dt>
              <dd className="text-right text-muted-foreground">
                {action.shortcut?.map((binding) => shortcutLabel(binding)).join(" / ")}
              </dd>
            </div>
          ))}
      </dl>
    </DialogContent>
  </Dialog>
)
