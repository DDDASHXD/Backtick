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
  variant = "default",
}: {
  workspace: { slug: string; name: string }
  folders: FolderRecord[]
  folderId: string | null
  quickNote?: boolean
  leaf?: string
  variant?: "default" | "editor"
}) => {
  const isEditor = variant === "editor"
  const chain = folderChain(
    folders.filter((folder) => !folder.deletedAt),
    folderId
  )
  if (chain.length === 0 && !quickNote && !leaf && !isEditor) return null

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
  const currentLabel = isEditor ? undefined : leaf || ancestors.pop()?.label || workspace.name
  const parent = ancestors.at(-1)
  const hidden = ancestors.length > 3 ? ancestors.slice(1, -1) : []
  const visible = hidden.length
    ? [ancestors[0], null, ancestors[ancestors.length - 1]]
    : ancestors

  return (
    <Breadcrumb aria-label="Breadcrumb" className="min-w-0 max-w-full">
      {isEditor && parent ? (
        <Link
          href={parent.href}
          aria-label={`Back to ${parent.label}`}
          className="inline-flex size-11 items-center justify-center rounded-full text-sidebar-foreground outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset md:hidden"
        >
          <HugeiconsIcon icon={ArrowLeft01Icon} className="size-4 rtl:scale-x-[-1]" aria-hidden="true" />
        </Link>
      ) : null}
      <BreadcrumbList className={isEditor ? "hidden flex-nowrap gap-1 text-xs md:flex" : "flex-nowrap gap-1.5 sm:gap-2.5"}>
        {visible.map((part, index) => (
          <React.Fragment key={part?.href ?? "overflow"}>
            {part ? (
              <BreadcrumbItem className={isEditor ? "min-w-0 max-w-56" : "min-w-0 max-w-[25%] sm:max-w-56"}>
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
