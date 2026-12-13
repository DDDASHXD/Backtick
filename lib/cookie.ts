import { createHmac, timingSafeEqual } from "node:crypto"

import { normalizePublicOrigin } from "@/lib/normalize-public-origin"
import type { AppRole } from "@/lib/types"
import { httpOrigin } from "@/lib/upload-path"

export const SESSION_COOKIE = "backtick_session"

export type SessionPayload = {
  sid: string
  role: AppRole
  exp: number
}

export const sessionSecret = () => {
  const value = process.env.SESSION_SECRET
  if (value) return value
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET is required.")
  }
  return "backtick-dev-session-secret"
}

export const appUrl = () => {
  const configured =
    process.env.APP_URL?.trim() ||
    process.env.COOLIFY_URL?.trim() ||
    (process.env.COOLIFY_FQDN?.trim()
      ? `https://${process.env.COOLIFY_FQDN.trim()}`
      : "")
  if (configured) return normalizePublicOrigin(configured)
  if (process.env.NODE_ENV === "production") {
    // Keep serving rather than crash links; OAuth/MCP resolve from request headers.
    return "http://localhost:3000"
  }
  return "http://localhost:3000"
}

export const uploadOrigin = () => httpOrigin(process.env.APP_URL)

export const uploadDir = () => process.env.UPLOAD_DIR || "uploads"

export const encodeSession = (payload: SessionPayload) => {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url")
  const mac = createHmac("sha256", sessionSecret()).update(body).digest("base64url")
  return `${body}.${mac}`
}

export const decodeSession = (token: string | undefined | null) => {
  if (!token) return null
  const [body, mac] = token.split(".")
  if (!body || !mac) return null
  const expected = createHmac("sha256", sessionSecret())
    .update(body)
    .digest("base64url")
  const left = Buffer.from(mac)
  const right = Buffer.from(expected)
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null
  try {
    const payload = JSON.parse(
      Buffer.from(body, "base64url").toString()
    ) as SessionPayload
    if (!payload.sid || !payload.exp || payload.exp < Date.now()) return null
    if (payload.role !== "admin" && payload.role !== "member") return null
    return payload
  } catch {
    return null
  }
}
