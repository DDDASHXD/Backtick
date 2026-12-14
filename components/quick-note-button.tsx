"use client"

import { PlusSignIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import * as React from "react"

import { SidebarRailTooltip } from "@/components/sidebar-rail-tooltip"
import { Button } from "@/components/ui/button"
import { actions } from "@/lib/actions"
import { cn } from "@/lib/utils"

export const QuickNoteButton = ({
  className,
  compact = false,
  size = compact ? "icon-lg" : "sm",
  variant = compact ? "ghost" : "default",
}: Pick<React.ComponentProps<typeof Button>, "className" | "size" | "variant"> & {
  compact?: boolean
}) => {
  const [pending, startTransition] = React.useTransition()
  const button = (
    <Button
      type="button"
      size={size}
      variant={variant}
      className={cn(compact && variant === "ghost" && "workspace-sidebar-icon-button", className)}
      aria-label={compact ? "New quick note" : undefined}
      aria-busy={pending}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await actions.file.newQuickNote()
        })
      }
    >
      <HugeiconsIcon icon={PlusSignIcon} aria-hidden="true" />
      {compact ? null : "New quick note..."}
    </Button>
  )

  return compact ? (
    <SidebarRailTooltip label="New quick note">{button}</SidebarRailTooltip>
  ) : (
    button
  )
}
