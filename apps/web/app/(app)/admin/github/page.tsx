import { redirect } from "next/navigation"

import { GithubSettings } from "@/components/github-settings"
import { readExperimentals, readInstanceGithub } from "@/lib/db"
import { githubSettingsView } from "@/lib/server/github-config"
import { getRenderUser } from "@/lib/server/session"

const AdminGithubPage = async () => {
  const user = await getRenderUser()
  if (user?.role !== "admin") redirect("/settings")
  if (!(await readExperimentals()).github) redirect("/admin/experimentals")
  const github = await readInstanceGithub()
  return <GithubSettings settings={githubSettingsView(github)} />
}

export default AdminGithubPage
