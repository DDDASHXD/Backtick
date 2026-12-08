import { redirect } from "next/navigation"

import { NotificationInbox } from "@/components/notification-inbox"
import { oid } from "@/lib/db"
import { getNotificationInbox } from "@/lib/server/notifications"

const NotificationsPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ before?: string | string[] }>
}) => {
  const { before } = await searchParams
  const cursor = typeof before === "string" && oid(before) ? before : undefined
  const inbox = await getNotificationInbox(cursor)
  if (!inbox) redirect("/sign-in?next=/notifications")
  return <NotificationInbox {...inbox} isOlderPage={Boolean(cursor)} />
}

export default NotificationsPage
