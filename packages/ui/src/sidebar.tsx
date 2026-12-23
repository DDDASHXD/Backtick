"use client"
import * as React from "react"
import { cn } from "@backtick/shared/cn"
import { Button } from "./button"
export const navigationRow =
  "group flex items-center gap-2.5 rounded-full py-2 text-[13px] leading-4 text-muted-foreground outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium aria-[current=page]:text-sidebar-accent-foreground md:min-h-9"
export const navigationIcon =
  "size-4 shrink-0 group-aria-[current=page]:text-sidebar-active-icon"

export function Sidebar({
  label,
  children,
  header,
  footer,
}: {
  label: string
  children: React.ReactNode
  header?: React.ReactNode
  footer?: React.ReactNode
}) {
  return (
    <nav
      aria-label={label}
      className="workspace-navigation flex h-full min-h-0 flex-col gap-2 bg-sidebar p-2"
    >
      {header}
      <div className="min-h-0 flex-1 overflow-auto">{children}</div>
      {footer}
    </nav>
  )
}
export function SidebarItem({
  active,
  label,
  icon,
  count,
  onClick,
}: {
  active?: boolean
  label: string
  icon?: React.ReactNode
  count?: number
  onClick: () => void
}) {
  return (
    <Button
      variant="ghost"
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={cn(
        navigationRow,
        "w-full justify-start px-3 text-start font-normal",
      )}
    >
      {icon && <span className={navigationIcon}>{icon}</span>}
      <span className="flex-1 truncate">{label}</span>
      {count !== undefined && (
        <span className="text-[11px] tabular-nums text-muted-foreground">
          {count}
        </span>
      )}
    </Button>
  )
}
