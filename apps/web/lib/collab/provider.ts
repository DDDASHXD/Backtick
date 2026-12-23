import { HocuspocusProvider } from "@hocuspocus/provider"
import type { Awareness } from "y-protocols/awareness"
import * as Y from "yjs"

import { CONTENT_FIELD, noteRoomName } from "@/lib/collab/config"

export type CollabPeer = {
  id: string
  name: string
  color: string
  avatarUrl?: string
}

export type CollabSession = {
  doc: Y.Doc
  ytext: Y.Text
  provider: HocuspocusProvider
  awareness: Awareness
  undoManager: Y.UndoManager
  canWrite: boolean
  local: CollabPeer
  whenSynced: Promise<void>
  destroy: () => void
}

export type CollabTokenResponse = {
  token: string
  room: string
  wsUrl: string
  canWrite: boolean
  user: CollabPeer
}

export const fetchCollabToken = async (noteId: string, shareSlug?: string | null) => {
  const response = await fetch(`/api/notes/${noteId}/collab-token`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(shareSlug ? { "x-backtick-share": shareSlug } : {}),
    },
    body: JSON.stringify({ shareSlug: shareSlug ?? null }),
  })
  if (!response.ok) return null
  return (await response.json()) as CollabTokenResponse
}

export const connectCollabSession = async (
  noteId: string,
  shareSlug?: string | null
): Promise<CollabSession | null> => {
  const auth = await fetchCollabToken(noteId, shareSlug)
  if (!auth) return null

  const doc = new Y.Doc()
  const ytext = doc.getText(CONTENT_FIELD)
  const undoManager = new Y.UndoManager(ytext)
  const provider = new HocuspocusProvider({
    url: auth.wsUrl,
    name: auth.room || noteRoomName(noteId),
    document: doc,
    token: auth.token,
  })

  provider.setAwarenessField("user", {
    id: auth.user.id,
    name: auth.user.name,
    color: auth.user.color,
    ...(auth.user.avatarUrl ? { avatarUrl: auth.user.avatarUrl } : {}),
  })

  const whenSynced = new Promise<void>((resolve) => {
    if (provider.isSynced) {
      resolve()
      return
    }
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      provider.off("synced", finish)
      provider.off("authenticationFailed", finish)
      provider.off("close", finish)
      window.clearTimeout(timer)
      resolve()
    }
    provider.on("synced", finish)
    provider.on("authenticationFailed", finish)
    provider.on("close", finish)
    // Soft cap so callers that await sync never hang forever.
    const timer = window.setTimeout(finish, 4_000)
  })

  return {
    doc,
    ytext,
    provider,
    awareness: provider.awareness!,
    undoManager,
    canWrite: auth.canWrite,
    local: auth.user,
    whenSynced,
    destroy: () => {
      undoManager.destroy()
      provider.destroy()
      doc.destroy()
    },
  }
}

/** @deprecated Local stub kept for type compatibility during migration. */
export type CollabUpdate = {
  noteId: string
  revision: number
}

export type CollabProvider = {
  readonly kind: "local" | "remote"
  connect: (noteId: string) => void
  disconnect: () => void
  broadcastLocal: (update: CollabUpdate) => void
}

export const localCollabProvider: CollabProvider = {
  kind: "local",
  connect: () => {},
  disconnect: () => {},
  broadcastLocal: () => {},
}
