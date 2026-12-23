import type { Awareness } from "y-protocols/awareness"

import type { CollabPeer } from "@/lib/collab/provider"

export const peersFromAwareness = (awareness: Awareness, localId: string): CollabPeer[] => {
  const peers: CollabPeer[] = []
  awareness.getStates().forEach((state, clientId) => {
    const user = state.user as CollabPeer | undefined
    if (!user?.id || !user.name || !user.color) return
    if (user.id === localId && clientId === awareness.clientID) return
    if (peers.some((peer) => peer.id === user.id)) return
    peers.push({
      id: user.id,
      name: user.name,
      color: user.color,
      ...(typeof user.avatarUrl === "string" && user.avatarUrl
        ? { avatarUrl: user.avatarUrl }
        : {}),
    })
  })
  return peers
}

export const subscribeAwareness = (
  awareness: Awareness,
  onChange: () => void
) => {
  const handler = () => onChange()
  awareness.on("change", handler)
  return () => awareness.off("change", handler)
}
