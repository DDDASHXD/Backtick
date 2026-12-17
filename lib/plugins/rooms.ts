import type { CollabSession } from "../collab/provider"

type Listener = (session: CollabSession | null) => void
const sessions = new Map<string, CollabSession>()
const listeners = new Map<string, Set<Listener>>()
function notify(id: string) {
  for (const listener of listeners.get(id) ?? []) {
    try {
      listener(sessions.get(id) ?? null)
    } catch (error) {
      console.error(error)
    }
  }
}
export function attachRoom(id: string, session: CollabSession) {
  sessions.set(id, session)
  notify(id)
  return () => {
    if (sessions.get(id) !== session) return
    sessions.delete(id)
    notify(id)
  }
}
export function watchRoom(id: string, listener: Listener) {
  const group = listeners.get(id) ?? new Set<Listener>()
  group.add(listener)
  listeners.set(id, group)
  const stop = () => {
    group.delete(listener)
    if (!group.size) listeners.delete(id)
  }
  try {
    listener(sessions.get(id) ?? null)
  } catch (e) {
    stop()
    throw e
  }
  return stop
}
