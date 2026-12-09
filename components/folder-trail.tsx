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
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { folderChain, quickNotesPath } from "@/lib/paths"
import type { FolderRecord } from "@/lib/types"

export const FolderTrail = ({
  workspace,
  folders,
  folderId,
  quickNote = false,
  leaf,
  ancestorsOnly = false,
}: {
  workspace: { slug: string; name: string }
  folders: FolderRecord[]
  folderId: string | null
  quickNote?: boolean
  leaf?: string
  ancestorsOnly?: boolean
}) => {
  const chain = folderChain(
    folders.filter((folder) => !folder.deletedAt),
    folderId
  )
  if (chain.length === 0 && !quickNote && !leaf && !ancestorsOnly) return null

  const root = `/w/${workspace.slug}`
  const ancestors = [
    { href: root, label: workspace.name },
    ...(quickNote
      ? [{ href: quickNotesPath(workspace.slug), label: "Quick notes" }]
      : []),
    ...chain.map((folder, index) => ({
      href: `${root}/folder/${chain
        .slice(0, index + 1)
        .map(({ id }) => id)
        .join("/")}`,
      label: folder.name,
    })),
  ]
  const currentLabel = ancestorsOnly ? undefined : leaf || ancestors.pop()?.label || workspace.name
  const hidden = ancestors.length > 3 ? ancestors.slice(1, -1) : []
  const visible = hidden.length
    ? [ancestors[0], null, ancestors[ancestors.length - 1]]
    : ancestors

  return (
    <Breadcrumb aria-label="Breadcrumb" className="min-w-0 max-w-full">
      <BreadcrumbList className={ancestorsOnly ? "flex-nowrap gap-1 text-xs" : "flex-nowrap gap-1.5 sm:gap-2.5"}>
        {visible.map((part, index) => (
          <React.Fragment key={part?.href ?? "overflow"}>
            {part ? (
              <BreadcrumbItem className={ancestorsOnly ? "min-w-0 max-w-56" : "min-w-0 max-w-[25%] sm:max-w-56"}>
                <BreadcrumbLink
                  render={<Link href={part.href} />}
                  title={part.label}
                  className="min-w-0 truncate rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  {part.label}
                </BreadcrumbLink>
              </BreadcrumbItem>
            ) : (
              <BreadcrumbItem className="shrink-0">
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
            {currentLabel || index < visible.length - 1 ? (
              <BreadcrumbSeparator className="shrink-0" />
            ) : null}
          </React.Fragment>
        ))}
        {currentLabel ? (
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
