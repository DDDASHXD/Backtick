import { appUrl } from "@/lib/cookie"

export const DEFAULT_COLLAB_PATH = "/_collab"
export const DEFAULT_COLLAB_DEV_PORT = 1234
export const CONTENT_FIELD = "content"
export const noteRoomName = (noteId: string) => `note:${noteId}`
export const noteIdFromRoom = (name: string) => {
  const match = /^note:([a-f0-9]{24})$/i.exec(name)
  return match?.[1] ?? null
}

export const collabPath = () =>
  (process.env.COLLAB_PATH?.trim() || DEFAULT_COLLAB_PATH).replace(/\/$/, "") ||
  DEFAULT_COLLAB_PATH

/** Browser WebSocket URL: same-origin /_collab in production, localhost in next-dev. */
export const collabWsUrl = () => {
  const explicit = process.env.NEXT_PUBLIC_COLLAB_WS_URL?.trim()
  if (explicit) return explicit.replace(/\/$/, "")
  const path = collabPath()
  if (typeof window !== "undefined") {
    // Prefer the page origin so Coolify/custom domains work without extra public env.
    return `${window.location.origin.replace(/^http/, "ws")}${path}`
  }
  if (process.env.NODE_ENV !== "production") {
    const port = process.env.COLLAB_PORT || String(DEFAULT_COLLAB_DEV_PORT)
    return `ws://127.0.0.1:${port}${path}`
  }
  return `${appUrl().replace(/^http/, "ws")}${path}`
}

export const AUTO_SNAPSHOT_MS = 2 * 60 * 1000
export const MAX_AUTO_VERSIONS = 50
