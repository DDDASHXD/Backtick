import { createHmac } from "node:crypto"

import { DEFAULT_COLLAB_DEV_PORT } from "@/lib/collab/config"
import { getCollabRuntime } from "@/lib/collab/runtime"
import { sessionSecret } from "@/lib/cookie"

export const mcpNotificationSecret = () =>
  createHmac("sha256", sessionSecret()).update("backtick:internal:mcp-edit").digest("hex")

// The durable write already succeeded. Only the note ID crosses the internal API.
export const notifyMcpEdit = async (noteId: string) => {
  try {
    const runtime = getCollabRuntime()
    if (runtime) return await runtime.syncMcpEdit(noteId)
    const base = process.env.COLLAB_INTERNAL_URL ||
      `http://127.0.0.1:${process.env.COLLAB_PORT || DEFAULT_COLLAB_DEV_PORT}`
    const response = await fetch(new URL("/internal/mcp-edit", base), {
      method: "POST",
      headers: { "content-type": "application/json", "x-backtick-collab-secret": mcpNotificationSecret() },
      body: JSON.stringify({ noteId }),
      signal: AbortSignal.timeout(3000),
      redirect: "error",
    })
    if (!response.ok) throw new Error(`Collaboration server returned ${response.status}`)
  } catch (error) {
    console.warn("MCP edit saved but live notification failed", error)
  }
}
