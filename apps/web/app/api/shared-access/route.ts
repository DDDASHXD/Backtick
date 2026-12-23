import { folders, oid } from "@/lib/db"
import { getCurrentUser } from "@/lib/server/session"
import { scopeFor, liveAccess, isGrant } from "@/lib/server/grants"
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams
  const context = request.headers.get("x-backtick-share")
  const id = oid(query.get("id") ?? "")
  const user = await getCurrentUser()
  const userId = user?._id ?? null
  const reply = (write?: boolean) =>
    Response.json(
      { write: write ?? null },
      { headers: { "Cache-Control": "private, no-store" } },
    )
  if (!id || !isGrant(context)) return reply()
  if (query.get("kind") === "note")
    return reply((await liveAccess(String(id), userId, context))?.write)
  const folder = await (await folders()).findOne({ _id: id, deletedAt: null })
  if (!folder) return reply()
  const scope = await scopeFor(folder.workspaceId, userId, context)
  const access = scope.folder(id)
  return reply(access.read ? access.write : undefined)
}
