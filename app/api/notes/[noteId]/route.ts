import { NextResponse } from "next/server"

import { getCurrentUser } from "@/lib/server/session"
import { createQuickNoteFor, patchNoteFor, type NotePatch } from "@/lib/server/store"

export const POST = async (
  request: Request,
  context: { params: Promise<{ noteId: string }> }
) => {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 })
  }
  const { noteId } = await context.params
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 })
  }
  const result = await createQuickNoteFor(user, noteId, body)
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  return NextResponse.json({ revision: result.revision }, { status: 201 })
}

export const PATCH = async (
  request: Request,
  context: { params: Promise<{ noteId: string }> }
) => {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 })
  }
  const { noteId } = await context.params
  let body: NotePatch
  try {
    body = (await request.json()) as NotePatch
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 })
  }
  const result = await patchNoteFor(user, noteId, body)
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, revision: result.revision },
      { status: result.status }
    )
  }
  return NextResponse.json({
    revision: result.revision,
    updatedAt: result.updatedAt,
    title: result.title,
    autoTitle: result.autoTitle,
  })
}
