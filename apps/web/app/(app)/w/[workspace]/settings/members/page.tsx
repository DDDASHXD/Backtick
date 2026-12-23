import { notFound } from "next/navigation"

import { MembersPanel } from "@/components/members-panel"
import { getMembers } from "@/lib/server/queries"

const MembersPage = async ({
  params,
}: {
  params: Promise<{ workspace: string }>
}) => {
  const { workspace } = await params
  const data = await getMembers(workspace)
  if (!data) notFound()
  return (
    <MembersPanel
      slug={data.workspace.slug}
      name={data.workspace.name}
      role={data.workspace.role}
      members={data.members}
      invites={data.invites}
    />
  )
}

export default MembersPage
