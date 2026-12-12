import type { AuthInfo } from "@modelcontextprotocol/server"

import { mcpResourceUrl, protectedResourceMetadataUrl } from "@/lib/mcp/resource"
import { NOTES_READ, type McpScope } from "@/lib/mcp/scopes"
import { verifyApiToken, type BearerAuth } from "@/lib/server/api-tokens"
import { verifyOAuthAccessToken } from "@/lib/server/oauth"

export const resolveBearerAuth = async (token: string | undefined): Promise<BearerAuth | null> => {
  if (!token?.trim()) return null
  const value = token.trim()
  if (value.startsWith("wmd_")) return verifyApiToken(value)
  return verifyOAuthAccessToken(value)
}

export const toAuthInfo = (auth: BearerAuth, token: string): AuthInfo => ({
  token,
  clientId: auth.clientId,
  scopes: [...auth.scopes],
  expiresAt: auth.expiresAt,
  resource: new URL(mcpResourceUrl()),
  resourceMetadataUrl: protectedResourceMetadataUrl(),
  extra: {
    userId: auth.user._id.toString(),
    kind: auth.kind,
  },
})

export const verifyMcpBearerToken = async (
  _req: Request,
  bearerToken?: string,
): Promise<AuthInfo | undefined> => {
  const auth = await resolveBearerAuth(bearerToken)
  if (!auth || !bearerToken) return undefined
  if (!auth.scopes.includes(NOTES_READ) && !auth.scopes.includes("notes:write" as McpScope)) {
    return undefined
  }
  return toAuthInfo(auth, bearerToken)
}

export const wwwAuthenticateHeader = (scope = NOTES_READ) =>
  `Bearer resource_metadata="${protectedResourceMetadataUrl()}", scope="${scope}"`
