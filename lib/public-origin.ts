import { headers } from "next/headers"

const stripSlash = (value: string) => value.replace(/\/$/, "")

const isLocalHost = (host: string) => {
  const hostname = host.replace(/:\d+$/, "").toLowerCase()
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "0.0.0.0"
}

/** Origins WhackMD is configured to serve publicly. */
export const configuredOrigins = () => {
  const values = [process.env.APP_URL, process.env.COOLIFY_URL, process.env.COOLIFY_FQDN]
    .filter((value): value is string => Boolean(value?.trim()))
    .map((value) => {
      const trimmed = value.trim()
      if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
        return stripSlash(trimmed)
      }
      return stripSlash(`https://${trimmed}`)
    })
  return [...new Set(values)]
}

export const originFromRequest = (request: Request) => {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim()
  const host = forwardedHost || request.headers.get("host")?.trim()
  if (host && !isLocalHost(host)) {
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim()
    const proto =
      forwardedProto ||
      (request.url.startsWith("https:") ? "https" : null) ||
      "https"
    return stripSlash(`${proto}://${host}`)
  }
  // Synthetic Request objects (and some proxies) omit a usable Host header.
  // Fall back to the request URL when it is already a public origin.
  try {
    const url = new URL(request.url)
    if (!isLocalHost(url.host)) return stripSlash(url.origin)
  } catch {
    // ignore invalid URLs
  }
  // Inside Docker, Host is often the internal service name / localhost.
  // Prefer configured public origins over that.
  return null
}

/**
 * Public site origin for OAuth/MCP metadata and absolute links.
 * Prefer the inbound public host (Coolify proxy headers), then APP_URL / COOLIFY_URL.
 */
export const resolvePublicOrigin = (request?: Request | null) => {
  if (request) {
    const fromRequest = originFromRequest(request)
    if (fromRequest) return fromRequest
  }
  const configured = configuredOrigins()
  if (configured[0]) return configured[0]
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Set APP_URL to your public HTTPS origin (for example https://whackmd.example.com).",
    )
  }
  return "http://localhost:3000"
}

/** Server Components / route handlers without a Request object. */
export const resolvePublicOriginFromHeaders = async () => {
  const headerStore = await headers()
  const host =
    headerStore.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    headerStore.get("host")?.trim()
  if (host && !isLocalHost(host)) {
    const proto =
      headerStore.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https"
    return stripSlash(`${proto}://${host}`)
  }
  return resolvePublicOrigin(null)
}

export const mcpResourceForOrigin = (origin: string) => `${stripSlash(origin)}/api/mcp`

export const isAllowedMcpResource = (resource: string) => {
  const normalized = stripSlash(resource)
  if (!normalized.endsWith("/api/mcp")) return false
  const origin = normalized.slice(0, -"/api/mcp".length)
  const allowed = new Set(configuredOrigins())
  if (allowed.size === 0 && process.env.NODE_ENV !== "production") {
    allowed.add("http://localhost:3000")
  }
  return allowed.has(origin) || [...allowed].length === 0
}
