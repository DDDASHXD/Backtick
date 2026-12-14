import { createHash, randomBytes } from "node:crypto"

import { ObjectId } from "mongodb"

import {
  apiTokens,
  users,
  type ApiTokenDoc,
  type ApiTokenScope,
  type UserDoc,
} from "@/lib/db"
import { MCP_SCOPES, parseScopes, type McpScope } from "@/lib/mcp/scopes"

const TOKEN_PREFIX = "bt_"
export const isApiToken = (token: string) =>
  token.startsWith(TOKEN_PREFIX) || token.startsWith("wmd_")

export type PublicApiToken = {
  id: string
  name: string
  prefix: string
  scopes: ApiTokenScope[]
  createdAt: string
  lastUsedAt: string | null
  expiresAt: string | null
}

const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex")

const toPublic = (doc: ApiTokenDoc): PublicApiToken => ({
  id: doc._id.toString(),
  name: doc.name,
  prefix: doc.prefix,
  scopes: doc.scopes,
  createdAt: doc.createdAt.toISOString(),
  lastUsedAt: doc.lastUsedAt?.toISOString() ?? null,
  expiresAt: doc.expiresAt?.toISOString() ?? null,
})

export const listApiTokensForUser = async (userId: ObjectId) => {
  const docs = await (
    await apiTokens()
  )
    .find({ userId, revokedAt: null })
    .sort({ createdAt: -1 })
    .toArray()
  return docs.map(toPublic)
}

export const createApiTokenForUser = async (
  user: UserDoc,
  input: { name: string; scopes?: string[]; expiresInDays?: number | null },
) => {
  const name = input.name.trim().slice(0, 80)
  if (!name) return { ok: false as const, error: "Enter a token name." }
  const scopes = parseScopes((input.scopes ?? MCP_SCOPES).join(" ")) as ApiTokenScope[]
  if (!scopes.length) return { ok: false as const, error: "Choose at least one scope." }
  const raw = `${TOKEN_PREFIX}${randomBytes(24).toString("base64url")}`
  const now = new Date()
  const expiresAt =
    typeof input.expiresInDays === "number" && input.expiresInDays > 0
      ? new Date(now.getTime() + input.expiresInDays * 86_400_000)
      : null
  const doc: ApiTokenDoc = {
    _id: new ObjectId(),
    userId: user._id,
    name,
    tokenHash: hashToken(raw),
    prefix: raw.slice(0, 11),
    scopes,
    createdAt: now,
    lastUsedAt: null,
    expiresAt,
    revokedAt: null,
  }
  await (await apiTokens()).insertOne(doc)
  return { ok: true as const, token: raw, record: toPublic(doc) }
}

export const revokeApiTokenForUser = async (userId: ObjectId, tokenId: string) => {
  if (!ObjectId.isValid(tokenId)) return { ok: false as const, error: "Token not found." }
  const result = await (
    await apiTokens()
  ).updateOne(
    { _id: new ObjectId(tokenId), userId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  )
  if (!result.matchedCount) return { ok: false as const, error: "Token not found." }
  return { ok: true as const }
}

export type BearerAuth = {
  workspaceIds?: readonly string[]
  user: UserDoc
  scopes: McpScope[]
  clientId: string
  expiresAt?: number
  kind: "api_token" | "oauth"
}

export const verifyApiToken = async (token: string): Promise<BearerAuth | null> => {
  if (!isApiToken(token)) return null
  const doc = await (
    await apiTokens()
  ).findOne({
    tokenHash: hashToken(token),
    revokedAt: null,
  })
  if (!doc) return null
  if (doc.expiresAt && doc.expiresAt.getTime() <= Date.now()) return null
  const user = await (
    await users()
  ).findOne({ _id: doc.userId, disabled: { $ne: true } })
  if (!user) return null
  void (await apiTokens()).updateOne(
    { _id: doc._id },
    { $set: { lastUsedAt: new Date() } },
  )
  return {
    user,
    scopes: doc.scopes,
    clientId: `api_token:${doc._id.toString()}`,
    kind: "api_token",
    expiresAt: doc.expiresAt ? Math.floor(doc.expiresAt.getTime() / 1000) : undefined,
  }
}
