import type * as React from "react"

import { SettingsNavigation } from "@/components/settings-navigation"

const WorkspaceSettingsLayout = async ({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ workspace: string }>
}) => {
  const { workspace } = await params
  return (
    <SettingsNavigation workspace={workspace}>{children}</SettingsNavigation>
  )
}

export default WorkspaceSettingsLayout
