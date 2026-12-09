export type NoteVersionKind = "auto" | "named"

export type VersionSummary = {
  id: string
  createdAt: string
  createdBy: string | null
  kind: NoteVersionKind
  label: string | null
  revision: number
  preview: string
}
