import { notFound } from "next/navigation"

import { FolderBrowser } from "@/components/folder-browser"
import { folderChain } from "@/lib/paths"
import { getShellData } from "@/lib/server/queries"

const FolderPage = async ({
  params,
}: {
  params: Promise<{ workspace: string; path: string[] }>
}) => {
  const { workspace, path } = await params
  const shell = await getShellData()
  const summary = shell?.workspaces.find((item) => item.slug === workspace)
  const tree = shell?.trees[workspace]
  if (!shell || !summary || !tree) notFound()
  const folderId = path.at(-1) ?? null
  const chain = folderChain(
    tree.folders.filter((folder) => !folder.deletedAt),
    folderId
  )
  if (chain.map((folder) => folder.id).join("/") !== path.join("/")) notFound()
  return (
    <FolderBrowser
      workspace={summary}
      userId={shell.user.id}
      folders={tree.folders}
      notes={tree.notes}
      bookmarks={tree.bookmarks}
      folderId={folderId}
      view="files"
    />
  )
}

export default FolderPage
