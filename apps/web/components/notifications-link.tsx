"use client"

import { Notification01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { cn } from "cn"
import Link from "next/link"

import { ActionContextMenu, linkActions } from "@/components/action-context-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

export const NotificationsLink = ({
  unread,
  active,
  compact = false,
  className,
  onNavigate,
}: {
  unread: number
  active: boolean
  compact?: boolean
  className?: string
  onNavigate?: () => void
}) => {
  const label = unread ? `Notifications (${unread} unread)` : "Notifications"
  const link = (
    <ActionContextMenu
      trigger={
        compact ? (
          <TooltipTrigger
            delay={350}
            render={
              <Link
                href="/notifications"
                aria-current={active ? "page" : undefined}
                aria-label={label}
                onNavigate={onNavigate}
                className={cn(
                  "relative flex items-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground",
                  "size-11 justify-center",
                  className
                )}
              />
            }
          />
        ) : (
          <Link
            href="/notifications"
            aria-current={active ? "page" : undefined}
            aria-label={label}
            onNavigate={onNavigate}
            className={cn(
              "relative flex items-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground",
              "gap-2.5 px-3 py-2 text-[13px] leading-4 aria-[current=page]:font-medium",
              className
            )}
          />
        )
      }
      actions={linkActions("/notifications", onNavigate)}
    >
      <HugeiconsIcon
        icon={Notification01Icon}
        aria-hidden="true"
        className={cn("size-4 shrink-0", active && "text-sidebar-active-icon")}
      />
      {compact ? null : <span className="flex-1">Notifications</span>}
      {unread > 0 ? (
        <span
          aria-hidden="true"
          className={cn(
            "grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] leading-4 font-medium text-primary-foreground tabular-nums",
            compact && "absolute -top-0.5 -end-0.5"
          )}
        >
          {unread > 99 ? "99+" : unread}
        </span>
      ) : null}
    </ActionContextMenu>
  )

  if (!compact) return link

  return (
    <Tooltip>
      {link}
      <TooltipContent side="inline-end">{label}</TooltipContent>
    </Tooltip>
  )
}
