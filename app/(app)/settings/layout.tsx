import { redirect } from "next/navigation"
import type * as React from "react"

import { SettingsNavigation } from "@/components/settings-navigation"
import { getShellData } from "@/lib/server/queries"

const SettingsLayout = async ({ children }: { children: React.ReactNode }) => {
  const shell = await getShellData()
  if (!shell) redirect("/sign-in")
  return (
    <SettingsNavigation admin={shell.user.role === "admin"}>
      {children}
    </SettingsNavigation>
  )
}

export default SettingsLayout
