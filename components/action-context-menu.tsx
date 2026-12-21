"use client"

import { ContextMenu } from "@base-ui/react/context-menu"
import { Copy01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import * as React from "react"
import { toast } from "sonner"

import { DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { copyText } from "@/lib/clipboard"

export type MenuAction = {
  label: string
  icon?: React.ComponentProps<typeof HugeiconsIcon>["icon"]
  disabled?: boolean
  destructive?: boolean
  separatorBefore?: boolean
} & (
  | { submenu: MenuAction[]; href?: never; onSelect?: never }
  | { href: string; newTab?: boolean; onSelect?: () => void }
  | { href?: never; newTab?: never; onSelect: () => void }
)

export const copyAction = (label: string, value: () => string): MenuAction => ({
  label,
  icon: Copy01Icon,
  onSelect: () => {
    void copyText(value()).then((copied) => {
      if (copied) toast.success("Copied to clipboard.")
      else toast.error("Could not copy to the clipboard.")
    })
  },
})

export const linkActions = (href: string, onNavigate?: () => void): MenuAction[] => [
  { label: "Open", href, onSelect: onNavigate },
  { label: "Open in new tab", href, newTab: true },
  copyAction("Copy link", () => new URL(href, window.location.origin).href),
]

// ContextMenu and DropdownMenu share the same Base UI item primitives.
export const ActionMenuItems = ({ actions }: { actions: MenuAction[] }) =>
  actions.map((action, index) => (
    <React.Fragment key={action.href ? `${action.label}:${action.href}` : action.label}>
      {action.separatorBefore && index > 0 ? <DropdownMenuSeparator /> : null}
      {"submenu" in action ? (
        <DropdownMenuSub>
          <DropdownMenuSubTrigger disabled={action.disabled}>
            {action.icon && <HugeiconsIcon icon={action.icon} aria-hidden="true" />}
            {action.label}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-max min-w-44">
            <ActionMenuItems actions={action.submenu} />
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      ) : <DropdownMenuItem
        disabled={action.disabled}
        variant={action.destructive ? "destructive" : "default"}
        render={
          action.href ? (
            <Link
              href={action.href}
              target={action.newTab ? "_blank" : undefined}
              rel={action.newTab ? "noopener noreferrer" : undefined}
              onNavigate={action.onSelect}
            />
          ) : undefined
        }
        onClick={action.href ? undefined : action.onSelect}
      >
        {action.icon ? <HugeiconsIcon icon={action.icon} aria-hidden="true" /> : null}
        {action.label}
      </DropdownMenuItem>}
    </React.Fragment>
  ))

export const ActionContextMenu = ({
  actions,
  trigger,
  children,
}: {
  actions: MenuAction[]
  trigger: React.ReactElement
  children?: React.ReactNode
}) => {
  const keyboardTarget = React.useRef<HTMLElement | null>(null)

  if (!actions.length) {
    return children === undefined ? trigger : React.cloneElement(trigger, undefined, children)
  }

  return (
    <ContextMenu.Root
      onOpenChange={(open, details) => {
        if (open && details.event.type !== "contextmenu") keyboardTarget.current = null
      }}
    >
      <ContextMenu.Trigger
        render={trigger}
        data-slot="context-menu-trigger"
        aria-keyshortcuts="Shift+F10"
        onContextMenu={(event) => {
          if (event.target instanceof Node && !event.currentTarget.contains(event.target)) {
            event.preventBaseUIHandler()
            return
          }
          if (event.nativeEvent.isTrusted) keyboardTarget.current = null
        }}
        onKeyDown={(event) => {
          if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return
          const target = event.target
          if (!(target instanceof HTMLElement) || !event.currentTarget.contains(target)) return

          event.preventDefault()
          event.stopPropagation()
          keyboardTarget.current = target
          const bounds = target.getBoundingClientRect()
          target.dispatchEvent(
            new MouseEvent("contextmenu", {
              bubbles: true,
              cancelable: true,
              button: 2,
              clientX: bounds.left + Math.min(bounds.width / 2, 24),
              clientY: bounds.bottom,
            })
          )
        }}
      >
        {children}
      </ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Positioner className="isolate z-50 outline-none" sideOffset={4}>
          <ContextMenu.Popup
            data-slot="context-menu-content"
            className="dark relative max-h-(--available-height) max-w-(--available-width) min-w-44 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-lg popup-surface p-1 text-popover-foreground ring-1 ring-foreground/10 outline-none duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:overflow-hidden data-closed:fade-out-0 data-closed:zoom-out-95 animate-none! **:data-[slot$=-item]:focus:bg-foreground/10 **:data-[slot$=-item]:data-highlighted:bg-foreground/10 **:data-[slot$=-separator]:bg-foreground/5 **:data-[variant=destructive]:focus:bg-foreground/10! **:data-[variant=destructive]:text-accent-foreground! **:data-[variant=destructive]:**:text-accent-foreground!"
            finalFocus={() => {
              const target = keyboardTarget.current
              keyboardTarget.current = null
              return target?.isConnected ? target : true
            }}
          >
            <ActionMenuItems actions={actions} />
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  )
}
