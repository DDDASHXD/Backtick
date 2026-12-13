import { redirect } from "next/navigation"

import { GithubSettings } from "@/components/github-settings"
import { readInstanceGithub } from "@/lib/db"
import { githubSettingsView } from "@/lib/server/github-config"
import { getRenderUser } from "@/lib/server/session"

const AdminGithubPage = async () => {
  const user = await getRenderUser()
  if (user?.role !== "admin") redirect("/settings")
  const github = await readInstanceGithub()
  return <GithubSettings settings={githubSettingsView(github)} />
}

export default AdminGithubPage
