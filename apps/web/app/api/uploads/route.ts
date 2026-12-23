import { NextResponse } from "next/server"

import { readImageUploadLimit } from "@/lib/db"
import { parseImage, readImageForm } from "@/lib/server/image-storage"
import { getCurrentUser } from "@/lib/server/session"
import { saveUpload } from "@/lib/server/store"

export const POST = async (request: Request) => {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 })
  }
  try {
    const limitMb = await readImageUploadLimit()
    const { form, status, error } = await readImageForm(request, limitMb)
    if (!form) return NextResponse.json({ error }, { status })
    const parsed = await parseImage(form.get("file"), limitMb)
    if (!parsed.image) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status ?? 400 })
    }
    const saved = await saveUpload({
      user,
      noteId: String(form.get("noteId") ?? "") || null,
      draftNoteId: String(form.get("draftNoteId") ?? "") || null,
      shareSlug: String(form.get("shareSlug") ?? "") || null,
      image: parsed.image,
    })
    if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: 403 })
    return NextResponse.json({ url: `/api/uploads/${saved.id}` })
  } catch {
    return NextResponse.json({ error: "Image storage is unavailable. Try again or contact an instance admin." }, { status: 503 })
  }
}
