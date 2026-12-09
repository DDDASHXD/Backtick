import { NextResponse } from "next/server"

import { snapshotFromNote, listNoteVersions } from "@/lib/collab/versions"
import { memberships, notes, oid, toNote } from "@/lib/db"
import { canReadNote, canWriteNote } from "@/lib/permissions"
import { getCurrentUser } from "@/lib/server/session"

const access = async (noteId: string) => {
  const user = await getCurrentUser()
  if (!user) return { error: "Sign in first." as const, status: 401 as const }
  const id = oid(noteId)
  if (!id) return { error: "Note not found." as const, status: 404 as const }
  const note = await (await notes()).findOne({ _id: id, deletedAt: null })
  if (!note) return { error: "Note not found." as const, status: 404 as const }
  const membership = await (await memberships()).findOne({
    workspaceId: note.workspaceId,
    userId: user._id,
  })
  const record = toNote(note, false)
  const viewer = { id: user._id.toString() }
  if (!canReadNote(viewer, record, membership)) {
    return { error: "Note not found." as const, status: 404 as const }
  }
  return { user, note, membership, viewer, record }
}

export const GET = async (
  _request: Request,
  context: { params: Promise<{ noteId: string }> }
) => {
  const headers = { "Cache-Control": "private, no-store" }
  const { noteId } = await context.params
  const result = await access(noteId)
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status, headers })
  }
  return NextResponse.json({ versions: await listNoteVersions(noteId) }, { headers })
}

export const POST = async (
  request: Request,
  context: { params: Promise<{ noteId: string }> }
) => {
  const headers = { "Cache-Control": "private, no-store" }
  const { noteId } = await context.params
  const result = await access(noteId)
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status, headers })
  }
  if (!canWriteNote(result.viewer, result.record, result.membership)) {
    return NextResponse.json({ error: "You cannot save a version of this note." }, { status: 403, headers })
  }
  let label = "Named version"
  try {
    const body = (await request.json()) as { label?: string }
    if (typeof body.label === "string" && body.label.trim()) label = body.label.trim().slice(0, 120)
  } catch {
    // default label
  }
  const version = await snapshotFromNote(result.note, {
    kind: "named",
    label,
    createdBy: result.user._id,
  })
  return NextResponse.json(
    {
      id: version._id.toHexString(),
      createdAt: version.createdAt.toISOString(),
      kind: version.kind,
      label: version.label,
      revision: version.revision,
    },
    { status: 201, headers }
  )
}
