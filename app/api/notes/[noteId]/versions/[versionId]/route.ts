import { NextResponse } from "next/server"

import { getNoteVersion } from "@/lib/collab/versions"
import { memberships, notes, oid, toNote } from "@/lib/db"
import { canReadNote } from "@/lib/permissions"
import { getCurrentUser } from "@/lib/server/session"

export const GET = async (
  _request: Request,
  context: { params: Promise<{ noteId: string; versionId: string }> }
) => {
  const headers = { "Cache-Control": "private, no-store" }
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401, headers })
  }
  const { noteId, versionId } = await context.params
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
  const version = await getNoteVersion(noteId, versionId)
  if (!version) {
    return NextResponse.json({ error: "Version not found." }, { status: 404, headers })
  }
  return NextResponse.json(
    {
      id: version._id.toHexString(),
      createdAt: version.createdAt.toISOString(),
      createdBy: version.createdBy?.toHexString() ?? null,
      kind: version.kind,
      label: version.label,
      revision: version.revision,
      content: version.content,
    },
    { headers }
  )
}
