import { getCurrentUser } from "@/lib/server/session"
import { core } from "@/lib/plugins/core"
import { host } from "@/lib/plugins/native-server"
import { safe } from "@/lib/plugins/store"
async function route(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser()
  if (
    !user ||
    safe() ||
    req.headers.get("x-backtick") !== "plugins" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return new Response(null, { status: 403 })
  const { id } = await params
  const handler = host.entries.get(id)?.handler
  if (!handler) return new Response(null, { status: 404 })
  try {
    return await handler(req, user, core)
  } catch (error) {
    console.error(id, error)
    return new Response(null, { status: 500 })
  }
}
export {
  route as HEAD,
  route as OPTIONS,
  route as GET,
  route as POST,
  route as DELETE,
  route as PUT,
  route as PATCH,
}
