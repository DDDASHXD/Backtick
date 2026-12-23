import { SharedItems } from "@/components/shared-items"
import { getRenderUser } from "@/lib/server/session"

const SharedPage = async () => {
  const user = await getRenderUser()
  if (!user) return null
  return <SharedItems userId={user._id} />
}

export default SharedPage
