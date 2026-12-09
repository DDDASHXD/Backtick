"use client"

import {
  Add01Icon,
  ArrowDown01Icon,
  Setting07Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"

import { IdentityAvatar } from "@/components/identity-avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { actions } from "@/lib/actions"
import type { WorkspaceSummary } from "@/lib/types"

export const WorkspacePicker = ({
  workspaces,
  activeSlug,
  onNavigate,
  compact = false,
}: {
  workspaces: WorkspaceSummary[]
  activeSlug: string
  onNavigate?: () => void
  compact?: boolean
}) => {
  const active = workspaces.find(({ slug }) => slug === activeSlug)
  const trigger = (
    <DropdownMenuTrigger
      aria-label={`Select workspace${active ? `: ${active.name}` : ""}`}
      render={
        compact ? (
          <TooltipTrigger
            delay={350}
            render={
              <Button
                variant="ghost"
                size="icon-lg"
                className="workspace-sidebar-icon-button hover:bg-sidebar-accent aria-expanded:bg-sidebar-accent"
              />
            }
          />
        ) : (
          <Button
            variant="ghost"
            size="lg"
            className="h-11 w-full justify-start gap-2.5 rounded-xl px-2 text-start hover:bg-sidebar-accent aria-expanded:bg-sidebar-accent md:h-9 md:px-1.5"
          />
        )
      }
    >
      {active ? (
        <IdentityAvatar
          name={active.name}
          kind="workspace"
          imageUrl={active.logoUrl}
          className={compact ? "size-6" : "md:size-7"}
        />
      ) : null}
      {compact ? null : (
        <>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold leading-tight">
              {active?.name ?? "Workspace"}
            </span>
            <span className="block truncate text-[11px] leading-tight text-muted-foreground">
              {active?.shared ? "Shared workspace" : "Personal workspace"}
            </span>
          </span>
          <HugeiconsIcon
            icon={ArrowDown01Icon}
            className="size-3.5 text-muted-foreground"
            aria-hidden="true"
          />
        </>
      )}
    </DropdownMenuTrigger>
  )
  const menu = (
    <DropdownMenu>
      {trigger}
      <DropdownMenuContent
        surface="theme"
        side={compact ? "inline-end" : "bottom"}
        className="w-72 max-w-[calc(100vw-1.5rem)] rounded-xl bg-popover shadow-lg ring-border"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2.5 py-2 text-sm">
            Select workspace
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {workspaces.map((workspace) => {
            const current = workspace.slug === activeSlug
            return (
              <DropdownMenuItem
                key={workspace.id}
                render={
                  <Link
                    href={`/w/${workspace.slug}`}
                    aria-current={current ? "true" : undefined}
                  />
                }
                onClick={onNavigate}
                className="gap-2.5 rounded-lg px-2.5 py-2"
                label={workspace.name}
              >
                <IdentityAvatar name={workspace.name} kind="workspace" imageUrl={workspace.logoUrl} />
                <span className="min-w-0 flex-1 truncate font-medium">
                  {workspace.name}
                </span>
                {current ? (
                  <HugeiconsIcon
                    icon={Tick02Icon}
                    aria-hidden="true"
                    className="text-brand-accent"
                  />
                ) : null}
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          render={<Link href={`/w/${activeSlug}/settings`} />}
          onClick={onNavigate}
          className="gap-2.5 px-2.5 py-2"
        >
          <HugeiconsIcon icon={Setting07Icon} aria-hidden="true" />
          Workspace settings
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => actions.workspace.create()}
          className="gap-2.5 px-2.5 py-2"
        >
          <HugeiconsIcon icon={Add01Icon} aria-hidden="true" />
          New workspace
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  if (!compact) return menu

  return (
    <Tooltip>
      {menu}
      <TooltipContent side="inline-end">Select workspace</TooltipContent>
    </Tooltip>
  )
}
