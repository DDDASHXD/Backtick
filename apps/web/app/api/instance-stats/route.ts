import {
  collectInstanceHeartbeat,
  readInstanceStatsCount,
} from "@/lib/server/instance-stats"

export const dynamic = "force-dynamic"

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store",
}

const hits = new Map<string, { count: number; resetAt: number }>()
const windowMs = 60 * 60 * 1000
const maxHits = 60

const clientKey = (request: Request) =>
  request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
  request.headers.get("x-real-ip")?.trim() ||
  "unknown"

const allowRequest = (request: Request) => {
  const now = Date.now()
  const key = clientKey(request)
  const current = hits.get(key)
  if (hits.size > 1000) {
    for (const [entry, value] of hits) {
      if (value.resetAt <= now) hits.delete(entry)
    }
  }
  if (!current || current.resetAt <= now) {
    hits.set(key, { count: 1, resetAt: now + windowMs })
    return true
  }
  if (current.count >= maxHits) return false
  current.count += 1
  return true
}

export const OPTIONS = async () => new Response(null, { status: 204, headers: cors })

export const GET = async () => {
  try {
    const result = await readInstanceStatsCount()
    if (!result.ok)
      return Response.json({ error: result.error }, { status: result.status, headers: cors })
    return Response.json(
      { count: result.count },
      { headers: { ...cors, "Cache-Control": "public, max-age=300" } },
    )
  } catch (error) {
    console.error("Could not read Backtick instance stats", error)
    return Response.json(
      { error: "Instance stats are unavailable." },
      { status: 503, headers: cors },
    )
  }
}

export const POST = async (request: Request) => {
  if (!allowRequest(request))
    return Response.json({ error: "Too many heartbeats." }, { status: 429, headers: cors })
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: "Invalid instance heartbeat." }, { status: 400, headers: cors })
  }
  try {
    const result = await collectInstanceHeartbeat(body)
    if (!result.ok)
      return Response.json({ error: result.error }, { status: result.status, headers: cors })
    return Response.json({ ok: true }, { headers: cors })
  } catch (error) {
    console.error("Could not store Backtick instance heartbeat", error)
    return Response.json(
      { error: "Instance stats are unavailable." },
      { status: 503, headers: cors },
    )
  }
}
