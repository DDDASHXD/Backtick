import { redirect } from "next/navigation"

const MembersPage = async ({
  params,
}: {
  params: Promise<{ workspace: string }>
}) => {
  const { workspace } = await params
  redirect(`/w/${encodeURIComponent(workspace)}/settings/members`)
}

export default MembersPage
