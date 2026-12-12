import { redirect } from "next/navigation"

import {
  DeveloperSettings,
  type DeveloperWorkspaceOption,
} from "@/components/developer-settings"
import { mcpResourceUrl } from "@/lib/mcp/resource"
import { listApiTokensForUser } from "@/lib/server/api-tokens"
import { getShellData } from "@/lib/server/queries"
import { getCurrentUser } from "@/lib/server/session"
import { listWebhooksForUser } from "@/lib/server/webhooks"

const DeveloperPage = async () => {
  const [shell, user] = await Promise.all([getShellData(), getCurrentUser()])
  if (!shell || !user) redirect("/sign-in")
  const [tokens, webhooks] = await Promise.all([
    listApiTokensForUser(user._id),
    listWebhooksForUser(user),
  ])
  const workspaces: DeveloperWorkspaceOption[] = shell.workspaces
    .filter((workspace) => workspace.role === "owner" || workspace.role === "admin")
    .map((workspace) => ({
      slug: workspace.slug,
      name: workspace.name,
      role: workspace.role,
      folders: (shell.trees[workspace.slug]?.folders ?? [])
        .filter((folder) => !folder.deletedAt)
        .map((folder) => ({
          id: folder.id,
          name: folder.name,
          parentId: folder.parentId,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }))

  return (
    <DeveloperSettings
      tokens={tokens}
      webhooks={webhooks}
      workspaces={workspaces}
      mcpUrl={mcpResourceUrl()}
    />
  )
}

export default DeveloperPage
