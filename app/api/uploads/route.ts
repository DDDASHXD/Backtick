import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"

import { NextResponse } from "next/server"

import { uploadDir } from "@/lib/cookie"
import { getCurrentUser } from "@/lib/server/session"
import { saveUpload } from "@/lib/server/store"

const TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"])

export const POST = async (request: Request) => {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 })
  }
  const form = await request.formData()
  const file = form.get("file")
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Choose an image." }, { status: 400 })
  }
  if (!TYPES.has(file.type)) {
    return NextResponse.json({ error: "Use a PNG, JPEG, GIF, or WebP image." }, { status: 400 })
  }
  if (file.size > 5 * 1024 * 1024) {
    return NextResponse.json({ error: "Images must be 5 MB or smaller." }, { status: 400 })
  }
  const noteId = String(form.get("noteId") ?? "")
  const saved = await saveUpload({
    user,
    noteId: noteId || null,
    contentType: file.type,
  })
  if (!saved.ok) {
    return NextResponse.json({ error: saved.error }, { status: 403 })
  }
  const directory = uploadDir()
  await mkdir(directory, { recursive: true })
  await writeFile(path.join(directory, saved.id), Buffer.from(await file.arrayBuffer()))
  return NextResponse.json({ url: `/api/uploads/${saved.id}` })
}
