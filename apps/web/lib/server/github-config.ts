import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto"

import { sessionSecret } from "@/lib/cookie"

type Environment = Record<string, string | undefined>

export type SavedGithubOAuth = {
  clientId: string
  encryptedClientSecret: string
  revision: string
}

export type GithubOAuthCredentials = {
  clientId: string
  clientSecret: string
}

const fail = (message: string): never => {
  throw new Error(message)
}

const settingsKey = (env: Environment = process.env) => {
  const secret = env.GITHUB_SETTINGS_KEY || env.SESSION_SECRET || sessionSecret()
  if (!secret) return fail("Set SESSION_SECRET to store GitHub OAuth credentials.")
  return Buffer.from(hkdfSync("sha256", secret, "", "whackmd:instance:github:v1", 32))
}

export const encryptSecret = (value: string, env: Environment = process.env) => {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", settingsKey(env), iv)
  const body = Buffer.concat([cipher.update(value, "utf8"), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url")
}

export const decryptSecret = (encrypted: string, env: Environment = process.env) => {
  try {
    const bytes = Buffer.from(encrypted, "base64url")
    const decipher = createDecipheriv("aes-256-gcm", settingsKey(env), bytes.subarray(0, 12))
    decipher.setAuthTag(bytes.subarray(12, 28))
    return Buffer.concat([
      decipher.update(bytes.subarray(28)),
      decipher.final(),
    ]).toString("utf8")
  } catch {
    return fail(
      "Saved GitHub credentials could not be decrypted. Check the instance encryption secret.",
    )
  }
}

export const environmentGithubConfigured = (env: Environment = process.env) =>
  Boolean(env.GITHUB_CLIENT_ID?.trim() && env.GITHUB_CLIENT_SECRET?.trim())

export const readEnvironmentGithub = (
  env: Environment = process.env,
): GithubOAuthCredentials | null => {
  if (!environmentGithubConfigured(env)) return null
  return {
    clientId: env.GITHUB_CLIENT_ID!.trim(),
    clientSecret: env.GITHUB_CLIENT_SECRET!.trim(),
  }
}

export const resolveGithubOAuth = (
  saved: SavedGithubOAuth | null | undefined,
  env: Environment = process.env,
): GithubOAuthCredentials | null => {
  const fromEnv = readEnvironmentGithub(env)
  if (fromEnv) return fromEnv
  if (!saved?.clientId || !saved.encryptedClientSecret) return null
  return {
    clientId: saved.clientId,
    clientSecret: decryptSecret(saved.encryptedClientSecret, env),
  }
}

export const githubSettingsView = (
  saved?: SavedGithubOAuth | null,
  env: Environment = process.env,
) => {
  const envManaged = environmentGithubConfigured(env)
  try {
    const credentials = resolveGithubOAuth(saved, env)
    return {
      clientId: envManaged
        ? env.GITHUB_CLIENT_ID!.trim()
        : saved?.clientId ?? "",
      source: envManaged ? ("environment" as const) : ("instance" as const),
      configured: Boolean(credentials),
      hasSavedSecret: !envManaged && Boolean(saved?.encryptedClientSecret),
      revision: envManaged ? null : saved?.revision ?? null,
      error: "",
      callbackPath: "/api/github/oauth/callback",
    }
  } catch (error) {
    return {
      clientId: envManaged ? env.GITHUB_CLIENT_ID?.trim() ?? "" : saved?.clientId ?? "",
      source: envManaged ? ("environment" as const) : ("instance" as const),
      configured: false,
      hasSavedSecret: !envManaged && Boolean(saved?.encryptedClientSecret),
      revision: envManaged ? null : saved?.revision ?? null,
      error: error instanceof Error ? error.message : "Invalid GitHub settings.",
      callbackPath: "/api/github/oauth/callback",
    }
  }
}

export type GithubSettingsView = ReturnType<typeof githubSettingsView>
