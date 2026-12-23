self.addEventListener("push", (event) => {
  const { title, body, url, notificationId } = event.data.json()
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/backtick-192.png",
      data: { url, notificationId },
    })
  )
})

async function markRead(notificationId) {
  if (!notificationId) return
  const response = await fetch("/api/notifications/read", {
    method: "POST",
    headers: { "X-Notification-Id": notificationId },
  })
  if (!response.ok) return
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true })
  for (const client of windows) client.postMessage({ type: "notification-read" })
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const target = new URL(event.notification.data.url, self.location.origin)
  if (target.origin !== self.location.origin) return
  // Opening the note must still work if the read request fails.
  event.waitUntil(markRead(event.notification.data.notificationId).catch(() => {}))
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windows) => {
        const existing = windows.find((client) => client.url === target.href)
        return existing
          ? existing.focus()
          : self.clients.openWindow(target.href)
      })
  )
})
