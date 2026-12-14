import type { Awareness } from "y-protocols/awareness"

const timers = new WeakMap<Awareness, ReturnType<typeof setTimeout>>()

export const showMcpEditor = (awareness: Awareness) => {
  clearTimeout(timers.get(awareness))
  awareness.setLocalState({
    user: { id: "mcp", name: "AI assistant (MCP)", color: "#7c3aed" },
  })
  const timer = setTimeout(() => {
    timers.delete(awareness)
    if (!awareness.doc.isDestroyed) awareness.setLocalState(null)
  }, 8000)
  timer.unref()
  timers.set(awareness, timer)
}
