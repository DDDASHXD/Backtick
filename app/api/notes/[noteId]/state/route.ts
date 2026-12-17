import {resolveDocument,exportDocument} from "@/lib/plugins/documents"
import { NextResponse } from "next/server"

import { memberships, notes, oid, toNote } from "@/lib/db"
import { canReadNote } from "@/lib/permissions"
import { getCurrentUser } from "@/lib/server/session"

export const GET = async (
  _request: Request,
  context: { params: Promise<{ noteId: string }> }
) => {
  const headers = { "Cache-Control": "private, no-store" }
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401, headers })
  }
  const { noteId } = await context.params
  const id = oid(noteId)
  if (!id) {
    return NextResponse.json({ error: "Note not found." }, { status: 404, headers })
  }
  const note = await (await notes()).findOne({ _id: id, deletedAt: null })
  if (!note) {
    return NextResponse.json({ error: "Note not found." }, { status: 404, headers })
  }
  const membership = await (await memberships()).findOne({
    workspaceId: note.workspaceId,
    userId: user._id,
  })
  if (!canReadNote({ id: user._id.toString() }, toNote(note, false), membership)) {
    return NextResponse.json({ error: "Note not found." }, { status: 404, headers })
  }
  const resolved = await resolveDocument(toNote(note,true),{id:user._id.toString()})
  const query = new URL(_request.url).searchParams
  if (query.has("export")) return exportDocument(resolved,{id:user._id.toString()})
  if (query.has("document")) return NextResponse.json(resolved,{headers})
  return NextResponse.json(
    {
      documentType:note.documentType,
      revision: note.revision,
      title: resolved.title,
      autoTitle: note.autoTitle === true,
      updatedAt: note.updatedAt.toISOString(),
    },
    { headers }
  )
}
