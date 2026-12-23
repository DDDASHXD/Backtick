"use client"

import { useSyncExternalStore } from "react"
import {clientHooks} from "./extension-slots"
import { PlusSignIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
  ActionContextMenu,
  ActionMenuItems,
} from "@/components/action-context-menu"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { createFileActions } from "@/lib/workspace-menu-actions"

export const NewMenu = ({
  className,
  size = "sm",
}: {
  className?: string
  size?: "sm" | "default"
}) => {
  useSyncExternalStore(clientHooks.subscribe,clientHooks.snapshot,()=>0)
  const menu = clientHooks.run("new.items",createFileActions()) as ReturnType<typeof createFileActions>
  return (
    <ActionContextMenu trigger={<div />} actions={menu}>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="New"
          render={<Button size={size} className={className} />}
        >
          <HugeiconsIcon icon={PlusSignIcon} aria-hidden="true" />
          <span className="hidden @min-[18rem]/toolbar:inline">New</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <ActionMenuItems actions={menu} />
        </DropdownMenuContent>
      </DropdownMenu>
    </ActionContextMenu>
  )
}
