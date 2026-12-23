import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { readFileSync } from "node:fs"
import test from "node:test"
import { runInNewContext } from "node:vm"
import { generateVAPIDKeys, generateRequestDetails } from "web-push"
import { validDevice } from "@/lib/server/push"
import type { DevicePush } from "@/lib/push"

test("Apple and Android subscriptions produce encrypted VAPID requests", () => {
  const device: DevicePush = {
    endpoint: "",
    keys: {
      auth: randomBytes(16).toString("base64url"),
      p256dh: generateVAPIDKeys().publicKey,
    },
    topics: ["invitations"],
  }
  for (const host of ["web.push.apple.com", "fcm.googleapis.com"]) {
    device.endpoint = "https://" + host + "/test"
    assert.ok(validDevice(device))
    const request = generateRequestDetails(device, "test", {
      vapidDetails: { subject: "https://example.org", ...generateVAPIDKeys() },
    })
    assert.equal(request.headers["Content-Encoding"], "aes128gcm")
    assert.match(String(request.headers.Authorization), /^vapid /)
  }
  for (const endpoint of [
    "https://localhost/test",
    "https://web.push.apple.com.example.org/test",
    "http://fcm.googleapis.com/test",
  ]) {
    assert.equal(validDevice({ ...device, endpoint }), false)
  }
  assert.equal(
    validDevice({ ...device, keys: { ...device.keys, auth: "" } }),
    false
  )
})

test("worker displays invitations and only opens same-origin destinations", async () => {
  const handlers = new Map<string, (event: unknown) => void>()
  const opened: string[] = []
  let notification: { data: { url: string }; body: string } | undefined
  runInNewContext(readFileSync("public/sw.js", "utf8"), {
    URL,
    self: {
      location: { origin: "https://example.org" },
      addEventListener: handlers.set.bind(handlers),
      registration: {
        showNotification: (title: string, options: typeof notification) => {
          assert.equal(title, "Invite")
          notification = options
        },
      },
      clients: {
        matchAll: async () => [],
        openWindow: (url: string) => opened.push(url),
      },
    },
  })
  let pending: Promise<unknown> | undefined
  const waitUntil = (task: Promise<unknown>) => {
    pending = task
  }
  handlers.get("push")!({
    data: {
      json: () => ({ title: "Invite", body: "Join us", url: "/notifications" }),
    },
    waitUntil,
  })
  await pending
  assert.equal(notification?.body, "Join us")
  for (const data of [notification?.data, { url: "//example.net" }]) {
    handlers.get("notificationclick")!({
      notification: { close() {}, data },
      waitUntil,
    })
    await pending
  }
  assert.deepEqual(opened, ["https://example.org/notifications"])
})
