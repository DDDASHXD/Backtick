"use client"

import { ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import * as React from "react"

import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "./breadcrumb"
import { Button } from "./button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./dropdown-menu"
import { cn } from "@backtick/shared/cn"
import type { FolderRecord } from "@backtick/shared/types"

const quickNotesView = "quick-notes"

const quickNotesPath = (workspaceSlug: string) =>
  `/w/${workspaceSlug}?view=${quickNotesView}`

const sharedRootPath = "/shared"

const sharedItemPath = (
  kind: "folder" | "note",
  id: string,
  accessKey = "direct",
) =>
  accessKey === "direct"
    ? `${sharedRootPath}/${kind}/${id}`
    : `/s/access/${accessKey}/${kind}/${id}`

const folderChain = (folders: FolderRecord[], folderId: string | null) => {
  const byId = new Map(folders.map((folder) => [folder.id, folder]))
  const chain: FolderRecord[] = []
  const seen = new Set<string>()
  let current = folderId ? byId.get(folderId) : undefined
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    chain.push(current)
    current = current.parentId ? byId.get(current.parentId) : undefined
  }
  return chain.reverse()
}

export const EditableNoteTitle = ({
  value,
  placeholder,
  onChange,
}: {
  value: string
  placeholder: string
  onChange: (value: string) => void
}) => {
  const [editing, setEditing] = React.useState(false)
  const [draft, setDraft] = React.useState(value)
  const input = React.useRef<HTMLInputElement>(null)
  const display = value.trim() || placeholder

  React.useEffect(() => {
    if (!editing) return
    const node = input.current
    if (!node) return
    node.focus()
    node.select()
  }, [editing])

  const commit = () => {
    setEditing(false)
    if (draft !== value) onChange(draft)
  }

  if (editing) {
    return (
      <input
        ref={input}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault()
            commit()
          }
          if (event.key === "Escape") {
            event.preventDefault()
            setDraft(value)
            setEditing(false)
          }
        }}
        placeholder={placeholder}
        aria-label="Title"
        className="h-7 w-full min-w-0 rounded-md bg-sidebar-accent px-1.5 text-sm font-medium text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
      />
    )
  }

  return (
    <button
      type="button"
      aria-label="Title"
      title={display}
      onClick={() => {setDraft(value); setEditing(true)}}
      className="max-w-full truncate rounded-sm px-0.5 text-start text-sm font-medium text-foreground hover:bg-sidebar-accent/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring"
    >
      {display}
    </button>
  )
}

export const FolderTrail = ({
  workspace,
  folders,
  folderId,
  quickNote = false,
  leaf,
  title,
  titlePlaceholder = "Untitled",
  onTitleChange,
  variant = "default",
  sharedAccessKey,
}: {
  workspace: { slug: string; name: string }
  folders: FolderRecord[]
  folderId: string | null
  quickNote?: boolean
  leaf?: string
  title?: string
  titlePlaceholder?: string
  onTitleChange?: (value: string) => void
  variant?: "default" | "editor"
  sharedAccessKey?: string
}) => {
  const isEditor = variant === "editor"
  const editableTitle = isEditor && onTitleChange !== undefined
  const chain = folderChain(
    folders.filter((folder) => !folder.deletedAt),
    folderId
  )
  if (chain.length === 0 && !quickNote && !leaf && !isEditor) return null

  const sharedRoot = sharedAccessKey === "direct"
    ? { href: sharedRootPath, label: "Shared with you" }
    : null
  const root = sharedRoot?.href ?? `/w/${workspace.slug}`
  const ancestors = [
    ...(sharedAccessKey
      ? sharedRoot
        ? [sharedRoot]
        : []
      : [{ href: root, label: workspace.name }]),
    ...(!sharedAccessKey && quickNote
      ? [{ href: quickNotesPath(workspace.slug), label: "Quick notes" }]
      : []),
    ...chain.map((folder, index) => ({
      href: sharedAccessKey
        ? sharedItemPath("folder", folder.id, sharedAccessKey)
        : `${root}/folder/${chain
            .slice(0, index + 1)
            .map(({ id }) => id)
            .join("/")}`,
      label: folder.name,
    })),
  ]
  const currentLabel = editableTitle
    ? undefined
    : isEditor
      ? undefined
      : leaf || ancestors.pop()?.label || sharedRoot?.label || workspace.name
  const parent = ancestors.at(-1)
  const hidden = ancestors.length > 3 ? ancestors.slice(1, -1) : []
  const visible = hidden.length
    ? [ancestors[0], null, ancestors[ancestors.length - 1]]
    : ancestors

  return (
    <Breadcrumb aria-label="Breadcrumb" className="flex min-w-0 max-w-full items-center gap-1">
      {isEditor && parent ? (
        <Link
          href={parent.href}
          aria-label={`Back to ${parent.label}`}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-sidebar-foreground outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset md:hidden"
        >
          <HugeiconsIcon icon={ArrowLeft01Icon} className="size-4 rtl:scale-x-[-1]" aria-hidden="true" />
        </Link>
      ) : null}
      <BreadcrumbList className={cn(
        "min-w-0 flex-1 flex-nowrap",
        isEditor ? "gap-1 text-xs" : "gap-1.5 sm:gap-2.5"
      )}>
        {visible.map((part, index) => (
          <React.Fragment key={part?.href ?? "overflow"}>
            {part ? (
              <BreadcrumbItem className={cn(
                "min-w-0",
                isEditor ? "hidden max-w-40 shrink md:inline-flex" : "max-w-[25%] sm:max-w-56"
              )}>
                <BreadcrumbLink
                  render={<Link href={part.href} />}
                  title={part.label}
                  className={cn(
                    "min-w-0 truncate rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2",
                    isEditor && "text-muted-foreground"
                  )}
                >
                  {part.label}
                </BreadcrumbLink>
              </BreadcrumbItem>
            ) : (
              <BreadcrumbItem className={cn("shrink-0", isEditor && "hidden md:inline-flex")}>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label="Show ancestor folders"
                    render={
                      <Button
                        variant="ghost"
                        size="icon"
                        className="-my-1.5 text-muted-foreground"
                      />
                    }
                  >
                    <BreadcrumbEllipsis />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    surface="theme"
                    className="w-64 max-w-[calc(100vw-2rem)]"
                  >
                    {hidden.map(({ href, label }) => (
                      <DropdownMenuItem
                        key={href}
                        label={label}
                        render={<Link href={href} />}
                      >
                        <span className="truncate" title={label}>
                          {label}
                        </span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </BreadcrumbItem>
            )}
            {currentLabel || editableTitle || index < visible.length - 1 ? (
              <BreadcrumbSeparator className={cn(
                "shrink-0",
                isEditor && "hidden text-muted-foreground md:inline-flex"
              )} />
            ) : null}
          </React.Fragment>
        ))}
        {editableTitle ? (
          <BreadcrumbItem className="min-w-0 flex-1">
            <BreadcrumbPage className="min-w-0">
              <EditableNoteTitle
                value={title ?? ""}
                placeholder={titlePlaceholder}
                onChange={onTitleChange}
              />
            </BreadcrumbPage>
          </BreadcrumbItem>
        ) : currentLabel ? (
          <BreadcrumbItem className="min-w-0">
            <BreadcrumbPage title={currentLabel} className="min-w-0 truncate font-medium">
              {currentLabel}
            </BreadcrumbPage>
          </BreadcrumbItem>
        ) : null}
      </BreadcrumbList>
    </Breadcrumb>
  )
}
