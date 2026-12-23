import { NextResponse } from "next/server"

import { buildLineHistory } from "@/lib/collab/line-history"
import { noteVersions } from "@/lib/collab/versions"
import { memberships, notes, oid, toNote, users } from "@/lib/db"
import { identityImagePath } from "@/lib/identity-image-path"
import { canReadNote } from "@/lib/permissions"
import { getCurrentUser } from "@/lib/server/session"

export const GET = async (
  request: Request,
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

  const url = new URL(request.url)
  const line = Number(url.searchParams.get("line"))
  if (!Number.isInteger(line) || line < 1) {
    return NextResponse.json({ error: "Invalid line." }, { status: 400, headers })
  }

  const versions = await (await noteVersions())
    .find({ noteId: id })
    .project({ content: 1, createdAt: 1, createdBy: 1 })
    .sort({ createdAt: 1 })
    .limit(200)
    .toArray()

  const entries = buildLineHistory(
    versions.map((version) => ({
      id: version._id.toHexString(),
      createdAt: version.createdAt.toISOString(),
      createdBy: version.createdBy?.toHexString() ?? null,
      content: version.content,
    })),
    line,
    note.content
  )

  const authorIds = [
    ...new Set(entries.map((entry) => entry.createdBy).filter(Boolean) as string[]),
  ]
    .map((value) => oid(value))
    .filter((id): id is NonNullable<typeof id> => id != null)
  const authors = authorIds.length
    ? await (await users())
        .find({ _id: { $in: authorIds } })
        .project({ name: 1, avatar: 1 })
        .toArray()
    : []
  const authorById = new Map(
    authors.map((author) => [
      author._id.toHexString(),
      {
        id: author._id.toHexString(),
        name: author.name,
        avatarUrl: author.avatar
          ? identityImagePath(
              "account",
              author._id.toHexString(),
              author.avatar.id.toHexString()
            )
          : undefined,
      },
    ])
  )

  return NextResponse.json(
    {
      line,
      edits: entries.map((entry) => ({
        ...entry,
        author: entry.createdBy ? authorById.get(entry.createdBy) ?? null : null,
      })),
    },
    { headers }
  )
}
