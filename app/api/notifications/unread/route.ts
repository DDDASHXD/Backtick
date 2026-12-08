import { getUnreadNotificationCount } from "@/lib/server/notifications"

export const GET = async () => {
  const unread = await getUnreadNotificationCount()
  const headers = { "Cache-Control": "private, no-store" }
  if (unread === null)
    return Response.json({ error: "Sign in first." }, { status: 401, headers })
  return Response.json({ unread }, { headers })
}
