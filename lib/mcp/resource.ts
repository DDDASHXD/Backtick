import { appUrl } from "@/lib/cookie"
import {
  mcpResourceForOrigin,
  resolvePublicOrigin,
  resolvePublicOriginFromHeaders,
} from "@/lib/public-origin"

export const mcpResourcePath = "/api/mcp"

/** Fallback when no request is available (stdio, background). Prefer resolvePublicOrigin(request). */
export const mcpResourceUrl = () => mcpResourceForOrigin(appUrl())

export const oauthIssuerUrl = () => appUrl()

export const protectedResourceMetadataUrl = () =>
  `${appUrl()}/.well-known/oauth-protected-resource`

export const authorizationServerMetadataUrl = () =>
  `${appUrl()}/.well-known/oauth-authorization-server`

export const publicMcpResourceUrl = (request?: Request | null) =>
  mcpResourceForOrigin(resolvePublicOrigin(request))

export const publicOAuthIssuerUrl = (request?: Request | null) =>
  resolvePublicOrigin(request)

export const publicProtectedResourceMetadataUrl = (request?: Request | null) =>
  `${resolvePublicOrigin(request)}/.well-known/oauth-protected-resource`

export const publicOriginFromHeaders = resolvePublicOriginFromHeaders

export const accessTokenTtlSeconds = () => {
  const raw = process.env.OAUTH_ACCESS_TOKEN_TTL
  const parsed = raw ? Number(raw) : NaN
  if (Number.isFinite(parsed) && parsed >= 60 && parsed <= 86_400) return Math.floor(parsed)
  return 3600
}
