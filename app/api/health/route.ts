import { getClient } from "@/lib/db"

export const dynamic = "force-dynamic"

export const GET = async () => {
  const headers = { "Cache-Control": "no-store" }
  try {
    await getClient().db().command({ ping: 1 })
    return Response.json({ ok: true }, { headers })
  } catch {
    return Response.json({ ok: false }, { status: 503, headers })
  }
}
