import { notFound } from "next/navigation"

import { WorkspaceSettings } from "@/components/workspace-settings"
import { getMembers } from "@/lib/server/queries"

const WorkspaceSettingsPage = async ({
  params,
}: {
  params: Promise<{ workspace: string }>
}) => {
  const { workspace } = await params
  const data = await getMembers(workspace)
  if (!data) notFound()
  return (
    <WorkspaceSettings
      slug={data.workspace.slug}
      name={data.workspace.name}
      kind={data.workspace.kind}
      role={data.workspace.role}
      memberCount={data.members.length}
    />
  )
}

export default WorkspaceSettingsPage
