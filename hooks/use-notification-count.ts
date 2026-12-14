"use client"

import * as React from "react"

const refreshEvent = "backtick:notifications-changed"

export const refreshNotificationCount = () =>
  window.dispatchEvent(new Event(refreshEvent))

export const useNotificationCount = (
  userId: string,
  pathname: string,
  refreshInbox: () => void
) => {
  const [unread, setUnread] = React.useState<{
    userId: string
    count: number
  } | null>(null)

  React.useEffect(() => {
    let request: AbortController | undefined
    let latest: number | undefined
    const sync = async () => {
      if (document.visibilityState === "hidden") return
      request?.abort()
      const current = new AbortController()
      request = current
      try {
        const reply = await fetch("/api/notifications/unread", {
          cache: "no-store",
          signal: current.signal,
        })
        if (!reply.ok) return
        const { unread: count } = await reply.json()
        if (current.signal.aborted || typeof count !== "number") return
        if (latest !== count) setUnread({ userId, count })
        if (
          latest !== undefined &&
          latest !== count &&
          pathname === "/notifications"
        )
          refreshInbox()
        latest = count
      } catch {
        // Keep the last known count if a tab goes offline or a request is superseded.
      }
    }

    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "notification-read") void sync()
    }
    navigator.serviceWorker?.addEventListener("message", onMessage)
    void sync()
    const timer = window.setInterval(sync, 30_000)
    window.addEventListener("focus", sync)
    window.addEventListener(refreshEvent, sync)
    document.addEventListener("visibilitychange", sync)
    return () => {
      navigator.serviceWorker?.removeEventListener("message", onMessage)
      request?.abort()
      window.clearInterval(timer)
      window.removeEventListener("focus", sync)
      window.removeEventListener(refreshEvent, sync)
      document.removeEventListener("visibilitychange", sync)
    }
  }, [pathname, refreshInbox, userId])

  return unread?.userId === userId ? unread.count : 0
}
