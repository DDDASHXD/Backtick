import { getCurrentUser } from "@/lib/server/session"
import { admin, adminInput } from "@/lib/plugins/store"
import { input, workspaceApi } from "@/lib/plugins/workspace"
import { ZodError } from "zod"
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (
    !user ||
    req.headers.get("x-backtick") !== "plugins" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return new Response(null, { status: 403 })
  try {
    const reader = req.body!.getReader(),
      pieces = []
    let n = 0
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      n += value.length
      if (n > 3000000) return new Response(null, { status: 413 })
      pieces.push(value)
    }
    const body = JSON.parse(Buffer.concat(pieces).toString())
    if (body.workspace)
      return Response.json(await workspaceApi(user, input.parse(body)))
    if (user.role !== "admin") return new Response(null, { status: 403 })
    return Response.json(await admin(adminInput.parse(body)))
  } catch (e) {
    const message =
      e instanceof ZodError
        ? e.issues[0]?.message
        : e instanceof Error && /^[a-zA-Z .-]{1,100}$/.test(e.message)
          ? e.message
          : "Plugin request rejected"
    return Response.json({ error: message }, { status: 400 })
  }
}
