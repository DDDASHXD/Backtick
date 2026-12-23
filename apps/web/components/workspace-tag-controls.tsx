"use client"

import { useRouter } from "next/navigation"

import { TagEditor } from "@backtick/ui/workspace-tag-controls"
import type { NoteRecord } from "@/lib/types"

export {
  NoteTags,
  TagCheckbox,
  TagEditor,
  WorkspaceTagFilter,
} from "@backtick/ui/workspace-tag-controls"

export const WorkspaceNoteTagEditor = ({
  note,
  tags,
  onClose,
}: {
  note: Pick<NoteRecord, "id" | "revision" | "tags" | "title">
  tags: string[]
  onClose: () => void
}) => {
  const router = useRouter()
  return (
    <TagEditor
      title={note.title}
      initialTags={note.tags}
      tags={tags}
      onClose={onClose}
      onSave={async (selected) => {
        const response = await fetch(`/api/notes/${note.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ revision: note.revision, tags: selected }),
        })
        if (response.status === 409) {
          router.refresh()
          return {
            conflict: true,
            error:
              "This note changed elsewhere. Cancel and reopen Edit tags to use the latest version.",
          }
        }
        if (!response.ok) {
          const result = await response.json().catch(() => null)
          return { error: result?.error ?? "Could not save tags. Try again." }
        }
        router.refresh()
      }}
    />
  )
}
