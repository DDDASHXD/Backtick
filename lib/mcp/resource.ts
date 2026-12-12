import { appUrl } from "@/lib/cookie"

export const mcpResourcePath = "/api/mcp"

export const mcpResourceUrl = () => `${appUrl()}${mcpResourcePath}`

export const oauthIssuerUrl = () => appUrl()

export const protectedResourceMetadataUrl = () =>
  `${appUrl()}/.well-known/oauth-protected-resource`

export const authorizationServerMetadataUrl = () =>
  `${appUrl()}/.well-known/oauth-authorization-server`

export const accessTokenTtlSeconds = () => {
  const raw = process.env.OAUTH_ACCESS_TOKEN_TTL
  const parsed = raw ? Number(raw) : NaN
  if (Number.isFinite(parsed) && parsed >= 60 && parsed <= 86_400) return Math.floor(parsed)
  return 3600
}
