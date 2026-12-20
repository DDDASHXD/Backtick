import type { CollabServerHandles } from "@/lib/collab/server"

const globalForCollab = globalThis as unknown as {
  backtickCollab?: CollabServerHandles | null
}

export const setCollabRuntime = (handles: CollabServerHandles | null) => {
  globalForCollab.backtickCollab = handles
}

export const getCollabRuntime = () => globalForCollab.backtickCollab ?? null
