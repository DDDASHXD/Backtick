import { createMcpHandler, withMcpAuth } from "mcp-handler"

import { registerWhackmdTools } from "@/lib/mcp/register"
import { mcpResourceUrl, protectedResourceMetadataUrl } from "@/lib/mcp/resource"
import { NOTES_READ } from "@/lib/mcp/scopes"
import { verifyMcpBearerToken } from "@/lib/server/bearer"
import { oid, users } from "@/lib/db"
import { runAsUser } from "@/lib/server/request-user"
import { parseScopes } from "@/lib/mcp/scopes"

const mcpHandler = createMcpHandler(
  (server) => {
    registerWhackmdTools(server)
  },
  {
    serverInfo: {
      name: "whackmd",
      version: "0.1.0",
    },
  },
)

const authenticatedHandler = withMcpAuth(
  async (request) => {
    const authInfo = request.auth
    const userId = authInfo?.extra?.userId
    if (typeof userId !== "string") {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: {
          "WWW-Authenticate": `Bearer resource_metadata="${protectedResourceMetadataUrl()}", scope="${NOTES_READ}"`,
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
          "WWW-Authenticate": `Bearer resource_metadata="${protectedResourceMetadataUrl()}", scope="${NOTES_READ}"`,
          "Content-Type": "application/json",
        },
      })
    }
    const scopes = parseScopes((authInfo?.scopes ?? []).join(" "))
    return runAsUser({ user, scopes }, () => mcpHandler(request))
  },
  verifyMcpBearerToken,
  {
    required: true,
    resourceMetadataPath: "/.well-known/oauth-protected-resource",
    requiredScopes: [NOTES_READ],
    resourceUrl: mcpResourceUrl(),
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
