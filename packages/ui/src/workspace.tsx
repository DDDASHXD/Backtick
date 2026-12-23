"use client"
import * as React from "react"
import Link from "next/link"
import {
  Bookmark01Icon,
  File01Icon,
  Folder01Icon,
  Globe02Icon,
  MoreHorizontalIcon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  ActionContextMenu,
  ActionMenuItems,
  type MenuAction,
} from "./action-context-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip"
import { Button } from "./button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "./dropdown-menu"
import { cn } from "@backtick/shared/cn"
import type { NoteRecord } from "@backtick/shared/types"

export function WorkspacePage({
  title,
  trail,
  actions,
  children,
}: {
  title: string
  trail?: React.ReactNode
  actions?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="workspace-page @container">
      <div className="workspace-page-inner min-h-full">
        <WorkspaceHeader>
          <div className="grid min-w-0 gap-2">
            {trail}
            <h1 className="workspace-title wrap-anywhere">{title}</h1>
          </div>
          {actions}
        </WorkspaceHeader>
        {children}
      </div>
    </div>
  )
}
export function WorkspaceHeader({ children }: { children: React.ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-3 @xl:mb-9">
      {children}
    </header>
  )
}
export function WorkspaceToolbar({ children }: { children: React.ReactNode }) {
  return (
    <div className="@container/toolbar mb-6 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
      {children}
    </div>
  )
}
export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-workspace-tile px-4 py-3 text-sm text-muted-foreground">
      {children}
    </div>
  )
}
export const SectionHeading = ({
  icon,
  label,
  count,
  createLabel,
  onCreate,
}: {
  icon?: React.ReactNode
  label: string
  count: number
  createLabel?: string
  onCreate?: () => unknown
}) => {
  const [pending, startTransition] = React.useTransition()
  return (
    <div className="group/heading flex w-fit min-w-0 max-w-full items-start">
      <h2 className="flex min-w-0 items-start gap-2 text-sm font-semibold">
        {icon && (
          <span
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-muted-foreground [&_svg]:size-4"
          >
            {icon}
          </span>
        )}
        <span className="wrap-anywhere">{label}</span>
        <span className="mt-px shrink-0 text-xs font-normal text-muted-foreground tabular-nums">
          {count}
        </span>
      </h2>
      {onCreate && (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="-my-0.5 ml-1 shrink-0 text-muted-foreground transition-opacity [@media(hover:hover)]:opacity-0 group-hover/heading:opacity-100 focus-visible:opacity-100"
                aria-label={createLabel}
                aria-busy={pending}
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    await onCreate()
                  })
                }
              />
            }
          >
            <HugeiconsIcon icon={PlusSignIcon} aria-hidden="true" />
          </TooltipTrigger>
          <TooltipContent>{createLabel}</TooltipContent>
        </Tooltip>
      )}
    </div>
  )
}

export const CardMenu = ({
  title,
  actions,
}: {
  title: string
  actions: MenuAction[]
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      render={
        <Button
          variant="ghost"
          size="icon-sm"
          className="relative z-10 rounded-full text-muted-foreground"
          aria-label={`Actions for ${title}`}
        />
      }
    >
      <HugeiconsIcon icon={MoreHorizontalIcon} />
    </DropdownMenuTrigger>
    <DropdownMenuContent className="min-w-44">
      <ActionMenuItems actions={actions} />
    </DropdownMenuContent>
  </DropdownMenu>
)

export const FolderCard = ({
  href,
  title,
  meta,
  site,
  onManageSite,
  menuActions,
}: {
  href?: string
  title: string
  meta: string
  site: boolean
  onManageSite?: () => void
  menuActions: MenuAction[]
}) => (
  <ActionContextMenu
    trigger={
      <div className="relative flex min-h-16 min-w-0 items-center gap-3 rounded-xl bg-workspace-tile/75 px-3 py-2.5 transition-colors focus-within:bg-workspace-tile hover:bg-workspace-tile" />
    }
    actions={menuActions}
  >
    {href ? (
      <Link
        href={href}
        className="absolute inset-0 rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-2"
        aria-label={title}
      />
    ) : null}
    <span className="pointer-events-none relative flex size-9 shrink-0 items-center justify-center rounded-xl bg-workspace-paper text-workspace-accent">
      <HugeiconsIcon
        icon={Folder01Icon}
        aria-hidden="true"
        className="size-4"
      />
    </span>
    <div className="pointer-events-none relative min-w-0 flex-1">
      <p className="truncate text-sm font-semibold">{title}</p>
      {onManageSite ? (
        <button
          type="button"
          onClick={onManageSite}
          aria-label={`Manage site for ${title}: ${meta}`}
          className="pointer-events-auto mt-1 flex max-w-full items-center gap-1 rounded-xs text-xs text-muted-foreground hover:underline focus-visible:outline-ring"
        >
          <HugeiconsIcon
            icon={Globe02Icon}
            aria-hidden="true"
            className="size-3 shrink-0"
          />
          <span className="truncate">{meta}</span>
        </button>
      ) : (
        <span className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
          {site ? (
            <HugeiconsIcon
              icon={Globe02Icon}
              aria-hidden="true"
              className="size-3 shrink-0"
            />
          ) : null}
          <span className="truncate">{meta}</span>
        </span>
      )}
    </div>
    <CardMenu title={title} actions={menuActions} />
  </ActionContextMenu>
)

const noteDate = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
})

export const DocumentCard = ({
  children,
  note,
  href,
  bookmarked,
  isList,
  showCreated,
  menuActions,
}: {
  children?: React.ReactNode
  note: Pick<
    NoteRecord,
    "id" | "title" | "tags" | "createdAt" | "updatedAt" | "published"
  >
  href?: string
  bookmarked: boolean
  isList: boolean
  showCreated: boolean
  menuActions: MenuAction[]
}) => {
  const date = showCreated ? note.createdAt : note.updatedAt
  return (
    <ActionContextMenu
      trigger={
        <div
          className={cn(
            "relative flex min-w-0 rounded-xl border border-border/55 bg-workspace-tile/55 transition-colors focus-within:bg-workspace-tile hover:bg-workspace-tile",
            isList
              ? "items-center gap-3 px-3 py-2"
              : "min-h-36 flex-col gap-2.5 p-3.5",
          )}
        />
      }
      actions={menuActions}
    >
      {href ? (
        <Link
          href={href}
          className="absolute inset-0 rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-2"
          data-document-id={note.id}
          aria-label={note.title}
          title={note.title}
        />
      ) : null}
      <div
        className={cn(
          "flex shrink-0 items-center justify-between",
          !isList && "-mt-0.5 -me-0.5",
        )}
      >
        <span className="pointer-events-none relative flex size-8 items-center justify-center rounded-lg bg-workspace-paper text-muted-foreground">
          <HugeiconsIcon
            icon={File01Icon}
            aria-hidden="true"
            className="size-4"
          />
        </span>
        {!isList ? <CardMenu title={note.title} actions={menuActions} /> : null}
      </div>
      <div
        className={cn(
          "pointer-events-none relative flex min-w-0 flex-1 flex-col gap-2",
          isList &&
            "gap-1 @lg/browser:flex-row @lg/browser:items-center @lg/browser:justify-between @lg/browser:gap-3",
        )}
      >
        <div className="min-w-0 space-y-1.5">
          <p
            className={cn(
              "line-clamp-2 text-sm font-semibold wrap-anywhere",
              isList && "@lg/browser:line-clamp-1",
            )}
          >
            {children ?? note.title}
          </p>
          <TagList tags={note.tags} />
        </div>
        <div
          className={cn(
            "flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground",
            isList ? "@lg/browser:shrink-0" : "mt-auto pt-1.5",
          )}
        >
          <time dateTime={date}>
            <span className="sr-only">
              {showCreated ? "Created " : "Updated "}
            </span>
            {noteDate.format(new Date(date))}
          </time>
          {note.published ? (
            <span className="inline-flex items-center gap-1">
              <HugeiconsIcon
                icon={Globe02Icon}
                aria-hidden="true"
                className="size-3.5"
              />
              Published
            </span>
          ) : null}
          {bookmarked ? (
            <span>
              <HugeiconsIcon
                icon={Bookmark01Icon}
                aria-hidden="true"
                className="size-3.5"
              />
              <span className="sr-only">Bookmarked</span>
            </span>
          ) : null}
        </div>
      </div>
      {isList ? <CardMenu title={note.title} actions={menuActions} /> : null}
    </ActionContextMenu>
  )
}

export function TagList({ tags: values }: { tags: string[] }) {
  const tags = [...new Set(values)]
  return tags.length ? (
    <div className="flex min-w-0 flex-wrap items-center gap-1">
      {tags.slice(0, 3).map((tag) => (
        <span
          key={tag}
          className="max-w-[min(100%,8rem)] truncate rounded-full bg-workspace-chip px-2 py-0.5 text-[11px] font-medium"
        >
          {tag}
        </span>
      ))}
      {tags.length > 3 ? (
        <span className="text-[11px] text-muted-foreground tabular-nums">
          +{tags.length - 3}
          <span className="sr-only"> more tags</span>
        </span>
      ) : null}
    </div>
  ) : null
}
