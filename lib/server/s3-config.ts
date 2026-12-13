import {
  createCipheriv,
  createDecipheriv,
  createHash,
  hkdfSync,
  randomBytes,
} from "node:crypto"
import { isIP } from "node:net"

export type S3Destination = {
  bucket: string
  region: string
  endpoint: string
  pathStyle: boolean
}

type Credentials = {
  accessKeyId: string
  secretAccessKey: string
  sessionToken?: string
}
export type S3Config = S3Destination & {
  credentials?: Credentials
  trusted: boolean
}
export type SavedS3Connection = S3Destination & {
  encryptedCredentials: string
}
export type SavedS3Config = SavedS3Connection & {
  enabled: boolean
  revision: string
}

type Environment = Record<string, string | undefined>

const fail = (message: string): never => {
  throw new Error(message)
}

export const normalizeS3Endpoint = (value: string) => {
  if (!value) return ""
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return fail("Enter a valid S3 endpoint URL.")
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  ) {
    return fail("Use an HTTP(S) endpoint origin without credentials or a path.")
  }
  return url.origin
}

export const normalizeS3Destination = (input: S3Destination): S3Destination => {
  const bucket = input.bucket.trim()
  const region = input.region.trim()
  if (
    !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket) ||
    bucket.includes("..") ||
    isIP(bucket)
  ) {
    return fail("Enter a valid S3 bucket name.")
  }
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(region))
    return fail("Enter a valid S3 region.")
  return {
    bucket,
    region,
    endpoint: normalizeS3Endpoint(input.endpoint.trim()),
    pathStyle: input.pathStyle,
  }
}

export const s3LocationId = ({ bucket, endpoint }: S3Destination) =>
  createHash("sha256")
    .update(JSON.stringify([bucket, endpoint]))
    .digest("hex")

const flag = (value: string | undefined, name: string, fallback: boolean) => {
  if (!value) return fallback
  if (value === "true") return true
  if (value === "false") return false
  return fail(`${name} must be true or false.`)
}

const fields = [
  "S3_ENABLED",
  "S3_BUCKET",
  "S3_REGION",
  "S3_ENDPOINT",
  "S3_FORCE_PATH_STYLE",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "S3_SESSION_TOKEN",
] as const

export const environmentS3Configured = (env: Environment = process.env) =>
  fields.some((field) => Boolean(env[field]?.trim()))

export const readEnvironmentS3 = (env: Environment = process.env) => {
  if (!environmentS3Configured(env)) return null
  const enabled = flag(env.S3_ENABLED, "S3_ENABLED", true)
  if (!enabled && !env.S3_BUCKET) return { enabled, config: null }
  const destination = normalizeS3Destination({
    bucket: env.S3_BUCKET ?? "",
    region: env.S3_REGION || env.AWS_REGION || "us-east-1",
    endpoint: env.S3_ENDPOINT ?? "",
    pathStyle: flag(env.S3_FORCE_PATH_STYLE, "S3_FORCE_PATH_STYLE", false),
  })
  const accessKeyId = env.S3_ACCESS_KEY_ID?.trim()
  const secretAccessKey = env.S3_SECRET_ACCESS_KEY?.trim()
  const sessionToken = env.S3_SESSION_TOKEN?.trim()
  if (
    Boolean(accessKeyId) !== Boolean(secretAccessKey) ||
    (sessionToken && !accessKeyId)
  ) {
    return fail(
      "Set both S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY, or leave both unset for the AWS credential chain.",
    )
  }
  const config: S3Config = {
    ...destination,
    trusted: true,
    credentials:
      accessKeyId && secretAccessKey
        ? { accessKeyId, secretAccessKey, sessionToken }
        : undefined,
  }
  return { enabled, config }
}

const settingsKey = (env: Environment) => {
  const secret = env.S3_SETTINGS_KEY || env.SESSION_SECRET
  if (!secret || ["backtick-dev-session-secret", "whackmd-dev-session-secret"].includes(secret)) {
    return fail(
      "Set S3_SETTINGS_KEY or a private SESSION_SECRET to save S3 credentials.",
    )
  }
  return Buffer.from(
    hkdfSync("sha256", secret, "", "whackmd:instance:s3:v1", 32),
  )
}

export const encryptS3Credentials = (
  credentials: Credentials,
  env: Environment = process.env,
) => {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", settingsKey(env), iv)
  const body = Buffer.concat([
    cipher.update(JSON.stringify(credentials)),
    cipher.final(),
  ])
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url")
}

export const decryptS3Credentials = (
  encrypted: string,
  env: Environment = process.env,
): Credentials => {
  const key = settingsKey(env)
  try {
    const bytes = Buffer.from(encrypted, "base64url")
    const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12))
    decipher.setAuthTag(bytes.subarray(12, 28))
    return JSON.parse(
      Buffer.concat([
        decipher.update(bytes.subarray(28)),
        decipher.final(),
      ]).toString(),
    )
  } catch {
    return fail(
      "Saved S3 credentials could not be decrypted. Check the instance encryption secret.",
    )
  }
}

export const toSavedS3ClientConfig = (
  destination: S3Destination,
  credentials: Credentials,
  env: Environment = process.env,
): S3Config => {
  const { bucket, region, endpoint, pathStyle } = destination
  const trusted = Boolean(
    endpoint &&
    endpoint === normalizeS3Endpoint(env.S3_TRUSTED_ENDPOINT?.trim() ?? ""),
  )
  if (endpoint.startsWith("http:") && !trusted) {
    return fail(
      "Use HTTPS, or allow this exact endpoint via S3_TRUSTED_ENDPOINT.",
    )
  }
  return { bucket, region, endpoint, pathStyle, trusted, credentials }
}

export const s3SettingsView = (
  saved?: SavedS3Config,
  env: Environment = process.env,
) => {
  const envManaged = environmentS3Configured(env)
  const blank = {
    bucket: "",
    region: "us-east-1",
    endpoint: "",
    pathStyle: false,
  }
  const destination = (config: S3Destination | undefined | null) =>
    config
      ? {
          bucket: config.bucket,
          region: config.region,
          endpoint: config.endpoint,
          pathStyle: config.pathStyle,
        }
      : blank
  try {
    const current = envManaged ? readEnvironmentS3(env) : null
    if (!envManaged && saved?.enabled) {
      toSavedS3ClientConfig(
        saved,
        decryptS3Credentials(saved.encryptedCredentials, env),
        env,
      )
    }
    return {
      ...destination(envManaged ? current?.config : saved),
      source: envManaged ? ("environment" as const) : ("instance" as const),
      enabled: envManaged ? current?.enabled === true : saved?.enabled === true,
      hasSavedCredentials: !envManaged && Boolean(saved?.encryptedCredentials),
      revision: envManaged ? null : saved?.revision ?? null,
      error: "",
    }
  } catch (error) {
    return {
      ...destination(envManaged ? undefined : saved),
      source: envManaged ? ("environment" as const) : ("instance" as const),
      enabled: !envManaged && saved?.enabled === true,
      hasSavedCredentials: !envManaged && Boolean(saved?.encryptedCredentials),
      revision: envManaged ? null : saved?.revision ?? null,
      error: error instanceof Error ? error.message : "Invalid S3 settings.",
    }
  }
}

export type S3SettingsView = ReturnType<typeof s3SettingsView>
