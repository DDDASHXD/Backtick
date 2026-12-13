import type { CollabServerHandles } from "@/lib/collab/server"

const globalForCollab = globalThis as unknown as {
  backtickCollab?: CollabServerHandles
}

export const setCollabRuntime = (handles: CollabServerHandles) => {
  globalForCollab.backtickCollab = handles
}

export const getCollabRuntime = () => globalForCollab.backtickCollab ?? null
