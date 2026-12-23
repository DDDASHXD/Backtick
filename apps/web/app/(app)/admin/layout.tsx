import { redirect } from "next/navigation"
import type * as React from "react"

import { SettingsNavigation } from "@/components/settings-navigation"
import { getRenderUser } from "@/lib/server/session"

const AdminLayout = async ({ children }: { children: React.ReactNode }) => {
  const user = await getRenderUser()
  if (!user) redirect("/sign-in")
  if (user.role !== "admin") redirect("/settings")
  return <SettingsNavigation admin>{children}</SettingsNavigation>
}

export default AdminLayout
