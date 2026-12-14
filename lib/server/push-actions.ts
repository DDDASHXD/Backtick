"use server"
import { cookies } from "next/headers"
import { decodeSession, SESSION_COOKIE } from "@/lib/cookie"
import { oid, sessions, users } from "@/lib/db"
import type { DevicePush } from "@/lib/push"
import { getCurrentUser } from "@/lib/server/session"
import { validDevice } from "@/lib/server/push"

export async function saveReminderPreference(enabled: boolean) {
  const user = await getCurrentUser()
  if (!user || typeof enabled !== "boolean") return false
  const result = await (await users()).updateOne(
    { _id: user._id }, { $set: { remindersEnabled: enabled } }
  )
  return Boolean(result.matchedCount)
}

async function currentSession() {
  const user = await getCurrentUser()
  const token = decodeSession((await cookies()).get(SESSION_COOKIE)?.value)
  const id = token && oid(token.sid)
  if (!user || !id) throw new Error("Sign in first.")
  return { _id: id, userId: user._id, expiresAt: { $gt: new Date() } }
}

export async function deviceSettings() {
  const session = await (await sessions()).findOne(await currentSession())
  return session?.push
    ? { endpoint: session.push.endpoint, topics: session.push.topics }
    : null
}

export async function saveDevice(device: DevicePush | null) {
  const filter = await currentSession()
  const collection = await sessions()
  if (device === null)
    return !!(await collection.updateOne(filter, { $unset: { push: "" } }))
      .matchedCount
  if (!validDevice(device)) return false
  const {
    endpoint,
    keys: { auth, p256dh },
    topics,
  } = device
  await collection.updateMany(
    { _id: { $ne: filter._id }, "push.endpoint": endpoint },
    { $unset: { push: "" } }
  )
  return !!(
    await collection.updateOne(filter, {
      $set: { push: { endpoint, keys: { auth, p256dh }, topics } },
    })
  ).matchedCount
}
