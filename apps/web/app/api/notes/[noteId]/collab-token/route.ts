import {grantNote,isGrant} from "@/lib/server/grants"
import { NextResponse } from "next/server"

import { collabWsUrl, noteRoomName } from "@/lib/collab/config"
import { collaboratorColor, signCollabToken } from "@/lib/collab/token"
import { memberships, notes, oid, toNote } from "@/lib/db"
import { identityImagePath } from "@/lib/identity-image-path"
import { canReadNote, canWriteNote } from "@/lib/permissions"
import { canWriteFromContext, isCurrentShare } from "@/lib/server/note-surfaces"
import { getCurrentUser } from "@/lib/server/session"

export const POST = async (
  request: Request,
  context: { params: Promise<{ noteId: string }> }
) => {
  const headers = { "Cache-Control": "private, no-store" }
  const user = await getCurrentUser()
  const access = request.headers.get("x-backtick-share")
  if(isGrant(access)){
    const {noteId}=await context.params
    const grant=await grantNote(noteId,user?._id??null,access)
    if(!grant)return NextResponse.json({error:"Unavailable"},{status:404,headers})
    const userId=user?._id.toString()??"guest-"+crypto.randomUUID()
    const name=user?.name??"Guest"
    const color=collaboratorColor(userId)
    const canWrite=grant.write
    const token=await signCollabToken({noteId,userId,name,color,canWrite,access})
    return NextResponse.json({token,room:noteRoomName(noteId),wsUrl:collabWsUrl(),canWrite,user:{id:userId,name,color}},{headers})
  }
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
  const record = toNote(note, false)
  const viewer = { id: user._id.toString() }
  if (!canReadNote(viewer, record, membership)) {
    return NextResponse.json({ error: "Note not found." }, { status: 404, headers })
  }

  let body: { shareSlug?: string | null } = {}
  try {
    body = (await request.json()) as { shareSlug?: string | null }
  } catch {
    body = {}
  }
  const requested =
    (typeof body.shareSlug === "string" ? body.shareSlug : null) ||
    request.headers.get("x-backtick-share")
  const shareSlug = isCurrentShare(note, requested) ? requested : null

  const canWrite = shareSlug
    ? canWriteFromContext(user, note, membership, shareSlug)
    : canWriteNote(viewer, record, membership)

  const token = await signCollabToken({
    noteId,
    access:shareSlug??undefined,
    userId: user._id.toString(),
    name: user.name,
    canWrite,
    color: collaboratorColor(user._id.toString()),
  })

  const userId = user._id.toString()
  return NextResponse.json(
    {
      token,
      room: noteRoomName(noteId),
      wsUrl: collabWsUrl(),
      canWrite,
      user: {
        id: userId,
        name: user.name,
        color: collaboratorColor(userId),
        ...(user.avatar
          ? {
              avatarUrl: identityImagePath(
                "account",
                user._id.toHexString(),
                user.avatar.id.toHexString()
              ),
            }
          : {}),
      },
    },
    { headers }
  )
}
