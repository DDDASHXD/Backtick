import type { ViewMode } from "@/lib/view-mode"

type EditorBridge = {
  read: () => string | undefined
  edit: (base: string, changes: {from:number,to:number,insert:string}[]) => void
  noteId: string
  wrap: (before: string, after?: string) => void
  prefixLines: (prefix: string) => void
  insert: (text: string) => void
  undo: () => void
  redo: () => void
  focus: () => void
  openImage: () => void
}

const listeners = new Set<() => void>()
let version = 0
const notify = () => {
  version += 1
  for (const listener of listeners) listener()
}

export const subscribeNoteActions = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const getNoteActionsVersion = () => version

let bridge: EditorBridge | null = null

export const setEditorBridge = (next: EditorBridge | null) => {
  bridge = next
  notify()
}

export const getEditorBridge = (noteId: string | null) =>
  bridge?.noteId === noteId ? bridge : null

type NoteUi = {
  noteId: string
  viewMode: ViewMode | "plugin"
  setViewMode: (mode: ViewMode) => void
  overlayOpen: boolean
  sharePath?: string
  openShare?: () => void
  openPublish?: () => void
  flush: () => Promise<number>
}

let noteUi: NoteUi | null = null

export const registerNoteUi = (next: NoteUi | null) => {
  noteUi = next
  notify()
}

export const getNoteUi = (noteId: string | null) => (noteUi?.noteId === noteId ? noteUi : null)
