import { cookies } from "next/headers"
import { redirect } from "next/navigation"

import { AppShell } from "@/components/app-shell"
import { getShellData } from "@/lib/server/queries"
import { sidebarCookieName } from "@/lib/sidebar-preference"

export const dynamic = "force-dynamic"

const AppLayout = async ({ children }: { children: React.ReactNode }) => {
  const [data, cookieStore] = await Promise.all([getShellData(), cookies()])
  if (!data) redirect("/sign-in")
  return (
    <AppShell
      data={data}
      initialSidebarCollapsed={cookieStore.get(sidebarCookieName)?.value === "collapsed"}
    >
      {children}
    </AppShell>
  )
}

export default AppLayout
