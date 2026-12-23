"use client"

import { useEffect } from "react"
import { connectCollabSession } from "@/lib/collab/provider"
import { attachRoom } from "@/lib/plugins/rooms"
import type { NoteDocument } from "@/lib/types"
import { ExtensionSlot } from "./extension-slots"

export function DocumentSurface({
  note,
  shareContext,
  writable,
  manageable,
}: {
  note: NoteDocument
  shareContext?: string
  writable: boolean
  manageable: boolean
}) {
  useEffect(() => {
    let closed = false
    let close: (() => void) | undefined
    void connectCollabSession(note.id, shareContext)
      .then(async (session) => {
        if (!session) return
        if (closed) return session.destroy()
        close = () => session.destroy()
        await session.whenSynced
        if (closed) return
        const detach = attachRoom(note.id, session)
        close = () => {
          detach()
          session.destroy()
        }
      })
      .catch((error) =>
        console.error("Document collaboration unavailable", error),
      )
    return () => {
      closed = true
      close?.()
    }
  }, [note.id, shareContext])
  return (
    <ExtensionSlot
      name="editor"
      note={note}
      writable={writable}
      manageable={manageable}
    >
      <ExtensionSlot
        name={"document:" + note.documentType}
        note={note}
        writable={writable}
        manageable={manageable}
      >
        <div className="p-6" role="status">
          Waiting for the document extension.{" "}
          <a
            className="underline"
            href={"/api/notes/" + note.id + "/state?export"}
          >
            Download a copy
          </a>
        </div>
      </ExtensionSlot>
    </ExtensionSlot>
  )
}
