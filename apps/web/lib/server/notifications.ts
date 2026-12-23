import { ObjectId } from "mongodb"
import { revalidatePath } from "next/cache"

import {
  invites,
  memberships,
  notifications,
  oid,
  workspaces,
  type NotificationDoc,
} from "@/lib/db"
import { pushInbox } from "@/lib/server/push"
import { getCurrentUser } from "@/lib/server/session"
import type { NotificationRecord } from "@/lib/types"

const pageSize = 25

export const deliverNotification = async (
  notification: Pick<
    NotificationDoc,
    "recipientId" | "title" | "body" | "event"
  >,
  dedupeKey: string
) => {
  const result = await (
    await notifications()
  ).updateOne(
    { dedupeKey },
    {
      $setOnInsert: {
        ...notification,
        _id: new ObjectId(),
        createdAt: new Date(),
        readAt: null,
      },
    },
    { upsert: true }
  )
  if (result.upsertedId) pushInbox(notification, result.upsertedId.toString())
}

const countUnread = async (recipientId: ObjectId) =>
  (await notifications()).countDocuments({ recipientId, readAt: null })

export const getUnreadNotificationCount = async () => {
  const user = await getCurrentUser()
  return user ? countUnread(user._id) : null
}

export const getNotificationInbox = async (before?: string) => {
  const user = await getCurrentUser()
  if (!user) return null
  const recipientId = user._id
  const cursor = before ? oid(before) : null
  const collection = await notifications()
  const [results, unread] = await Promise.all([
    collection
      .find({ recipientId, ...(cursor ? { _id: { $lt: cursor } } : {}) })
      .sort({ _id: -1 })
      .limit(pageSize + 1)
      .toArray(),
    countUnread(recipientId),
  ])
  const page = results.slice(0, pageSize)
  if (!page.length) return { items: [], unread, older: null }
  const invitations = await (
    await invites()
  )
    .find({
      recipientId,
      _id: { $in: page.flatMap(({ event }) => event.type === "invitation" ? [event.inviteId] : []) },
    })
    .toArray()
  const byId = new Map(
    invitations.map((invite) => [invite._id.toString(), invite])
  )
  const acceptedWorkspaces = invitations.flatMap((invite) =>
    invite.acceptedAt && invite.workspaceId ? [invite.workspaceId] : []
  )
  const joined = acceptedWorkspaces.length
    ? await (
        await memberships()
      )
        .find({ userId: recipientId, workspaceId: { $in: acceptedWorkspaces } })
        .toArray()
    : []
  const spaces = joined.length
    ? await (
        await workspaces()
      )
        .find({ _id: { $in: joined.map((item) => item.workspaceId) } })
        .toArray()
    : []
  const workspaceSlugs = new Map(
    spaces.map((item) => [item._id.toString(), item.slug])
  )
  const now = new Date()
  const items = page.map((item): NotificationRecord => {
    const common = {
      id: item._id.toString(),
      title: item.title,
      body: item.body,
      createdAt: item.createdAt.toISOString(),
      readAt: item.readAt?.toISOString() ?? null,
    }
    if (item.event.type !== "invitation")
      return { ...common, event: { ...item.event, status: item.event.type } }
    const invite = byId.get(item.event.inviteId.toString())
    let status: NotificationRecord["event"]["status"] = "unavailable"
    if (invite?.acceptedAt) status = "accepted"
    else if (invite?.declinedAt) status = "declined"
    else if (invite) status = invite.expiresAt <= now ? "expired" : "pending"
    const slug = invite?.workspaceId
      ? workspaceSlugs.get(invite.workspaceId.toString())
      : null
    return {
      ...common,
      event: {
        type: item.event.type,
        status,
        href: slug ? `/w/${slug}` : null,
      },
    }
  })
  return {
    items,
    unread,
    older: results.length > pageSize ? items[pageSize - 1].id : null,
  }
}

export const markNotificationReadFor = async (notificationId: string) => {
  const id = typeof notificationId === "string" ? oid(notificationId) : null
  const user = await getCurrentUser()
  if (!id || !user)
    return { ok: false as const, error: "Notification not found." }
  const result = await (
    await notifications()
  ).updateOne({ _id: id, recipientId: user._id }, [
    { $set: { readAt: { $ifNull: ["$readAt", "$$NOW"] } } },
  ])
  if (!result.matchedCount)
    return { ok: false as const, error: "Notification not found." }
  revalidatePath("/notifications")
  return { ok: true as const }
}

export const markAllNotificationsReadFor = async () => {
  const user = await getCurrentUser()
  if (!user) return { ok: false as const, error: "Sign in first." }
  await (
    await notifications()
  ).updateMany(
    { recipientId: user._id, readAt: null },
    { $set: { readAt: new Date() } }
  )
  revalidatePath("/notifications")
  return { ok: true as const }
}
