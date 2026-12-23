import { markNotificationReadFor } from "@/lib/server/notifications"

export async function POST(request: Request) {
  // A custom header keeps cross-origin forms from changing read state.
  const id = request.headers.get("X-Notification-Id")
  if (!id) return new Response(null, { status: 400 })
  const result = await markNotificationReadFor(id)
  return Response.json(result, { status: result.ok ? 200 : 404 })
}
