import { readFile } from "node:fs/promises"
import path from "node:path"

import { ObjectId } from "mongodb"
import { NextResponse } from "next/server"

import { uploadDir } from "@/lib/cookie"
import { uploads } from "@/lib/db"

export const GET = async (
  _request: Request,
  context: { params: Promise<{ id: string }> }
) => {
  const { id } = await context.params
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 })
  }
  const file = await (await uploads()).findOne({ _id: new ObjectId(id) })
  if (!file) return NextResponse.json({ error: "Not found." }, { status: 404 })
  try {
    const bytes = await readFile(path.join(uploadDir(), id))
    return new NextResponse(bytes, {
      headers: {
        "content-type": file.contentType,
        "cache-control": "public, max-age=31536000, immutable",
      },
    })
  } catch {
    return NextResponse.json({ error: "Not found." }, { status: 404 })
  }
}
