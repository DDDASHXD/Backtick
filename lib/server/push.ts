import { after } from "next/server"
import { generateVAPIDKeys, sendNotification } from "web-push"
import type { ObjectId } from "mongodb"
import { appUrl } from "@/lib/cookie"
import {
  getDb,
  memberships,
  sessions,
  users,
  type NoteDoc,
  type UserDoc,
  type WorkspaceDoc,
} from "@/lib/db"
import { canReadNote } from "@/lib/permissions"
import { pushTopics, type DevicePush, type PushTopic } from "@/lib/push"

type Keys = ReturnType<typeof generateVAPIDKeys>
export async function pushKeys() {
  const collection = (await getDb()).collection<Keys & { _id: string }>(
    "push_keys"
  )
  const keys = await collection.findOne({ _id: "vapid" })
  if (keys) return keys
  return (await collection.findOneAndUpdate(
    { _id: "vapid" },
    { $setOnInsert: generateVAPIDKeys() },
    { upsert: true, returnDocument: "after" }
  ))!
}

export function validDevice(device: DevicePush) {
  if (
    typeof device?.endpoint !== "string" ||
    device.endpoint.length > 2048 ||
    typeof device.keys?.auth !== "string" ||
    !/^[\w-]{22}$/.test(device.keys.auth) ||
    typeof device.keys.p256dh !== "string" ||
    !/^[\w-]{87}$/.test(device.keys.p256dh) ||
    !Array.isArray(device.topics) ||
    device.topics.length > Object.keys(pushTopics).length ||
    !device.topics.every(
      (t) => typeof t === "string" && Object.hasOwn(pushTopics, t)
    )
  )
    return false
  try {
    const url = new URL(device.endpoint)
    return (
      url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      [
        "web.push.apple.com",
        "fcm.googleapis.com",
        "updates.push.services.mozilla.com",
      ].includes(url.hostname)
    )
  } catch {
    return false
  }
}

type Message = { title: string; body: string; url: string; notificationId?: string }
async function send(ids: ObjectId[], topic: PushTopic, message: Message) {
  if (!ids.length) return
  const collection = await sessions()
  const devices = await collection
    .find({
      userId: { $in: ids },
      expiresAt: { $gt: new Date() },
      "push.topics": topic,
    })
    .toArray()
  if (!devices.length) return
  const enabled = await (
    await users()
  ).distinct("_id", {
    _id: { $in: devices.map((d) => d.userId) },
    disabled: { $ne: true },
  })
  const { publicKey, privateKey } = await pushKeys()
  const subject = process.env.VAPID_SUBJECT || appUrl()
  const payload = JSON.stringify({
    ...message,
    title: message.title.slice(0, 100),
    body: message.body.slice(0, 360),
  })
  for (let i = 0; i < devices.length; i += 10) {
    await Promise.all(
      devices.slice(i, i + 10).map(async ({ _id, userId, push }) => {
        if (
          !push ||
          !enabled.some((id) => id.equals(userId)) ||
          !validDevice(push)
        )
          return
        try {
          await sendNotification(push, payload, {
            vapidDetails: { subject, publicKey, privateKey },
            TTL: 3600,
            timeout: 8000,
          })
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode
          if (status === 404 || status === 410)
            await collection.updateOne(
              { _id, "push.endpoint": push.endpoint },
              { $unset: { push: "" } }
            )
          else
            console.warn(
              "Web Push delivery failed",
              status ?? "network or configuration error"
            )
        }
      })
    )
  }
}

function schedule(task: () => Promise<void>) {
  const run = () =>
    task().catch(() =>
      console.warn("Could not dispatch Web Push notifications")
    )
  // Standalone MCP processes run outside Next's request context.
  try {
    after(run)
  } catch {
    void run()
  }
}

export function pushInbox({
  recipientId,
  title,
  body,
  event,
}: MessageWithoutUrl, notificationId: string) {
  schedule(() =>
    event.type === "reminder"
      ? send([recipientId], "reminders", { title, body, url: event.href, notificationId })
      : send([recipientId], "invitations", { title, body, url: "/notifications", notificationId })
  )
}
type MessageWithoutUrl = Pick<Message, "title" | "body"> & {
  recipientId: ObjectId
  event: import("@/lib/db").NotificationDoc["event"]
}

export function pushActivity(
  workspace: WorkspaceDoc,
  actor: UserDoc,
  topic: Exclude<PushTopic, "invitations" | "reminders">,
  item: NoteDoc | { name: string },
  previous?: string
) {
  const note = "title" in item ? item : null
  const name = "title" in item ? item.title : item.name
  if (topic === "renamed" && previous === name) return
  const root = "/w/" + encodeURIComponent(workspace.slug)
  const url =
    topic === "trashed"
      ? root + "?view=trash"
      : note
        ? root + "/note/" + note._id
        : root
  const label = previous ? `“${previous}” to “${name}”` : `“${name}”`
  const body = `${actor.name} ${topic} the ${note ? "note" : "folder"} ${label}.`
  schedule(async () => {
    const members = await (
      await memberships()
    )
      .find({ workspaceId: workspace._id, userId: { $ne: actor._id } })
      .toArray()
    const ids = members
      .filter(
        (member) =>
          !note ||
          canReadNote(
            { id: member.userId.toString() },
            {
              createdBy: note.createdBy.toString(),
              readPermission: note.readPermission,
              writePermission: note.writePermission,
              deletedAt: null,
            },
            member
          )
      )
      .map((member) => member.userId)
    await send(ids, topic, { title: workspace.name, body, url })
  })
}
