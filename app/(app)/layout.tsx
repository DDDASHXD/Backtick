import { redirect } from "next/navigation"

import { AppShell } from "@/components/app-shell"
import { getShellData } from "@/lib/server/queries"

export const dynamic = "force-dynamic"

const AppLayout = async ({ children }: { children: React.ReactNode }) => {
  const data = await getShellData()
  if (!data) redirect("/sign-in")
  return <AppShell data={data}>{children}</AppShell>
}

export default AppLayout
