import { headers } from "next/headers"

import { appUrl } from "@/lib/cookie"

/** Secure cookies on HTTPS, including TLS terminated by a reverse proxy. */
export const secureCookie = async () => {
  try {
    const headerStore = await headers()
    const proto = headerStore.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase()
    if (proto === "https") return true
    if (proto === "http") return false
  } catch {
    // headers() is unavailable outside a request.
  }
  return appUrl().startsWith("https://")
}
