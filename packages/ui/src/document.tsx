"use client"
import * as React from "react"
import { Share01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { cn } from "@backtick/shared/cn"
import { Button } from "./button"
import { ToggleGroup, ToggleGroupItem } from "./toggle-group"

type Surface = { workspace?: boolean; children: React.ReactNode }
export function DocumentFrame({
  workspace: inWorkspaceHeader = true,
  children,
}: Surface) {
  return (
    <div
      data-slot={
        inWorkspaceHeader ? "workspace-note-editor" : "shared-note-editor"
      }
      className={cn(
        "@container flex h-full min-h-0 flex-col",
        inWorkspaceHeader ? "bg-sidebar" : "bg-workspace-paper",
      )}
    >
      {children}
    </div>
  )
}

export function DocumentTopBar({
  workspace: inWorkspaceHeader = true,
  leading,
  children,
}: Surface & { leading: React.ReactNode }) {
  return (
    <header
      data-slot="note-editor-header"
      className={
        inWorkspaceHeader
          ? "workspace-note-header-frame"
          : "grid shrink-0 gap-1.5 px-4 pt-3 pb-2 @md:px-7 @md:pt-5 @md:pb-3"
      }
    >
      <div
        className={
          inWorkspaceHeader
            ? "workspace-note-header grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1 gap-y-1 px-1.5 py-0 md:gap-x-2 md:px-2 md:py-1.5 md:min-h-11"
            : "flex min-w-0 flex-wrap items-end justify-between gap-x-4 gap-y-1.5"
        }
      >
        {leading}
        <div
          className={cn(
            "flex min-w-0 flex-nowrap items-center gap-1.5",
            inWorkspaceHeader ? "justify-end" : "@md:pb-1",
          )}
        >
          {children}
        </div>
      </div>
    </header>
  )
}

export function DocumentBody({
  workspace: inWorkspaceHeader = true,
  editing = false,
  status,
  children,
}: Surface & { editing?: boolean; status?: React.ReactNode }) {
  return (
    <div className={inWorkspaceHeader ? "relative min-h-0 flex-1" : "contents"}>
      <div
        className={
          inWorkspaceHeader
            ? cn(
                "flex min-h-0 flex-col overflow-hidden rounded-xl bg-workspace-paper md:rounded-2xl",
                editing ? "absolute inset-0 rounded-ee-none" : "h-full",
              )
            : "contents"
        }
      >
        {children}
      </div>
      {status}
    </div>
  )
}

export function ShareButton({
  workspace: inWorkspaceHeader = true,
  onClick,
}: {
  workspace?: boolean
  onClick: () => void
}) {
  return (
    <Button
      size="sm"
      aria-label="Share"
      title="Share"
      className={cn(
        "shrink-0 rounded-full",
        inWorkspaceHeader ? "px-2 @3xl:px-2.5" : "px-2.5",
      )}
      onClick={onClick}
    >
      <HugeiconsIcon icon={Share01Icon} />
      <span
        className={
          inWorkspaceHeader ? "hidden @3xl:inline" : "hidden @sm:inline"
        }
      >
        Share
      </span>
    </Button>
  )
}

export function ViewSwitcher({
  workspace: inWorkspaceHeader = true,
  value,
  options,
  onChange,
  label = "View mode",
}: {
  workspace?: boolean
  value: string
  options: { value: string; label: string; icon: React.ReactNode }[]
  onChange: (value: string) => void
  label?: string
}) {
  return (
    <ToggleGroup
      aria-label={label}
      size="sm"
      spacing={0.5}
      className={cn(
        "shrink-0 p-0.5",
        inWorkspaceHeader ? "bg-sidebar-accent" : "bg-workspace-tile",
      )}
      value={[value]}
      onValueChange={([next]) => next && onChange(next)}
    >
      {options.map((item) => (
        <ToggleGroupItem
          key={item.value}
          value={item.value}
          aria-label={item.label}
          title={item.label}
          className={cn(
            "w-7 px-0 text-muted-foreground data-pressed:text-foreground data-pressed:shadow-sm",
            inWorkspaceHeader
              ? "data-pressed:bg-sidebar-border"
              : "data-pressed:bg-card",
          )}
        >
          {item.icon}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
