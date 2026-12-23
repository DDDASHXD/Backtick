import { notFound } from "next/navigation"
import { getShellData } from "@/lib/server/queries"
import { WorkspaceView } from "@/components/plugin-workspace"
export default async function Page({
  params,
}: {
  params: Promise<{ workspace: string; plugin: string }>
}) {
  const { workspace, plugin } = await params
  const shell = await getShellData()
  if (!shell?.workspaces.some((w) => w.slug === workspace)) notFound()
  return <WorkspaceView id={plugin} slug={workspace} />
}
