const stripSlash = (value: string) => value.replace(/\/$/, "")

const isLocalHostname = (hostname: string) => {
  const host = hostname.toLowerCase()
  return host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0"
}

/**
 * Canonicalize a public site origin.
 * Coolify / reverse proxies often leak the container listen port (:3000) into
 * APP_URL or Host; strip that for non-local HTTPS/HTTP public hosts.
 */
export const normalizePublicOrigin = (value: string) => {
  const trimmed = value.trim()
  if (!trimmed) return trimmed
  const withProto =
    trimmed.startsWith("http://") || trimmed.startsWith("https://")
      ? trimmed
      : `https://${trimmed}`
  try {
    const url = new URL(withProto)
    if (!isLocalHostname(url.hostname) && url.port === "3000") {
      url.port = ""
    }
    return stripSlash(url.origin)
  } catch {
    return stripSlash(trimmed)
  }
}
