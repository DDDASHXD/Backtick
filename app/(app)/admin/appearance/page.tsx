import { redirect } from "next/navigation"

import { AdminAppearanceSettings } from "@/components/appearance-settings"
import { getInstanceAppearance } from "@/lib/server/appearance"
import { getRenderUser } from "@/lib/server/session"

const AdminAppearancePage = async () => {
  const user = await getRenderUser()
  if (user?.role !== "admin") redirect("/settings")
  return <AdminAppearanceSettings appearance={await getInstanceAppearance()} />
}

export default AdminAppearancePage
