import { createMcpHandler, withMcpAuth } from "mcp-handler"

import { oid, users } from "@/lib/db"
import { registerBacktickTools } from "@/lib/mcp/register"
import { publicProtectedResourceMetadataUrl } from "@/lib/mcp/resource"
import { NOTES_READ, parseScopes } from "@/lib/mcp/scopes"
import { verifyMcpBearerToken } from "@/lib/server/bearer"
import { validWorkspaceIds } from "@/lib/server/oauth"
import { runAsUser } from "@/lib/server/request-user"

const mcpHandler = createMcpHandler(
  (server) => {
    registerBacktickTools(server)
  },
  {
    serverInfo: {
      name: "backtick",
      version: "0.1.0",
    },
  },
)

const authenticatedHandler = withMcpAuth(
  async (request) => {
    const authInfo = request.auth
    const userId = authInfo?.extra?.userId
    const challenge = `Bearer resource_metadata="${publicProtectedResourceMetadataUrl(request)}", scope="${NOTES_READ}"`
    const ids = authInfo?.extra?.workspaceIds
    const workspaceIds = authInfo?.extra?.kind === "api_token"
      ? undefined
      : validWorkspaceIds(ids) ? ids : null
    if (typeof userId !== "string" || workspaceIds === null) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: {
          "WWW-Authenticate": challenge,
          "Content-Type": "application/json",
        },
      })
    }
    const userObject = oid(userId)
    const user = userObject
      ? await (await users()).findOne({ _id: userObject, disabled: { $ne: true } })
      : null
    if (!user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: {
          "WWW-Authenticate": challenge,
          "Content-Type": "application/json",
        },
      })
    }
    const scopes = parseScopes((authInfo?.scopes ?? []).join(" "))
    return runAsUser({ user, scopes, workspaceIds }, () => mcpHandler(request))
  },
  verifyMcpBearerToken,
  {
    required: true,
    resourceMetadataPath: "/.well-known/oauth-protected-resource",
    requiredScopes: [NOTES_READ],
    // Omit resourceUrl so mcp-handler uses X-Forwarded-Host / request origin.
  },
)

export const GET = authenticatedHandler
export const POST = authenticatedHandler
export const DELETE = authenticatedHandler

export const OPTIONS = () =>
  new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, MCP-Protocol-Version, Accept",
    },
  })
