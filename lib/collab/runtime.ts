import type { CollabServerHandles } from "@/lib/collab/server"

const globalForCollab = globalThis as unknown as {
  whackmdCollab?: CollabServerHandles
}

export const setCollabRuntime = (handles: CollabServerHandles) => {
  globalForCollab.whackmdCollab = handles
}

export const getCollabRuntime = () => globalForCollab.whackmdCollab ?? null
