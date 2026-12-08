import { cookies } from "next/headers"
import { redirect } from "next/navigation"

import { AppAppearance } from "@/components/app-appearance"
import { AppShell } from "@/components/app-shell"
import { resolveThemeMode } from "@/lib/appearance"
import { getInstanceAppearance } from "@/lib/server/appearance"
import { getShellData } from "@/lib/server/queries"
import { getRenderUser } from "@/lib/server/session"
import { sidebarCookieName } from "@/lib/sidebar-preference"
import { lastWorkspaceCookieName } from "@/lib/workspace-preference"

export const dynamic = "force-dynamic"

const AppLayout = async ({ children }: { children: React.ReactNode }) => {
  const [data, cookieStore, user, appearance] = await Promise.all([
    getShellData(),
    cookies(),
    getRenderUser(),
    getInstanceAppearance(),
  ])
  if (!data || !user) redirect("/sign-in")
  return (
    <AppAppearance
      brandColor={appearance.brandColor}
      mode={resolveThemeMode(user.themeMode, appearance.defaultMode)}
    >
      <AppShell
        data={data}
        initialSidebarCollapsed={
          cookieStore.get(sidebarCookieName)?.value === "collapsed"
        }
        initialWorkspaceId={
          cookieStore.get(lastWorkspaceCookieName(data.user.id))?.value
        }
      >
        {children}
      </AppShell>
    </AppAppearance>
  )
}

export default AppLayout
