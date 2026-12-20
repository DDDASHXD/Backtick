import { SharedItems } from "@/components/shared-items"
import { getRenderUser } from "@/lib/server/session"
import { grants, grantContext } from "@/lib/server/grants"
export default async function Shared() {
  const user = await getRenderUser()
  if (!user) return null
  const ids = await (
    await grants()
  ).distinct("workspaceId", { recipient: user._id })
  return (
    <SharedItems workspaces={ids} context={grantContext()} userId={user._id} />
  )
}
