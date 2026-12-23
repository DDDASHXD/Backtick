import { notFound } from "next/navigation"

import { WorkspaceSettings } from "@/components/workspace-settings"
import { readImageUploadLimit } from "@/lib/db"
import { imageUploadsEnabled } from "@/lib/server/image-storage"
import { getMembers } from "@/lib/server/queries"

const WorkspaceSettingsPage = async ({
  params,
}: {
  params: Promise<{ workspace: string }>
}) => {
  const { workspace } = await params
  const data = await getMembers(workspace)
  if (!data) notFound()
  const [uploadsEnabled, imageUploadLimitMb] = await Promise.all([imageUploadsEnabled(), readImageUploadLimit()])
  return (
    <WorkspaceSettings
      id={data.workspace.id}
      slug={data.workspace.slug}
      name={data.workspace.name}
      kind={data.workspace.kind}
      role={data.workspace.role}
      memberCount={data.members.length}
      bannerUrl={data.workspace.bannerUrl}
      logoUrl={data.workspace.logoUrl}
      uploadsEnabled={uploadsEnabled}
      imageUploadLimitMb={imageUploadLimitMb}
    />
  )
}

export default WorkspaceSettingsPage
