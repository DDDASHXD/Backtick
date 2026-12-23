import { redirect } from "next/navigation"

import {
  DeveloperSettings,
  type DeveloperWorkspaceOption,
} from "@/components/developer-settings"
import { mcpResourceForOrigin } from "@/lib/public-origin"
import { publicOriginFromHeaders } from "@/lib/mcp/resource"
import { listApiTokensForUser } from "@/lib/server/api-tokens"
import { consentWorkspaces, listMcpConnections } from "@/lib/server/oauth"
import { getShellData } from "@/lib/server/queries"
import { getCurrentUser } from "@/lib/server/session"
import { listWebhooksForUser } from "@/lib/server/webhooks"

const DeveloperPage = async () => {
  const [shell, user, origin] = await Promise.all([
    getShellData(),
    getCurrentUser(),
    publicOriginFromHeaders(),
  ])
  if (!shell || !user) redirect("/sign-in")
  const [tokens, webhooks, connections, options] = await Promise.all([
    listApiTokensForUser(user._id),
    listWebhooksForUser(user),
    listMcpConnections(user),
    consentWorkspaces(user),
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
      mcpAccess={{ connections, options }}
      tokens={tokens}
      webhooks={webhooks}
      workspaces={workspaces}
      mcpUrl={mcpResourceForOrigin(origin)}
    />
  )
}

export default DeveloperPage
