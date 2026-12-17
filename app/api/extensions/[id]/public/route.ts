import { core } from "@/lib/plugins/core"
import { matches } from "@/lib/plugins/mounts"
import { host } from "@/lib/plugins/native-server"
import { safe } from "@/lib/plugins/store"

// Public handlers never inherit the authenticated route's user contract.
async function dispatch(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const entry = host.entries.get(id)
  const url = new URL(req.url)
  url.pathname = req.headers.get("x-backtick-path") ?? ""
  if (
    safe() ||
    !entry?.publicHandler ||
    !req.headers.has("x-backtick-path") ||
    !entry.mounts?.some((prefix) => matches(url.pathname, prefix))
  )
    return new Response(null, { status: 404 })
  const request = new Request(url, {
    method: req.method,
    headers: req.headers,
    body: req.body,
    signal: req.signal,
    duplex: "half",
  } as RequestInit)
  return entry.publicHandler(request, null, core)
}
export {
  dispatch as GET,
  dispatch as HEAD,
  dispatch as POST,
  dispatch as PATCH,
  dispatch as PUT,
  dispatch as DELETE,
  dispatch as OPTIONS,
}
