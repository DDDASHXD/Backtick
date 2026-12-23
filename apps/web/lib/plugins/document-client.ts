import type { NotePatch } from "../server/store"
import type { NoteDocument } from "../types"

function shareHeaders(id: string): Record<string, string> {
  return typeof window !== "undefined" &&
    window.location.pathname === "/shared/note/" + id
    ? { "x-backtick-share": "grant:direct" }
    : {}
}

export async function readDocument(id: string): Promise<NoteDocument> {
  const response = await fetch(
    "/api/notes/" + encodeURIComponent(id) + "/state?document",
    { cache: "no-store", headers: shareHeaders(id) },
  )
  if (!response.ok) throw Error("Document unavailable")
  return response.json()
}
export async function patchDocument(id: string, patch: NotePatch) {
  const response = await fetch("/api/notes/" + encodeURIComponent(id), {
    method: "PATCH",
    headers: { ...shareHeaders(id), "Content-Type": "application/json" },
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
