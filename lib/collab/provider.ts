// Live collaboration is not implemented. The editor calls this provider
// after it loads a note and after each save. A future realtime provider
// can replace `localCollabProvider` without changing the note document:
// notes stay a markdown string plus an integer revision.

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
