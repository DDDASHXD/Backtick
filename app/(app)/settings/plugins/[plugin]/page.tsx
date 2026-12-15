import { PluginSettings } from "@/components/plugin-settings"
export default async function Page({
  params,
}: {
  params: Promise<{ plugin: string }>
}) {
  return <PluginSettings id={(await params).plugin} />
}
