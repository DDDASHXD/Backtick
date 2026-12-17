import type { NotePatch } from "../server/store"
import type { NoteDocument } from "../types"

export async function readDocument(id: string): Promise<NoteDocument> {
  const response = await fetch(
    "/api/notes/" + encodeURIComponent(id) + "/state?document",
    { cache: "no-store" },
  )
  if (!response.ok) throw Error("Document unavailable")
  return response.json()
}
export async function patchDocument(id: string, patch: NotePatch) {
  const response = await fetch("/api/notes/" + encodeURIComponent(id), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  })
  const result = await response.json()
  if (!response.ok)
    throw Object.assign(Error(result.error), {
      status: response.status,
      revision: result.revision,
    })
  return result
}
