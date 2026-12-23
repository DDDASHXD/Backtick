import { notFound } from "next/navigation"
import { ExtensionSlot } from "@/components/extension-slots"
import { getShellData } from "@/lib/server/queries"

export default async function WorkspaceExtension({
  params,
}: {
  params: Promise<{ workspace: string; extension: string[] }>
}) {
  const { workspace, extension } = await params
  const shell = await getShellData()
  if (!shell?.workspaces.some((item) => item.slug === workspace)) notFound()
  return (
    <ExtensionSlot name={"route:" + extension[0]} segments={extension.slice(1)}>
      <p className="p-6" role="status">
        This workspace route needs an active extension.
      </p>
    </ExtensionSlot>
  )
}
