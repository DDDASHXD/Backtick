import { cookies } from "next/headers"
import { redirect } from "next/navigation"

import { ExperimentalsContext } from "@/components/experimentals"
import { readExperimentals } from "@/lib/db"
import { AppAppearance } from "@/components/app-appearance"
import { AppShell } from "@/components/app-shell"
import { resolvePersonalAppearance } from "@/lib/personal-appearance"
import { getInstanceAppearance } from "@/lib/server/appearance"
import { getShellData } from "@/lib/server/queries"
import { getRenderUser } from "@/lib/server/session"
import { sidebarCookieName } from "@/lib/sidebar-preference"
import { lastWorkspaceCookieName } from "@/lib/workspace-preference"

export const dynamic = "force-dynamic"

const AppLayout = async ({ children }: { children: React.ReactNode }) => {
  const [data, cookieStore, user, appearance, experimentals] = await Promise.all([
    getShellData(),
    cookies(),
    getRenderUser(),
    getInstanceAppearance(),
    readExperimentals(),
  ])
  if (!data || !user) redirect("/sign-in")
  return (
    <AppAppearance
      key={data.user.id}
      userId={data.user.id}
      brandColor={appearance.brandColor}
      defaultMode={appearance.defaultMode}
      initialSnapshot={resolvePersonalAppearance(user)}
    >
      <ExperimentalsContext value={experimentals}>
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
      </ExperimentalsContext>
    </AppAppearance>
  )
}

export default AppLayout
