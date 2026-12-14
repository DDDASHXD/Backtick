import { createHash, randomBytes, timingSafeEqual } from "node:crypto"

import { ObjectId } from "mongodb"
import { SignJWT, jwtVerify } from "jose"

import { sessionSecret } from "@/lib/cookie"
import {
  memberships,
  workspaces,
  oauthAuthCodes,
  oauthRefreshTokens,
  users,
  type ApiTokenScope,
  type UserDoc,
} from "@/lib/db"
import {
  accessTokenTtlSeconds,
  mcpResourceUrl,
  publicMcpResourceUrl,
  publicOAuthIssuerUrl,
} from "@/lib/mcp/resource"
import { MCP_SCOPES, parseScopes, type McpScope } from "@/lib/mcp/scopes"
import {
  configuredOrigins,
  mcpResourceForOrigin,
  resolvePublicOrigin,
} from "@/lib/public-origin"
import type { BearerAuth } from "@/lib/server/api-tokens"

const ACCESS_ISSUER = "backtick-oauth"
const REFRESH_TTL_MS = 1000 * 60 * 60 * 24 * 30
const CODE_TTL_MS = 1000 * 60 * 10

const secretKey = () => new TextEncoder().encode(sessionSecret())

const hashValue = (value: string) => createHash("sha256").update(value).digest("hex")

export type OAuthAuthorizeInput = {
  responseType: string | null
  clientId: string | null
  redirectUri: string | null
  scope: string | null
  state: string | null
  codeChallenge: string | null
  codeChallengeMethod: string | null
  resource: string | null
}

export type ValidAuthorizeRequest = {
  clientId: string
  redirectUri: string
  scopes: McpScope[]
  state: string | null
  codeChallenge: string
  resource: string
}

const isHttpUrl = (value: string) => {
  try {
    const url = new URL(value)
    return url.protocol === "https:" || url.protocol === "http:"
  } catch {
    return false
  }
}

const isAllowedRedirect = (redirectUri: string, clientId: string) => {
  try {
    const redirect = new URL(redirectUri)
    if (redirect.protocol === "https:") {
      if (redirect.hostname === "chatgpt.com") {
        return (
          redirect.pathname === "/connector_platform_oauth_redirect" ||
          redirect.pathname.startsWith("/connector/oauth/")
        )
      }
      if (redirect.hostname.endsWith(".oaiusercontent.com")) return true
      if (clientId.startsWith("https://") || clientId.startsWith("http://")) {
        const client = new URL(clientId)
        return client.origin === redirect.origin
      }
      return false
    }
    if (redirect.protocol === "http:" && (redirect.hostname === "localhost" || redirect.hostname === "127.0.0.1")) {
      return true
    }
    return false
  } catch {
    return false
  }
}

const allowedMcpResources = (
  request?: Request | null,
  publicOrigin?: string | null,
) => {
  const resources = new Set(configuredOrigins().map(mcpResourceForOrigin))
  if (publicOrigin?.trim()) {
    resources.add(mcpResourceForOrigin(publicOrigin.trim().replace(/\/$/, "")))
  }
  if (request) resources.add(publicMcpResourceUrl(request))
  if (resources.size === 0) resources.add(mcpResourceUrl())
  return resources
}

export const validateAuthorizeRequest = (
  input: OAuthAuthorizeInput,
  request?: Request | null,
  publicOrigin?: string | null,
): { ok: true; request: ValidAuthorizeRequest } | { ok: false; error: string } => {
  if (input.responseType !== "code") {
    return { ok: false, error: "Unsupported response_type. Use code." }
  }
  if (!input.clientId?.trim()) return { ok: false, error: "Missing client_id." }
  if (!input.redirectUri?.trim()) return { ok: false, error: "Missing redirect_uri." }
  if (!input.codeChallenge?.trim()) return { ok: false, error: "Missing code_challenge." }
  if (input.codeChallengeMethod && input.codeChallengeMethod !== "S256") {
    return { ok: false, error: "code_challenge_method must be S256." }
  }
  if (!isAllowedRedirect(input.redirectUri, input.clientId)) {
    return { ok: false, error: "redirect_uri is not allowed for this client." }
  }
  const allowed = allowedMcpResources(request, publicOrigin)
  const fallback = [...allowed][0] ?? mcpResourceUrl()
  const resource = (input.resource?.trim() || fallback).replace(/\/$/, "")
  if (!allowed.has(resource)) {
    return { ok: false, error: "Invalid resource." }
  }
  const scopes = parseScopes(input.scope)
  if (!scopes.length) return { ok: false, error: "Request at least one supported scope." }
  return {
    ok: true,
    request: {
      clientId: input.clientId.trim(),
      redirectUri: input.redirectUri.trim(),
      scopes,
      state: input.state,
      codeChallenge: input.codeChallenge.trim(),
      resource,
    },
  }
}

export const consentWorkspaces = async (user: UserDoc) => {
  const ids = await (await memberships()).distinct("workspaceId", { userId: user._id })
  const docs = await (await workspaces()).find({ _id: { $in: ids } })
    .project({ name: 1, slug: 1 }).sort({ name: 1 }).toArray()
  return docs.map(({ _id, name, slug }) => ({ id: _id.toString(), name, slug }))
}

export const validWorkspaceIds = (ids: unknown): ids is string[] =>
  Array.isArray(ids) && ids.length > 0 &&
  ids.every((id) => typeof id === "string" && ObjectId.isValid(id))

export const issueAuthorizationCode = async (
  user: UserDoc,
  request: ValidAuthorizeRequest,
  workspaceIds: string[],
) => {
  const available = new Set((await consentWorkspaces(user)).map(({ id }) => id))
  if (!validWorkspaceIds(workspaceIds) || workspaceIds.some((id) => !available.has(id))) {
    return null
  }
  const code = randomBytes(32).toString("base64url")
  const now = new Date()
  await (
    await oauthAuthCodes()
  ).insertOne({
    _id: new ObjectId(),
    codeHash: hashValue(code),
    workspaceIds,
    userId: user._id,
    clientId: request.clientId,
    redirectUri: request.redirectUri,
    codeChallenge: request.codeChallenge,
    scopes: request.scopes as ApiTokenScope[],
    resource: request.resource,
    expiresAt: new Date(now.getTime() + CODE_TTL_MS),
    createdAt: now,
  })
  return code
}

const pkceChallenge = (verifier: string) =>
  createHash("sha256").update(verifier).digest("base64url")

const signAccessToken = async (input: {
  workspaceIds: string[]
  userId: string
  clientId: string
  scopes: readonly string[]
  resource: string
}) => {
  const ttl = accessTokenTtlSeconds()
  const token = await new SignJWT({
    scope: input.scopes.join(" "),
    typ: "access",
    workspaceIds: input.workspaceIds,
    client_id: input.clientId,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(input.userId)
    .setIssuer(ACCESS_ISSUER)
    .setAudience(input.resource)
    .setIssuedAt()
    .setExpirationTime(`${ttl}s`)
    .sign(secretKey())
  return { token, expiresIn: ttl }
}

const issueRefreshToken = async (input: {
  workspaceIds: string[]
  userId: ObjectId
  clientId: string
  scopes: ApiTokenScope[]
  resource: string
}) => {
  const token = randomBytes(32).toString("base64url")
  const now = new Date()
  await (
    await oauthRefreshTokens()
  ).insertOne({
    _id: new ObjectId(),
    tokenHash: hashValue(token),
    workspaceIds: input.workspaceIds,
    userId: input.userId,
    clientId: input.clientId,
    scopes: input.scopes,
    resource: input.resource,
    createdAt: now,
    expiresAt: new Date(now.getTime() + REFRESH_TTL_MS),
    revokedAt: null,
  })
  return token
}

export const exchangeAuthorizationCode = async (input: {
  code: string
  redirectUri: string
  clientId: string
  codeVerifier: string
  resource?: string | null
}) => {
  const doc = await (
    await oauthAuthCodes()
  ).findOne({ codeHash: hashValue(input.code) })
  if (!doc || doc.expiresAt.getTime() <= Date.now()) {
    return { ok: false as const, error: "invalid_grant", description: "Invalid or expired code." }
  }
  if (doc.clientId !== input.clientId || doc.redirectUri !== input.redirectUri) {
    return { ok: false as const, error: "invalid_grant", description: "Code does not match client." }
  }
  const expected = pkceChallenge(input.codeVerifier)
  const left = Buffer.from(expected)
  const right = Buffer.from(doc.codeChallenge)
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    return { ok: false as const, error: "invalid_grant", description: "PKCE verification failed." }
  }
  const resource = (input.resource?.trim() || doc.resource).replace(/\/$/, "")
  if (resource !== doc.resource) {
    return { ok: false as const, error: "invalid_target", description: "Resource mismatch." }
  }
  await (await oauthAuthCodes()).deleteOne({ _id: doc._id })
  if (!validWorkspaceIds(doc.workspaceIds)) {
    return { ok: false as const, error: "invalid_grant", description: "Reconnect to choose workspaces." }
  }
  const user = await (await users()).findOne({ _id: doc.userId, disabled: { $ne: true } })
  if (!user) {
    return { ok: false as const, error: "invalid_grant", description: "User unavailable." }
  }
  const access = await signAccessToken({
    userId: user._id.toString(),
    clientId: doc.clientId,
    scopes: doc.scopes,
    workspaceIds: doc.workspaceIds,
    resource: doc.resource,
  })
  const refreshToken = await issueRefreshToken({
    userId: user._id,
    clientId: doc.clientId,
    scopes: doc.scopes,
    workspaceIds: doc.workspaceIds,
    resource: doc.resource,
  })
  return {
    ok: true as const,
    accessToken: access.token,
    refreshToken,
    expiresIn: access.expiresIn,
    scope: doc.scopes.join(" "),
    tokenType: "Bearer" as const,
  }
}

export const exchangeRefreshToken = async (input: {
  refreshToken: string
  clientId: string
  resource?: string | null
  scope?: string | null
}) => {
  const doc = await (
    await oauthRefreshTokens()
  ).findOne({
    tokenHash: hashValue(input.refreshToken),
    revokedAt: null,
  })
  if (!doc || doc.expiresAt.getTime() <= Date.now()) {
    return { ok: false as const, error: "invalid_grant", description: "Invalid refresh token." }
  }
  if (doc.clientId !== input.clientId) {
    return { ok: false as const, error: "invalid_grant", description: "Client mismatch." }
  }
  const resource = (input.resource?.trim() || doc.resource).replace(/\/$/, "")
  if (resource !== doc.resource) {
    return { ok: false as const, error: "invalid_target", description: "Resource mismatch." }
  }
  let scopes = doc.scopes as McpScope[]
  if (input.scope?.trim()) {
    const requested = parseScopes(input.scope)
    if (requested.some((scope) => !doc.scopes.includes(scope as ApiTokenScope))) {
      return { ok: false as const, error: "invalid_scope", description: "Cannot expand scopes." }
    }
    scopes = requested
  }
  await (
    await oauthRefreshTokens()
  ).updateOne({ _id: doc._id }, { $set: { revokedAt: new Date() } })
  if (!validWorkspaceIds(doc.workspaceIds)) {
    return { ok: false as const, error: "invalid_grant", description: "Reconnect to choose workspaces." }
  }
  const user = await (await users()).findOne({ _id: doc.userId, disabled: { $ne: true } })
  if (!user) {
    return { ok: false as const, error: "invalid_grant", description: "User unavailable." }
  }
  const access = await signAccessToken({
    userId: user._id.toString(),
    clientId: doc.clientId,
    scopes,
    workspaceIds: doc.workspaceIds,
    resource: doc.resource,
  })
  const refreshToken = await issueRefreshToken({
    userId: user._id,
    clientId: doc.clientId,
    scopes: scopes as ApiTokenScope[],
    workspaceIds: doc.workspaceIds,
    resource: doc.resource,
  })
  return {
    ok: true as const,
    accessToken: access.token,
    refreshToken,
    expiresIn: access.expiresIn,
    scope: scopes.join(" "),
    tokenType: "Bearer" as const,
  }
}

export const verifyOAuthAccessToken = async (token: string): Promise<BearerAuth | null> => {
  try {
    const { payload } = await jwtVerify(token, secretKey(), {
      issuer: ACCESS_ISSUER,
    })
    const audience = Array.isArray(payload.aud) ? payload.aud[0] : payload.aud
    if (typeof audience !== "string" || !audience.endsWith("/api/mcp")) return null
    try {
      const url = new URL(audience)
      if (url.protocol !== "https:" && url.protocol !== "http:") return null
    } catch {
      return null
    }
    if (typeof payload.sub !== "string" || !ObjectId.isValid(payload.sub)) return null
    const clientId = typeof payload.client_id === "string" ? payload.client_id : null
    if (!clientId || !validWorkspaceIds(payload.workspaceIds)) return null
    const scopes = parseScopes(typeof payload.scope === "string" ? payload.scope : "")
    if (!scopes.length) return null
    const user = await (
      await users()
    ).findOne({ _id: new ObjectId(payload.sub), disabled: { $ne: true } })
    if (!user) return null
    return {
      user,
      scopes,
      clientId,
      kind: "oauth",
      workspaceIds: payload.workspaceIds,
      expiresAt: typeof payload.exp === "number" ? payload.exp : undefined,
    }
  } catch {
    return null
  }
}

export const authorizationServerMetadata = (request?: Request | null) => {
  const issuer = publicOAuthIssuerUrl(request)
  return {
    issuer,
    authorization_endpoint: `${issuer}/oauth/authorize`,
    token_endpoint: `${issuer}/oauth/token`,
    revocation_endpoint: `${issuer}/oauth/revoke`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
    scopes_supported: [...MCP_SCOPES],
    resource_indicator_parameter_supported: true,
  }
}

export const protectedResourceMetadata = (request?: Request | null) => {
  const origin = resolvePublicOrigin(request)
  return {
    resource: mcpResourceForOrigin(origin),
    authorization_servers: [origin],
    scopes_supported: [...MCP_SCOPES],
    bearer_methods_supported: ["header"],
    resource_documentation: `${origin}/settings/developer`,
  }
}

export const buildAuthorizeRedirect = (
  redirectUri: string,
  params: Record<string, string | null | undefined>,
) => {
  const url = new URL(redirectUri)
  for (const [key, value] of Object.entries(params)) {
    if (value != null && value !== "") url.searchParams.set(key, value)
  }
  return url.toString()
}
