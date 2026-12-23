"use client"
import * as React from "react"
import { Button } from "./button"
import { cn } from "@backtick/shared/cn"

export function Toolbar({
  label,
  children,
  className,
}: {
  label: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "flex shrink-0 flex-wrap items-center gap-1.5 px-3 pb-2 @md:px-6 @md:pb-3",
        className,
      )}
    >
      {children}
    </div>
  )
}
export function ToolbarGroup({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center rounded-full bg-workspace-tile p-0.5">
      {children}
    </div>
  )
}
export function ToolbarButton({
  label,
  ...props
}: {
  label: string
  children: React.ReactNode
  disabled?: boolean
  onMouseDown?: React.MouseEventHandler<HTMLButtonElement>
  onClick: () => void
}) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      className="rounded-full text-muted-foreground"
      aria-label={label}
      title={label}
      {...props}
    />
  )
}
