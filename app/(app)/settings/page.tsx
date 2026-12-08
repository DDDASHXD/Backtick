import { redirect } from "next/navigation"

import { PersonalAppearanceSettings } from "@/components/appearance-settings"
import { isThemeMode } from "@/lib/appearance"
import { getInstanceAppearance } from "@/lib/server/appearance"
import { getRenderUser } from "@/lib/server/session"

const AppearancePage = async () => {
  const [user, appearance] = await Promise.all([
    getRenderUser(),
    getInstanceAppearance(),
  ])
  if (!user) redirect("/sign-in")
  return (
    <PersonalAppearanceSettings
      preference={isThemeMode(user.themeMode) ? user.themeMode : "inherit"}
      defaultMode={appearance.defaultMode}
    />
  )
}

export default AppearancePage
