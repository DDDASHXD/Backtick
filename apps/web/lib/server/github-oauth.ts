import { createHash, randomBytes } from "node:crypto"
import { ObjectId } from "mongodb"
import { cookies } from "next/headers"

import { appUrl } from "@/lib/cookie"
import {
  githubConnections,
  readExperimentals,
  readInstanceGithub,
  type GithubConnectionDoc,
  type UserDoc,
} from "@/lib/db"
import {
  decryptSecret,
  encryptSecret,
  githubSettingsView,
  resolveGithubOAuth,
} from "@/lib/server/github-config"
import { resolvePublicOriginFromHeaders } from "@/lib/public-origin"
import { secureCookie } from "@/lib/server/secure-cookie"

const STATE_COOKIE = "backtick_github_oauth"
const SCOPES = ["repo", "read:user"]

type OAuthState = {
  nonce: string
  returnTo: string
  userId: string
}

const encodeState = (state: OAuthState) =>
  Buffer.from(JSON.stringify(state)).toString("base64url")

const decodeState = (value: string | undefined) => {
  if (!value) return null
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString()) as OAuthState
    if (!parsed?.nonce || !parsed.returnTo || !parsed.userId) return null
    return parsed
  } catch {
    return null
  }
}

export const githubOAuthConfigured = async () =>
  githubSettingsView(await readInstanceGithub()).configured

export const githubCallbackUrl = async () => {
  const origin = (await resolvePublicOriginFromHeaders()) || appUrl()
  return `${origin}/api/github/oauth/callback`
}

export const startGithubOAuth = async (user: UserDoc, returnTo: string) => {
  if (!(await readExperimentals()).github) throw new Error("GitHub integration is disabled.")
  const credentials = resolveGithubOAuth(await readInstanceGithub())
  if (!credentials) throw new Error("GitHub OAuth is not configured on this instance.")

  const nonce = randomBytes(16).toString("base64url")
  const state = encodeState({
    nonce,
    returnTo: returnTo.startsWith("/") ? returnTo : "/",
    userId: user._id.toString(),
  })
  const jar = await cookies()
  jar.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: await secureCookie(),
    path: "/",
    maxAge: 60 * 10,
  })

  const url = new URL("https://github.com/login/oauth/authorize")
  url.searchParams.set("client_id", credentials.clientId)
  url.searchParams.set("redirect_uri", await githubCallbackUrl())
  url.searchParams.set("scope", SCOPES.join(" "))
  url.searchParams.set("state", nonce)
  return url.toString()
}

export const finishGithubOAuth = async (input: {
  code: string
  state: string
  user: UserDoc
}) => {
  const jar = await cookies()
  const stored = decodeState(jar.get(STATE_COOKIE)?.value)
  jar.delete(STATE_COOKIE)
  if (!stored || stored.nonce !== input.state) {
    throw new Error("GitHub authorization state mismatch. Try again.")
  }
  if (stored.userId !== input.user._id.toString()) {
    throw new Error("GitHub authorization was started by a different account.")
  }

  if (!(await readExperimentals()).github) throw new Error("GitHub integration is disabled.")
  const credentials = resolveGithubOAuth(await readInstanceGithub())
  if (!credentials) throw new Error("GitHub OAuth is not configured on this instance.")

  const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
      code: input.code,
      redirect_uri: await githubCallbackUrl(),
    }),
  })
  if (!tokenResponse.ok) throw new Error("GitHub token exchange failed.")
  const tokenBody = (await tokenResponse.json()) as {
    access_token?: string
    refresh_token?: string
    expires_in?: number
    scope?: string
    error?: string
    error_description?: string
  }
  if (!tokenBody.access_token) {
    throw new Error(tokenBody.error_description || tokenBody.error || "GitHub denied access.")
  }

  const profileResponse = await fetch("https://api.github.com/user", {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${tokenBody.access_token}`,
      "User-Agent": "backtick",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  })
  if (!profileResponse.ok) throw new Error("Could not load the GitHub profile.")
  const profile = (await profileResponse.json()) as { id: number; login: string }

  const now = new Date()
  const doc: Omit<GithubConnectionDoc, "_id"> & { _id?: ObjectId } = {
    userId: input.user._id,
    githubUserId: profile.id,
    login: profile.login,
    encryptedAccessToken: encryptSecret(tokenBody.access_token),
    encryptedRefreshToken: tokenBody.refresh_token
      ? encryptSecret(tokenBody.refresh_token)
      : undefined,
    tokenExpiresAt:
      typeof tokenBody.expires_in === "number"
        ? new Date(now.getTime() + tokenBody.expires_in * 1000)
        : null,
    scopes: (tokenBody.scope ?? SCOPES.join(",")).split(/[,\s]+/).filter(Boolean),
    createdAt: now,
    updatedAt: now,
  }

  await (await githubConnections()).updateOne(
    { userId: input.user._id },
    {
      $set: {
        githubUserId: doc.githubUserId,
        login: doc.login,
        encryptedAccessToken: doc.encryptedAccessToken,
        encryptedRefreshToken: doc.encryptedRefreshToken,
        tokenExpiresAt: doc.tokenExpiresAt,
        scopes: doc.scopes,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  )

  return { returnTo: stored.returnTo, login: profile.login }
}

export const disconnectGithub = async (userId: ObjectId) => {
  await (await githubConnections()).deleteOne({ userId })
}

export const getGithubConnection = async (userId: ObjectId) =>
  (await githubConnections()).findOne({ userId })

export const getGithubAccessToken = async (userId: ObjectId) => {
  const connection = await getGithubConnection(userId)
  if (!connection) return null
  return {
    connection,
    accessToken: decryptSecret(connection.encryptedAccessToken),
  }
}

export const githubConnectionSummary = async (userId: ObjectId) => {
  const connection = await getGithubConnection(userId)
  if (!connection) return null
  return {
    login: connection.login,
    scopes: connection.scopes,
    updatedAt: connection.updatedAt.toISOString(),
  }
}

/** Opaque hash for logging without exposing tokens. */
export const githubTokenFingerprint = (token: string) =>
  createHash("sha256").update(token).digest("hex").slice(0, 12)
