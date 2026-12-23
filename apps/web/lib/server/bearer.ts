import type { AuthInfo } from "@modelcontextprotocol/server"

import {
  mcpResourceUrl,
  publicMcpResourceUrl,
  publicProtectedResourceMetadataUrl,
} from "@/lib/mcp/resource"
import { NOTES_READ, type McpScope } from "@/lib/mcp/scopes"
import { isApiToken, verifyApiToken, type BearerAuth } from "@/lib/server/api-tokens"
import { verifyOAuthAccessToken } from "@/lib/server/oauth"

export const resolveBearerAuth = async (token: string | undefined): Promise<BearerAuth | null> => {
  if (!token?.trim()) return null
  const value = token.trim()
  if (isApiToken(value)) return verifyApiToken(value)
  return verifyOAuthAccessToken(value)
}

export const toAuthInfo = (auth: BearerAuth, token: string, request?: Request): AuthInfo => ({
  token,
  clientId: auth.clientId,
  scopes: [...auth.scopes],
  expiresAt: auth.expiresAt,
  resource: new URL(request ? publicMcpResourceUrl(request) : mcpResourceUrl()),
  resourceMetadataUrl: request
    ? publicProtectedResourceMetadataUrl(request)
    : `${mcpResourceUrl().replace(/\/api\/mcp$/, "")}/.well-known/oauth-protected-resource`,
  extra: {
    userId: auth.user._id.toString(),
    kind: auth.kind,
    workspaceIds: auth.workspaceIds,
  },
})

export const verifyMcpBearerToken = async (
  req: Request,
  bearerToken?: string,
): Promise<AuthInfo | undefined> => {
  const auth = await resolveBearerAuth(bearerToken)
  if (!auth || !bearerToken) return undefined
  if (!auth.scopes.includes(NOTES_READ) && !auth.scopes.includes("notes:write" as McpScope)) {
    return undefined
  }
  return toAuthInfo(auth, bearerToken, req)
}

export const wwwAuthenticateHeader = (request?: Request, scope = NOTES_READ) =>
  `Bearer resource_metadata="${request ? publicProtectedResourceMetadataUrl(request) : mcpResourceUrl().replace(/\/api\/mcp$/, "") + "/.well-known/oauth-protected-resource"}", scope="${scope}"`
