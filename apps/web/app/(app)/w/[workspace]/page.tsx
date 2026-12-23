import { notFound } from "next/navigation"

import { FolderBrowser } from "@/components/folder-browser"
import { getShellData } from "@/lib/server/queries"

const WorkspacePage = async ({
  params,
  searchParams,
}: {
  params: Promise<{ workspace: string }>
  searchParams: Promise<{ view?: string; tag?: string }>
}) => {
  const { workspace } = await params
  const query = await searchParams
  const shell = await getShellData()
  const summary = shell?.workspaces.find((item) => item.slug === workspace)
  const tree = shell?.trees[workspace]
  if (!shell || !summary || !tree) notFound()
  return (
    <FolderBrowser
      workspace={summary}
      userId={shell.user.id}
      folders={tree.folders}
      notes={tree.notes}
      bookmarks={tree.bookmarks}
      folderId={null}
      view={query.view ?? "files"}
      tag={query.tag}
    />
  )
}

export default WorkspacePage
