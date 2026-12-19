import { meili } from "@/lib/server/meili"
import { getClient } from "@/lib/db"

export const dynamic = "force-dynamic"

export const GET = async () => {
  const headers = { "Cache-Control": "no-store" }
  try {
    await Promise.all([getClient().db().command({ ping: 1 }), meili("/version")])
    return Response.json({ ok: true }, { headers })
  } catch {
    return Response.json({ ok: false }, { status: 503, headers })
  }
}
