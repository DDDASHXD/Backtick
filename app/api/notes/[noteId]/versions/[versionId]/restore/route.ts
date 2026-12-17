import {patchNoteFor} from "@/lib/server/store"
import { NextResponse } from "next/server"

import { applyNoteContent } from "@/lib/collab/server"
import { getNoteVersion, insertNoteVersion } from "@/lib/collab/versions"
import { memberships, notes, oid, toNote } from "@/lib/db"
import { canWriteNote } from "@/lib/permissions"
import { getCurrentUser } from "@/lib/server/session"

export const POST = async (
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
  const record = toNote(note, false)
  if (!canWriteNote({ id: user._id.toString() }, record, membership)) {
    return NextResponse.json({ error: "You cannot restore this note." }, { status: 403, headers })
  }
  const version = await getNoteVersion(noteId, versionId)
  if (!version) {
    return NextResponse.json({ error: "Version not found." }, { status: 404, headers })
  }
  if(note.documentType) {
    const result = await patchNoteFor(user,noteId,{revision:note.revision,content:version.content})
    if(!result.ok) return NextResponse.json({error:result.error},{status:result.status,headers})
    const saved=await (await notes()).findOne({_id:id,revision:result.revision})
    if(!saved) return NextResponse.json({error:"Document changed."},{status:409,headers})
    await insertNoteVersion({noteId:id,content:saved.content,revision:saved.revision,kind:"auto",label:"Restored document",createdBy:user._id})
    return NextResponse.json({...result,content:saved.content},{headers})
  }
  const applied = await applyNoteContent(noteId, version.content)
  if (!applied.ok) {
    return NextResponse.json({ error: applied.error }, { status: 404, headers })
  }
  await insertNoteVersion({
    noteId: id,
    content: applied.note.content,
    revision: applied.note.revision,
    kind: "auto",
    label: `Restored from ${version.label || version.createdAt.toISOString()}`,
    createdBy: user._id,
  })
  return NextResponse.json(
    {
      revision: applied.note.revision,
      content: applied.note.content,
      title: applied.note.title,
      autoTitle: applied.note.autoTitle === true,
    },
    { headers }
  )
}
