"use client"

import { Copy01Icon, HistoryIcon, Link01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import * as React from "react"
import { toast } from "sonner"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { copyText } from "@/lib/clipboard"
import { noteLineUrl } from "@/lib/editor-line-links"

export type LineNumberMenuState = {
  line: number
  text: string
  anchor: HTMLElement
}

export const LineNumberMenu = ({
  menu,
  onClose,
  onShowHistory,
}: {
  menu: LineNumberMenuState | null
  onClose: () => void
  onShowHistory?: (menu: LineNumberMenuState) => void
}) => {
  React.useEffect(() => {
    if (!menu) return
    menu.anchor.setAttribute("data-line-menu", "")
    return () => menu.anchor.removeAttribute("data-line-menu")
  }, [menu])

  if (!menu) return null

  const rect = menu.anchor.getBoundingClientRect()
  const copy = async (value: string) => {
    const copied = await copyText(value)
    toast[copied ? "success" : "error"](
      copied ? "Copied to clipboard." : "Could not copy to the clipboard."
    )
  }

  return (
    <DropdownMenu
      key={`${menu.line}:${rect.top}`}
      defaultOpen
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            className="pointer-events-none fixed size-0 overflow-hidden opacity-0"
            style={{
              left: rect.left,
              top: rect.top,
              width: rect.width,
              height: rect.height,
            }}
          />
        }
      />
      <DropdownMenuContent
        anchor={menu.anchor}
        side="right"
        align="start"
        sideOffset={6}
        className="min-w-44"
      >
        <DropdownMenuItem
          onClick={() => {
            void copy(menu.text)
          }}
        >
          <HugeiconsIcon icon={Copy01Icon} aria-hidden="true" />
          Copy text
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            void copy(noteLineUrl(menu.line))
          }}
        >
          <HugeiconsIcon icon={Link01Icon} aria-hidden="true" />
          Copy link
        </DropdownMenuItem>
        {onShowHistory ? (
          <DropdownMenuItem
            onClick={() => {
              onShowHistory(menu)
            }}
          >
            <HugeiconsIcon icon={HistoryIcon} aria-hidden="true" />
            View edit history
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
