import Link from "next/link"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
} from "@/components/ui/breadcrumb"
import { folderChain, quickNotesPath } from "@/lib/paths"
import type { FolderRecord } from "@/lib/types"

export const FolderTrail = ({
  workspace,
  folders,
  folderId,
  quickNote = false,
  leaf,
}: {
  workspace: { slug: string; name: string }
  folders: FolderRecord[]
  folderId: string | null
  quickNote?: boolean
  leaf?: string
}) => {
  const chain = folderChain(folders.filter((folder) => !folder.deletedAt), folderId)
  if (chain.length === 0 && !quickNote && !leaf) return null

  const root = `/w/${workspace.slug}`
  const parts = [
    { href: root, label: workspace.name },
    ...(quickNote ? [{ href: quickNotesPath(workspace.slug), label: "Quick notes" }] : []),
    ...chain.map((folder, index) => ({
      href: `${root}/folder/${chain.slice(0, index + 1).map(({ id }) => id).join("/")}`,
      label: folder.name,
    })),
    ...(leaf ? [{ href: null, label: leaf }] : []),
  ]

  return (
    <Breadcrumb aria-label="Breadcrumb" className="min-w-0">
      <BreadcrumbList className="gap-x-2 gap-y-1">
        {parts.map(({ href, label }, index) => (
          <BreadcrumbItem key={href ?? "current"} className="min-w-0 max-w-full gap-2">
            {index > 0 ? <span aria-hidden="true" className="shrink-0 select-none">/</span> : null}
            {href && index < parts.length - 1 ? (
              <Link
                href={href}
                title={label}
                className="min-w-0 max-w-64 truncate rounded-sm underline decoration-current/40 underline-offset-4 hover:text-foreground hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {label}
              </Link>
            ) : (
              <span aria-current="page" title={label} className="min-w-0 max-w-64 truncate font-semibold text-foreground">
                {label}
              </span>
            )}
          </BreadcrumbItem>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  )
}
