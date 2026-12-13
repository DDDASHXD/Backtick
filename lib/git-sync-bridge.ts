export type GitSyncUiEvent =
  | { type: "new-folder"; parentId: string | null }
  | { type: "folder-settings"; folderId: string }
  | { type: "folder-push"; folderId: string }
  | { type: "folder-pull"; folderId: string }
  | { type: "note-sync"; noteId: string }
  | { type: "note-settings"; noteId: string }
  | { type: "note-push"; noteId: string }
  | { type: "note-pull"; noteId: string }
  | { type: "note-conflict"; noteId: string }

type Listener = (event: GitSyncUiEvent) => void

let listener: Listener | null = null

export const setGitSyncUiListener = (next: Listener | null) => {
  listener = next
}

export const openGitSyncUi = (event: GitSyncUiEvent) => {
  if (!listener) return false
  listener(event)
  return true
}
