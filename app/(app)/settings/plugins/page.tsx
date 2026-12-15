import { PluginSettings } from "@/components/plugin-settings"
import { getShellData } from "@/lib/server/queries"
export default async function Page() {
  const shell = await getShellData()
  return <PluginSettings admin={shell?.user.role === "admin"} />
}
